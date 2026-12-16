//! Instantáneas de recuperación (autoguardado): `<app_data_dir>/recovery/<sessionId>.jaiden`.
//!
//! Cada sesión (ventana) escribe una instantánea comprimida y atómica mientras la hoja tiene
//! cambios sin guardar, y la borra al guardar, descartar o cerrar con normalidad. Si la app muere,
//! el archivo queda y la próxima ejecución ofrece recuperarlo.

use std::fs;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

/// Máximo de instantáneas conservadas (se borran las más antiguas).
pub const MAX_FILES: usize = 20;
/// Antigüedad máxima (30 días).
pub const MAX_AGE_SECS: u64 = 30 * 24 * 3600;
/// Tope del tamaño descomprimido de una instantánea.
const MAX_SIZE: u64 = 60 * 1024 * 1024;
const EXT: &str = "jaiden";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Entry {
    pub session_id: String,
    /// PID del proceso que la escribió (para distinguir sesiones vivas de caídas).
    pub pid: u32,
    /// Ruta del archivo original de la hoja, si ya tenía una.
    pub path: Option<String>,
    pub title: String,
    /// Segundos desde la época Unix.
    pub saved_at: u64,
    /// La hoja serializada (JSON `.jaiden`).
    pub sheet: String,
}

/// Los ids de sesión se usan como nombre de archivo: solo `[A-Za-z0-9_-]`, 1..=64.
pub fn valid_session_id(id: &str) -> bool {
    (1..=64).contains(&id.len())
        && id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
}

fn file_for(dir: &Path, id: &str) -> Result<PathBuf, String> {
    if !valid_session_id(id) {
        return Err("Identificador de sesión inválido.".into());
    }
    Ok(dir.join(format!("{id}.{EXT}")))
}

/// Escribe (o reemplaza) la instantánea de una sesión. Crea la carpeta si falta.
pub fn write(dir: &Path, e: &Entry) -> Result<(), String> {
    let file = file_for(dir, &e.session_id)?;
    fs::create_dir_all(dir)
        .map_err(|err| format!("No se pudo crear la carpeta de recuperación: {err}"))?;
    let json = serde_json::to_string(e).map_err(|err| err.to_string())?;
    crate::files::write_bytes(&file.to_string_lossy(), &crate::files::gzip(&json)?)
}

/// Borra la instantánea de una sesión (no es error que no exista).
pub fn delete(dir: &Path, id: &str) -> Result<(), String> {
    let file = file_for(dir, id)?;
    match fs::remove_file(&file) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(e) => Err(format!("No se pudo borrar la instantánea: {e}")),
    }
}

fn read_entry(file: &Path) -> Option<Entry> {
    let bytes = fs::read(file).ok()?;
    let text = crate::files::gunzip_limited(&bytes, MAX_SIZE).ok()?;
    let e: Entry = serde_json::from_str(&text).ok()?;
    // El nombre del archivo y el id interno deben coincidir.
    let stem = file.file_stem()?.to_str()?;
    (valid_session_id(&e.session_id) && e.session_id == stem).then_some(e)
}

/// Lista las instantáneas recuperables, la más reciente primero.
///
/// Ignora (y borra) las dañadas, las de más de [`MAX_AGE_SECS`] y las que sobran del tope
/// [`MAX_FILES`]. Ignora también la sesión `current` y las de procesos que siguen vivos
/// (`is_alive(pid)`), que pertenecen a otra ventana o instancia en uso.
pub fn list(
    dir: &Path,
    current: Option<&str>,
    now_secs: u64,
    is_alive: impl Fn(u32) -> bool,
) -> Vec<Entry> {
    let Ok(rd) = fs::read_dir(dir) else {
        return Vec::new();
    };
    let mut good: Vec<(Entry, PathBuf)> = Vec::new();
    for ent in rd.flatten() {
        let p = ent.path();
        if p.extension().and_then(|x| x.to_str()) != Some(EXT) {
            continue; // temporales (.tmp) y ajenos: no se tocan
        }
        match read_entry(&p) {
            Some(e) if now_secs.saturating_sub(e.saved_at) <= MAX_AGE_SECS => good.push((e, p)),
            _ => {
                let _ = fs::remove_file(&p);
            }
        }
    }
    good.sort_by(|a, b| {
        b.0.saved_at
            .cmp(&a.0.saved_at)
            .then_with(|| a.0.session_id.cmp(&b.0.session_id))
    });
    for (_, p) in good.iter().skip(MAX_FILES) {
        let _ = fs::remove_file(p);
    }
    good.truncate(MAX_FILES);
    good.into_iter()
        .map(|(e, _)| e)
        .filter(|e| Some(e.session_id.as_str()) != current && !is_alive(e.pid))
        .collect()
}

/// ¿Sigue vivo el proceso `pid`? /proc en Linux, `kill -0` en otros Unix y `OpenProcess` +
/// `GetExitCodeProcess` en Windows (con dos ventanas abiertas, una no ofrece «recuperar» la otra).
pub fn pid_alive(pid: u32) -> bool {
    if pid == std::process::id() {
        return true;
    }
    #[cfg(target_os = "linux")]
    {
        Path::new(&format!("/proc/{pid}")).exists()
    }
    #[cfg(all(unix, not(target_os = "linux")))]
    {
        std::process::Command::new("kill")
            .args(["-0", &pid.to_string()])
            .stderr(std::process::Stdio::null())
            .status()
            .map(|s| s.success())
            .unwrap_or(false)
    }
    #[cfg(windows)]
    {
        crate::win::pid_alive(pid)
    }
    #[cfg(not(any(unix, windows)))]
    {
        // Sin una forma barata de consultarlo: se asume caído (se prefiere ofrecer recuperar).
        false
    }
}

// ---------------------------------------------------------------- comandos

fn recovery_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    use tauri::Manager;
    Ok(app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("recovery"))
}

#[tauri::command]
pub async fn recovery_write(
    app: tauri::AppHandle,
    session_id: String,
    path: Option<String>,
    title: String,
    sheet: String,
) -> Result<(), String> {
    let e = Entry {
        session_id,
        pid: std::process::id(),
        path,
        title,
        saved_at: crate::files::unix_secs(),
        sheet,
    };
    write(&recovery_dir(&app)?, &e)
}

#[tauri::command]
pub async fn recovery_delete(app: tauri::AppHandle, session_id: String) -> Result<(), String> {
    delete(&recovery_dir(&app)?, &session_id)
}

/// Instantáneas de sesiones caídas (no la actual, no las de procesos vivos).
#[tauri::command]
pub async fn recovery_list(
    app: tauri::AppHandle,
    session_id: Option<String>,
) -> Result<Vec<Entry>, String> {
    Ok(list(
        &recovery_dir(&app)?,
        session_id.as_deref(),
        crate::files::unix_secs(),
        pid_alive,
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tmpdir(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("jaiden-recovery-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        d
    }

    fn entry(id: &str, saved_at: u64) -> Entry {
        Entry {
            session_id: id.into(),
            pid: 999_999_999,
            path: Some("/tmp/hoja.jaiden".into()),
            title: format!("Hoja {id} ñandú"),
            saved_at,
            sheet: "{\"cells\":[]}".into(),
        }
    }

    const NOW: u64 = 2_000_000_000;
    const DEAD: fn(u32) -> bool = |_| false;

    #[test]
    fn write_list_delete_roundtrip() {
        let d = tmpdir("rt");
        let e = entry("aaa", NOW - 60);
        write(&d, &e).unwrap();
        // Sin temporales y comprimido.
        assert_eq!(fs::read_dir(&d).unwrap().count(), 1);
        assert_eq!(&fs::read(d.join("aaa.jaiden")).unwrap()[..2], &[0x1f, 0x8b]);
        assert_eq!(list(&d, None, NOW, DEAD), vec![e.clone()]);
        // Reescribir reemplaza.
        let e2 = Entry {
            title: "otro".into(),
            ..e
        };
        write(&d, &e2).unwrap();
        assert_eq!(list(&d, None, NOW, DEAD), vec![e2]);
        delete(&d, "aaa").unwrap();
        delete(&d, "aaa").unwrap(); // idempotente
        assert!(list(&d, None, NOW, DEAD).is_empty());
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn missing_dir_is_empty() {
        assert!(list(&tmpdir("none"), None, NOW, DEAD).is_empty());
    }

    #[test]
    fn skips_current_session_and_live_processes() {
        let d = tmpdir("live");
        write(&d, &entry("mine", NOW - 5)).unwrap();
        write(
            &d,
            &Entry {
                pid: 4242,
                ..entry("other-window", NOW - 4)
            },
        )
        .unwrap();
        write(&d, &entry("crashed", NOW - 3)).unwrap();
        let ids: Vec<_> = list(&d, Some("mine"), NOW, |p| p == 4242)
            .into_iter()
            .map(|e| e.session_id)
            .collect();
        assert_eq!(ids, vec!["crashed"]);
        // Las vivas no se borran del disco.
        assert!(d.join("other-window.jaiden").exists() && d.join("mine.jaiden").exists());
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn stale_and_corrupt_are_ignored_and_cleaned() {
        let d = tmpdir("bad");
        write(&d, &entry("fresh", NOW - 10)).unwrap();
        write(&d, &entry("old", NOW - MAX_AGE_SECS - 1)).unwrap();
        fs::write(d.join("garbage.jaiden"), b"no es gzip").unwrap();
        fs::write(
            d.join("truncated.jaiden"),
            crate::files::gzip("{\"sessionId\":\"truncated\"").unwrap(),
        )
        .unwrap();
        // Id interno distinto del nombre de archivo.
        fs::copy(d.join("fresh.jaiden"), d.join("renamed.jaiden")).unwrap();
        fs::write(d.join("nota.txt"), b"ajeno").unwrap();
        let ids: Vec<_> = list(&d, None, NOW, DEAD)
            .into_iter()
            .map(|e| e.session_id)
            .collect();
        assert_eq!(ids, vec!["fresh"]);
        for gone in ["old", "garbage", "truncated", "renamed"] {
            assert!(
                !d.join(format!("{gone}.jaiden")).exists(),
                "{gone} debía borrarse"
            );
        }
        assert!(d.join("nota.txt").exists());
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn caps_to_newest_files() {
        let d = tmpdir("cap");
        for i in 0..(MAX_FILES + 5) {
            write(&d, &entry(&format!("s{i:02}"), NOW - 1000 + i as u64)).unwrap();
        }
        let got = list(&d, None, NOW, DEAD);
        assert_eq!(got.len(), MAX_FILES);
        assert_eq!(got[0].session_id, "s24"); // la más reciente primero
        assert_eq!(fs::read_dir(&d).unwrap().count(), MAX_FILES);
        assert!(!d.join("s00.jaiden").exists());
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn rejects_bad_session_ids() {
        let d = tmpdir("ids");
        for id in ["", "../x", "a/b", "a.b", &"x".repeat(65)] {
            assert!(write(&d, &entry(id, NOW)).is_err(), "{id:?}");
            assert!(delete(&d, id).is_err());
        }
        assert!(valid_session_id("3f2a-9c_B"));
        let _ = fs::remove_dir_all(&d);
    }

    #[test]
    fn own_pid_is_alive() {
        assert!(pid_alive(std::process::id()));
    }
}
