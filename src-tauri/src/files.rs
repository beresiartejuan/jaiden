//! Lectura y escritura de hojas `.jaiden` / `.md` en disco.

use std::fs;
use std::io::Write;
use std::path::Path;

const MAX_SIZE: u64 = 20 * 1024 * 1024;

pub fn read(path: &str) -> Result<String, String> {
    let meta = fs::metadata(path).map_err(|e| format!("No se pudo leer '{path}': {e}"))?;
    if !meta.is_file() {
        return Err(format!("'{path}' no es un archivo"));
    }
    if meta.len() > MAX_SIZE {
        return Err(format!("El archivo '{path}' es demasiado grande (máximo 20 MB)"));
    }
    fs::read_to_string(path).map_err(|e| format!("No se pudo leer '{path}': {e}"))
}

/// Escritura atómica: archivo temporal en el mismo directorio + `rename`.
pub fn write(path: &str, contents: &str) -> Result<(), String> {
    write_bytes(path, contents.as_bytes())
}

/// Igual que [`write`] pero para bytes arbitrarios (PNG, etc.).
pub fn write_bytes(path: &str, contents: &[u8]) -> Result<(), String> {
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
        let mut f = fs::File::create(&tmp)?;
        f.write_all(contents)?;
        f.sync_all()?;
        drop(f);
        fs::rename(&tmp, target)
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
pub async fn write_sheet(path: String, contents: String) -> Result<(), String> {
    write(&path, &contents)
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
        assert!(read(missing.to_str().unwrap()).unwrap_err().contains("No se pudo leer"));
        assert!(read(d.to_str().unwrap()).unwrap_err().contains("no es un archivo"));
        let bad = d.join("no-existe").join("x.jaiden");
        assert!(write(bad.to_str().unwrap(), "x").unwrap_err().contains("No se pudo guardar"));
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn rejects_big_files() {
        let d = tmpdir("big");
        let p = d.join("big.md");
        let f = fs::File::create(&p).unwrap();
        f.set_len(MAX_SIZE + 1).unwrap();
        assert!(read(p.to_str().unwrap()).unwrap_err().contains("demasiado grande"));
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn binary_roundtrip_and_decode() {
        let d = tmpdir("bin");
        let p = d.join("a.png");
        write_bytes(p.to_str().unwrap(), &[0, 1, 2, 255]).unwrap();
        assert_eq!(fs::read(&p).unwrap(), vec![0, 1, 2, 255]);
        assert_eq!(percent_decode("/h/%C3%B1and%C3%BA/a%20b.png").unwrap(), "/h/ñandú/a b.png");
        assert!(percent_decode("%zz").is_err());
        fs::remove_dir_all(&d).unwrap();
    }
}
