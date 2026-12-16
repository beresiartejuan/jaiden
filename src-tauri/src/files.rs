//! Lectura y escritura de hojas `.jaiden` / `.md` en disco.

use std::fs;
use std::io::{Read, Write};
use std::path::Path;

const MAX_SIZE: u64 = 20 * 1024 * 1024;
/// Tope del contenido descomprimido de una hoja (defensa contra bombas de descompresión).
pub const MAX_DECOMPRESSED: u64 = 50 * 1024 * 1024;
/// Firma que abre todo archivo gzip.
pub const GZIP_MAGIC: [u8; 2] = [0x1f, 0x8b];

/// Segundos desde la época Unix (0 si el reloj es anterior).
pub fn unix_secs() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

/// Lee una hoja. Si el archivo empieza por la firma gzip (`1f 8b`) se descomprime
/// (máximo [`MAX_DECOMPRESSED`]); si no, se lee como UTF-8 tal cual.
pub fn read(path: &str) -> Result<String, String> {
    let meta = fs::metadata(path).map_err(|e| format!("No se pudo leer '{path}': {e}"))?;
    if !meta.is_file() {
        return Err(format!("'{path}' no es un archivo"));
    }
    if meta.len() > MAX_SIZE {
        return Err(format!(
            "El archivo '{path}' es demasiado grande (máximo 20 MB)"
        ));
    }
    let bytes = fs::read(path).map_err(|e| format!("No se pudo leer '{path}': {e}"))?;
    if bytes.starts_with(&GZIP_MAGIC) {
        let text = gunzip_limited(&bytes, MAX_DECOMPRESSED)
            .map_err(|e| format!("No se pudo leer '{path}': {e}"))?;
        return Ok(strip_bom(text));
    }
    String::from_utf8(bytes)
        .map(strip_bom)
        .map_err(|_| format!("No se pudo leer '{path}': el archivo no es texto UTF-8 válido"))
}

/// Quita un BOM UTF-8 inicial (docs/FORMAT.md: los lectores deben tolerarlo).
fn strip_bom(text: String) -> String {
    match text.strip_prefix('\u{feff}') {
        Some(rest) => rest.to_string(),
        None => text,
    }
}

/// Descomprime gzip con un tope de salida.
pub fn gunzip_limited(bytes: &[u8], limit: u64) -> Result<String, String> {
    let mut out = Vec::new();
    flate2::read::GzDecoder::new(bytes)
        .take(limit + 1)
        .read_to_end(&mut out)
        .map_err(|e| format!("archivo comprimido dañado ({e})"))?;
    if out.len() as u64 > limit {
        return Err(format!(
            "el contenido descomprimido supera {} MB",
            limit / (1024 * 1024)
        ));
    }
    String::from_utf8(out).map_err(|_| "el contenido no es texto UTF-8 válido".to_string())
}

/// gzip determinista (docs/FORMAT.md): nivel 9, mtime 0, sin nombre de archivo y SO «desconocido»
/// (255), de modo que la misma entrada produce siempre los mismos bytes.
pub fn gzip(text: &str) -> Result<Vec<u8>, String> {
    let mut enc = flate2::GzBuilder::new()
        .mtime(0)
        .operating_system(255)
        .write(Vec::new(), flate2::Compression::best());
    enc.write_all(text.as_bytes()).map_err(|e| e.to_string())?;
    enc.finish().map_err(|e| e.to_string())
}

/// Escritura atómica: archivo temporal en el mismo directorio + `rename`.
pub fn write(path: &str, contents: &str) -> Result<(), String> {
    write_bytes(path, contents.as_bytes())
}

/// Igual que [`write`] pero para bytes arbitrarios (PNG, etc.).
pub fn write_bytes(path: &str, contents: &[u8]) -> Result<(), String> {
    write_impl(path, contents, false)
}

/// Como [`write_bytes`] pero el archivo se crea con permisos 0600 (solo el dueño) en Unix.
/// En Windows no hay modo 0600: el archivo hereda la ACL de su carpeta, que para
/// `%APPDATA%\com.jaiden.app` (dentro del perfil) da acceso solo al usuario, a SYSTEM y a los
/// administradores. No se cambia esa ACL.
pub fn write_private(path: &str, contents: &[u8]) -> Result<(), String> {
    write_impl(path, contents, true)
}

fn write_impl(path: &str, contents: &[u8], private: bool) -> Result<(), String> {
    let target = Path::new(path);
    let name = target
        .file_name()
        .ok_or_else(|| format!("Ruta inválida '{path}'"))?
        .to_string_lossy()
        .into_owned();
    let dir = match target.parent() {
        Some(d) if !d.as_os_str().is_empty() => d,
        _ => Path::new("."),
    };
    let tmp = dir.join(format!(".{name}.{}.tmp", std::process::id()));
    let result = (|| -> std::io::Result<()> {
        let mut opts = fs::OpenOptions::new();
        opts.write(true).create(true).truncate(true);
        #[cfg(unix)]
        if private {
            use std::os::unix::fs::OpenOptionsExt;
            opts.mode(0o600);
        }
        let _ = private;
        let mut f = opts.open(&tmp)?;
        f.write_all(contents)?;
        f.sync_all()?;
        drop(f);
        fs::rename(&tmp, target)?;
        // fsync del directorio para que el rename sobreviva a un corte de luz.
        #[cfg(unix)]
        if let Ok(d) = fs::File::open(dir) {
            let _ = d.sync_all();
        }
        Ok(())
    })();
    if let Err(e) = result {
        let _ = fs::remove_file(&tmp);
        return Err(format!("No se pudo guardar '{path}': {e}"));
    }
    Ok(())
}

#[tauri::command]
pub async fn read_sheet(path: String) -> Result<String, String> {
    read(&path)
}

#[tauri::command]
pub async fn write_sheet(
    path: String,
    contents: String,
    compress: Option<bool>,
) -> Result<(), String> {
    write_sheet_impl(&path, &contents, compress.unwrap_or(false))
}

/// Primer argumento de línea de comandos que es una hoja existente (`.jaiden`, `.md` o
/// `.markdown`), con rutas simples o URI `file://` (como las pasan los gestores de archivos).
pub fn launch_path_from<I: IntoIterator<Item = std::ffi::OsString>>(args: I) -> Option<String> {
    for arg in args {
        let Some(arg) = arg.to_str() else { continue };
        if arg.starts_with('-') {
            continue;
        }
        // Los accesos directos de Windows pueden dejar comillas o espacios sobrantes.
        let arg = arg.trim().trim_matches('"');
        let candidate = match arg.strip_prefix("file://") {
            Some(rest) => uri_path(&percent_decode(rest).ok()?),
            None => arg.to_string(),
        };
        let lower = candidate.to_lowercase();
        let known = [".jaiden", ".md", ".markdown"]
            .iter()
            .any(|e| lower.ends_with(e));
        if known && Path::new(&candidate).is_file() {
            return Some(absolute_path(&candidate));
        }
    }
    None
}

/// Ruta de una URI `file://` ya decodificada: `/C:/x/a.jaiden` → `C:/x/a.jaiden` (en Windows la
/// letra de unidad viene tras la barra); `localhost/x` → `/x`.
fn uri_path(rest: &str) -> String {
    let rest = rest.strip_prefix("localhost").unwrap_or(rest);
    let b = rest.as_bytes();
    if b.len() >= 3 && b[0] == b'/' && b[1].is_ascii_alphabetic() && b[2] == b':' {
        rest[1..].to_string()
    } else {
        rest.to_string()
    }
}

/// Ruta absoluta para mostrar y recordar. En Unix resuelve enlaces (`canonicalize`); en Windows
/// no, porque `canonicalize` devuelve rutas `\\?\C:\...` que el frontend no reconoce como las
/// del diálogo de archivos ni las de «Abrir reciente».
fn absolute_path(p: &str) -> String {
    #[cfg(windows)]
    let abs = std::path::absolute(p);
    #[cfg(not(windows))]
    let abs = fs::canonicalize(p);
    abs.map(|p| p.to_string_lossy().into_owned())
        .unwrap_or_else(|_| p.to_string())
}

/// Hoja pasada como primer argumento al lanzar la app (asociación de archivos, `jaiden hoja.jaiden`).
#[tauri::command]
pub fn get_launch_path() -> Option<String> {
    launch_path_from(std::env::args_os().skip(1))
}

/// Para cada ruta, ¿existe como archivo? (Abrir reciente: atenúa los que ya no están.)
#[tauri::command]
pub async fn paths_exist(paths: Vec<String>) -> Vec<bool> {
    paths.iter().map(|p| Path::new(p).is_file()).collect()
}

/// `compress`: gzip del texto (el frontend envía JSON compacto en ese caso). El Markdown nunca se comprime.
pub fn write_sheet_impl(path: &str, contents: &str, compress: bool) -> Result<(), String> {
    if compress {
        write_bytes(path, &gzip(contents)?)
    } else {
        write(path, contents)
    }
}

/// Decodifica `%XX` (lo que produce `encodeURIComponent` en el frontend).
pub fn percent_decode(s: &str) -> Result<String, String> {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' {
            let hex = s
                .get(i + 1..i + 3)
                .and_then(|h| u8::from_str_radix(h, 16).ok())
                .ok_or_else(|| "Ruta codificada inválida".to_string())?;
            out.push(hex);
            i += 3;
        } else {
            out.push(b[i]);
            i += 1;
        }
    }
    String::from_utf8(out).map_err(|_| "La ruta no es UTF-8 válido".to_string())
}

/// Escribe bytes crudos (cuerpo binario de la petición IPC). La ruta viaja en la
/// cabecera `x-path`, codificada con `encodeURIComponent`. Crea los directorios
/// padre si faltan.
#[tauri::command]
pub async fn write_binary(request: tauri::ipc::Request<'_>) -> Result<(), String> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("Se esperaban datos binarios".to_string());
    };
    let raw = request
        .headers()
        .get("x-path")
        .and_then(|v| v.to_str().ok())
        .ok_or_else(|| "Falta la ruta de destino".to_string())?;
    let path = percent_decode(raw)?;
    if let Some(parent) = Path::new(&path).parent()
        && !parent.as_os_str().is_empty()
    {
        fs::create_dir_all(parent)
            .map_err(|e| format!("No se pudo crear la carpeta '{}': {e}", parent.display()))?;
    }
    write_bytes(&path, bytes)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tmpdir(name: &str) -> std::path::PathBuf {
        let d = std::env::temp_dir().join(format!("jaiden-test-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn roundtrip_and_overwrite() {
        let d = tmpdir("rt");
        let p = d.join("hoja.jaiden");
        let ps = p.to_str().unwrap();
        write(ps, "hola ñandú").unwrap();
        assert_eq!(read(ps).unwrap(), "hola ñandú");
        write(ps, "otra").unwrap();
        assert_eq!(read(ps).unwrap(), "otra");
        // No quedan temporales.
        assert_eq!(fs::read_dir(&d).unwrap().count(), 1);
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn errors_in_spanish() {
        let d = tmpdir("err");
        let missing = d.join("nada.jaiden");
        assert!(
            read(missing.to_str().unwrap())
                .unwrap_err()
                .contains("No se pudo leer")
        );
        assert!(
            read(d.to_str().unwrap())
                .unwrap_err()
                .contains("no es un archivo")
        );
        let bad = d.join("no-existe").join("x.jaiden");
        assert!(
            write(bad.to_str().unwrap(), "x")
                .unwrap_err()
                .contains("No se pudo guardar")
        );
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn rejects_big_files() {
        let d = tmpdir("big");
        let p = d.join("big.md");
        let f = fs::File::create(&p).unwrap();
        f.set_len(MAX_SIZE + 1).unwrap();
        assert!(
            read(p.to_str().unwrap())
                .unwrap_err()
                .contains("demasiado grande")
        );
        fs::remove_dir_all(&d).unwrap();
    }

    fn sample_sheet_json(pretty: bool) -> String {
        let cells: Vec<_> = (0..200)
            .map(|i| serde_json::json!({"id": format!("c{i}"), "type": "math", "source": format!("f{i}(x) = x^{i} + sin(x)\ndiff(f{i}(x), x)")}))
            .collect();
        let v = serde_json::json!({"format": "jaiden", "version": 1, "title": "Prueba ñandú", "settings": {"precision": 10}, "cells": cells});
        if pretty {
            serde_json::to_string_pretty(&v).unwrap()
        } else {
            serde_json::to_string(&v).unwrap()
        }
    }

    #[test]
    fn gzip_roundtrip_and_autodetect() {
        let d = tmpdir("gz");
        let p = d.join("hoja.jaiden");
        let ps = p.to_str().unwrap();
        let json = sample_sheet_json(false);
        write_sheet_impl(ps, &json, true).unwrap();
        let raw = fs::read(&p).unwrap();
        assert_eq!(&raw[..2], &[0x1f, 0x8b]);
        assert_eq!(read(ps).unwrap(), json);
        // Sin comprimir sigue funcionando y se detecta solo.
        write_sheet_impl(ps, &json, false).unwrap();
        assert_eq!(fs::read(&p).unwrap(), json.as_bytes());
        assert_eq!(read(ps).unwrap(), json);
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn gzip_is_deterministic_with_fixed_header() {
        let json = sample_sheet_json(false);
        let a = gzip(&json).unwrap();
        assert_eq!(a, gzip(&json).unwrap());
        // Cabecera RFC 1952: magic, CM=8, FLG=0 (sin nombre), MTIME=0, XFL=2 (máxima), OS=255.
        assert_eq!(&a[..10], &[0x1f, 0x8b, 8, 0, 0, 0, 0, 0, 2, 255]);
        assert_eq!(gunzip_limited(&a, MAX_DECOMPRESSED).unwrap(), json);
    }

    #[test]
    fn read_tolerates_utf8_bom_plain_and_gzip() {
        let d = tmpdir("bom");
        let p = d.join("bom.jaiden");
        let ps = p.to_str().unwrap();
        fs::write(&p, "\u{feff}{\"format\":\"jaiden\"}").unwrap();
        assert_eq!(read(ps).unwrap(), "{\"format\":\"jaiden\"}");
        fs::write(&p, gzip("\u{feff}{\"a\":1}").unwrap()).unwrap();
        assert_eq!(read(ps).unwrap(), "{\"a\":1}");
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn launch_path_picks_first_existing_sheet_argument() {
        let d = tmpdir("launch");
        let p = d.join("hoja.jaiden");
        fs::write(&p, "{}").unwrap();
        let ps = p.to_str().unwrap().to_string();
        let args = |v: &[&str]| {
            v.iter()
                .map(|s| std::ffi::OsString::from(*s))
                .collect::<Vec<_>>()
        };
        assert_eq!(launch_path_from(args(&[&ps])), Some(ps.clone()));
        assert_eq!(launch_path_from(args(&["--flag", &ps])), Some(ps.clone()));
        let uri = format!("file://{}", ps.replace(' ', "%20"));
        assert_eq!(launch_path_from(args(&[&uri])), Some(ps.clone()));
        assert_eq!(launch_path_from(args(&[])), None);
        assert_eq!(launch_path_from(args(&["/no/existe.jaiden"])), None);
        assert_eq!(launch_path_from(args(&[d.to_str().unwrap()])), None);
        // Comillas sobrantes (accesos directos / asociaciones de Windows).
        let quoted = format!("\"{ps}\"");
        assert_eq!(launch_path_from(args(&[&quoted])), Some(ps.clone()));
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn file_uri_paths() {
        assert_eq!(
            uri_path("/C:/Users/Ana/hoja.jaiden"),
            "C:/Users/Ana/hoja.jaiden"
        );
        assert_eq!(uri_path("/home/ana/hoja.jaiden"), "/home/ana/hoja.jaiden");
        assert_eq!(uri_path("localhost/home/a.md"), "/home/a.md");
        assert_eq!(uri_path("/"), "/");
    }

    #[test]
    fn compression_shrinks_sample_sheet() {
        let pretty = sample_sheet_json(true);
        let compact = sample_sheet_json(false);
        let gz = gzip(&compact).unwrap();
        eprintln!(
            "pretty={} compact={} gzip={}",
            pretty.len(),
            compact.len(),
            gz.len()
        );
        assert!(
            gz.len() * 4 < pretty.len(),
            "gzip debería ser <25% del JSON con sangría"
        );
    }

    #[test]
    fn rejects_decompression_bombs_and_corrupt_gzip() {
        let d = tmpdir("bomb");
        let p = d.join("bomba.jaiden");
        let big = "a".repeat((MAX_DECOMPRESSED + 10) as usize);
        fs::write(&p, gzip(&big).unwrap()).unwrap();
        assert!(
            read(p.to_str().unwrap())
                .unwrap_err()
                .contains("supera 50 MB")
        );
        // Justo en el límite se acepta.
        let ok = "a".repeat(MAX_DECOMPRESSED as usize);
        fs::write(&p, gzip(&ok).unwrap()).unwrap();
        assert_eq!(
            read(p.to_str().unwrap()).unwrap().len() as u64,
            MAX_DECOMPRESSED
        );
        // Truncado: error claro, no pánico.
        let mut gz = gzip("hola mundo hola mundo").unwrap();
        gz.truncate(gz.len() / 2);
        fs::write(&p, gz).unwrap();
        assert!(read(p.to_str().unwrap()).unwrap_err().contains("dañado"));
        fs::remove_dir_all(&d).unwrap();
    }

    #[cfg(unix)]
    #[test]
    fn private_write_is_0600() {
        use std::os::unix::fs::PermissionsExt;
        let d = tmpdir("priv");
        let p = d.join("keys.json");
        write_private(p.to_str().unwrap(), b"{}").unwrap();
        assert_eq!(
            fs::metadata(&p).unwrap().permissions().mode() & 0o777,
            0o600
        );
        write_private(p.to_str().unwrap(), b"{\"a\":1}").unwrap();
        assert_eq!(
            fs::metadata(&p).unwrap().permissions().mode() & 0o777,
            0o600
        );
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn binary_roundtrip_and_decode() {
        let d = tmpdir("bin");
        let p = d.join("a.png");
        write_bytes(p.to_str().unwrap(), &[0, 1, 2, 255]).unwrap();
        assert_eq!(fs::read(&p).unwrap(), vec![0, 1, 2, 255]);
        assert_eq!(
            percent_decode("/h/%C3%B1and%C3%BA/a%20b.png").unwrap(),
            "/h/ñandú/a b.png"
        );
        assert!(percent_decode("%zz").is_err());
        fs::remove_dir_all(&d).unwrap();
    }
}
