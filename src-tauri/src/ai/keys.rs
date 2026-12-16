//! Almacenamiento de claves de API. Las claves nunca salen hacia el frontend.
//!
//! 1. **Llavero del SO** (Secret Service en Linux, Keychain, Credential Manager): principal.
//! 2. **Archivo local** `<app_config_dir>/keys.json`, solo si el usuario lo activa (opt-in)
//!    porque no hay llavero. NO está cifrado: lo único que lo protege son los permisos 0600
//!    (solo el dueño, en Unix) o, en Windows, la ACL por defecto de `%APPDATA%` (privada del
//!    perfil del usuario; no se cambia). Escritura atómica.
//! 3. **Memoria** de la sesión: último recurso, se pierde al cerrar.
//!
//! Además, la variable de entorno `JAIDEN_AI_KEY` actúa como clave del perfil activo
//! cuando este no tiene ninguna guardada (CI / uso avanzado).

use std::collections::{BTreeMap, HashMap};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::sync::OnceLock;
use std::sync::atomic::{AtomicBool, Ordering};

const SERVICE: &str = "com.jaiden.app";
pub const FILE_NAME: &str = "keys.json";
pub const ENV_KEY: &str = "JAIDEN_AI_KEY";

/// Clave de la variable de entorno (recortada; vacía = ausente).
pub fn env_key() -> Option<String> {
    pick_env(std::env::var(ENV_KEY).ok().as_deref())
}

fn pick_env(raw: Option<&str>) -> Option<String> {
    raw.map(str::trim)
        .filter(|k| !k.is_empty())
        .map(str::to_string)
}

type KeyMap = BTreeMap<String, String>;

/// Lee `keys.json`. Si no se puede interpretar se aparta como `keys.json.corrupt-<ts>`
/// (conserva sus permisos) para no perder claves al reescribir.
fn file_read(dir: &Path) -> KeyMap {
    let path = dir.join(FILE_NAME);
    let Ok(text) = std::fs::read_to_string(&path) else {
        return KeyMap::new();
    };
    match serde_json::from_str::<KeyMap>(&text) {
        Ok(m) => m,
        Err(_) => {
            let _ = std::fs::rename(
                &path,
                dir.join(format!("{FILE_NAME}.corrupt-{}", crate::files::unix_secs())),
            );
            crate::config::push_warning(
                "El archivo de claves (keys.json) estaba dañado; se apartó y tendrás que volver a introducir las claves.".into(),
            );
            KeyMap::new()
        }
    }
}

fn file_write(dir: &Path, map: &KeyMap) -> Result<(), String> {
    std::fs::create_dir_all(dir)
        .map_err(|e| format!("No se pudo crear '{}': {e}", dir.display()))?;
    let json = serde_json::to_string_pretty(map).map_err(|e| e.to_string())?;
    crate::files::write_private(&dir.join(FILE_NAME).to_string_lossy(), json.as_bytes())
}

fn user(profile_id: &str) -> String {
    format!("ai-profile:{profile_id}")
}

/// ¿Hay un llavero utilizable? (se sondea una sola vez; solo lectura).
fn keyring_available() -> bool {
    static OK: OnceLock<bool> = OnceLock::new();
    *OK.get_or_init(|| {
        if keyring::Entry::store_status().is_err() {
            return false;
        }
        match keyring::Entry::new(SERVICE, "ai-probe").and_then(|e| e.get_password()) {
            Ok(_) | Err(keyring::Error::NoEntry) => true,
            Err(_) => false,
        }
    })
}

#[derive(Default)]
struct FileCfg {
    dir: Option<PathBuf>,
    enabled: bool,
}

#[derive(Default)]
pub struct KeyStore {
    mem: Mutex<HashMap<String, String>>,
    fallback: AtomicBool,
    force_memory: bool,
    file: Mutex<FileCfg>,
}

impl KeyStore {
    pub fn new() -> Self {
        Self::default()
    }

    /// Sin llavero real (tests).
    #[cfg(test)]
    pub fn memory_only() -> Self {
        Self {
            force_memory: true,
            ..Self::default()
        }
    }

    /// Indica dónde está `keys.json` y si el usuario activó el archivo local.
    pub fn configure(&self, dir: PathBuf, file_enabled: bool) {
        *self.file.lock().unwrap() = FileCfg {
            dir: Some(dir),
            enabled: file_enabled,
        };
    }

    fn file_dir(&self) -> Option<PathBuf> {
        let f = self.file.lock().unwrap();
        if f.enabled { f.dir.clone() } else { None }
    }

    pub fn file_enabled(&self) -> bool {
        self.file.lock().unwrap().enabled
    }

    fn use_keyring(&self) -> bool {
        !self.force_memory && !self.fallback.load(Ordering::Relaxed) && keyring_available()
    }

    pub fn storage(&self) -> &'static str {
        if self.file_enabled() {
            "file"
        } else if self.use_keyring() {
            "keyring"
        } else {
            "memory"
        }
    }

    /// Activa o desactiva el archivo local, moviendo las claves de un almacén al otro.
    /// (El llamador persiste la preferencia en `config.json`.)
    pub fn set_file_mode(&self, enabled: bool) -> Result<(), String> {
        let dir = self
            .file
            .lock()
            .unwrap()
            .dir
            .clone()
            .ok_or("Directorio de configuración no disponible.")?;
        if enabled {
            let mut map = file_read(&dir);
            for (id, k) in self.mem.lock().unwrap().iter() {
                map.insert(id.clone(), k.clone());
            }
            file_write(&dir, &map)?;
            self.mem.lock().unwrap().clear();
            self.file.lock().unwrap().enabled = true;
        } else {
            let map = file_read(&dir);
            self.file.lock().unwrap().enabled = false;
            for (id, k) in &map {
                self.set(id, Some(k))?;
            }
            let _ = std::fs::remove_file(dir.join(FILE_NAME));
        }
        Ok(())
    }

    pub fn get(&self, id: &str) -> Option<String> {
        if let Some(k) = self.mem.lock().unwrap().get(id) {
            return Some(k.clone());
        }
        if let Some(dir) = self.file_dir()
            && let Some(k) = file_read(&dir).remove(id)
        {
            return Some(k);
        }
        if self.force_memory || !keyring_available() {
            return None;
        }
        keyring::Entry::new(SERVICE, &user(id))
            .ok()?
            .get_password()
            .ok()
    }

    /// Clave guardada o, para el perfil activo sin clave propia, `JAIDEN_AI_KEY`.
    pub fn resolve(&self, id: &str, is_active: bool) -> Option<String> {
        self.get(id)
            .or_else(|| if is_active { env_key() } else { None })
    }

    pub fn has(&self, id: &str) -> bool {
        self.get(id).is_some()
    }

    /// `None` (o cadena vacía) borra la clave.
    pub fn set(&self, id: &str, key: Option<&str>) -> Result<(), String> {
        let key = key.map(str::trim).filter(|k| !k.is_empty());
        let Some(key) = key else {
            self.delete(id);
            return Ok(());
        };
        if let Some(dir) = self.file_dir() {
            let mut map = file_read(&dir);
            map.insert(id.to_string(), key.to_string());
            file_write(&dir, &map)?;
            self.mem.lock().unwrap().remove(id);
            return Ok(());
        }
        if self.use_keyring() {
            let stored = keyring::Entry::new(SERVICE, &user(id)).and_then(|e| e.set_password(key));
            if stored.is_ok() {
                self.mem.lock().unwrap().remove(id);
                return Ok(());
            }
            self.fallback.store(true, Ordering::Relaxed);
        }
        self.mem
            .lock()
            .unwrap()
            .insert(id.to_string(), key.to_string());
        Ok(())
    }

    pub fn delete(&self, id: &str) {
        self.mem.lock().unwrap().remove(id);
        if let Some(dir) = self.file_dir() {
            let mut map = file_read(&dir);
            if map.remove(id).is_some() {
                let _ = file_write(&dir, &map);
            }
        }
        if !self.force_memory
            && keyring_available()
            && let Ok(e) = keyring::Entry::new(SERVICE, &user(id))
        {
            let _ = e.delete_credential();
        }
    }
}

/// Reemplaza toda aparición de la clave por `***`.
pub fn redact(text: &str, key: Option<&str>) -> String {
    match key {
        Some(k) if !k.is_empty() => text.replace(k, "***"),
        _ => text.to_string(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn redaction() {
        assert_eq!(
            redact("bad key sk-abc123 here sk-abc123", Some("sk-abc123")),
            "bad key *** here ***"
        );
        assert_eq!(redact("nada", None), "nada");
        assert_eq!(redact("nada", Some("")), "nada");
    }

    /// Sondea el llavero real con una clave ficticia (`cargo test -- --ignored keyring_`).
    #[test]
    #[ignore]
    fn keyring_real_roundtrip() {
        let s = KeyStore::new();
        s.set("jaiden-test-dummy", Some("dummy-value")).unwrap();
        eprintln!("keyStorage = {}", s.storage());
        assert_eq!(s.get("jaiden-test-dummy").as_deref(), Some("dummy-value"));
        s.delete("jaiden-test-dummy");
        assert!(!s.has("jaiden-test-dummy"));
    }

    #[test]
    fn memory_store_roundtrip() {
        let s = KeyStore::memory_only();
        assert!(!s.has("a"));
        s.set("a", Some("  k1 ")).unwrap();
        assert_eq!(s.get("a").as_deref(), Some("k1"));
        assert_eq!(s.storage(), "memory");
        s.set("a", Some("")).unwrap();
        assert!(!s.has("a"));
        s.set("a", Some("k2")).unwrap();
        s.set("a", None).unwrap();
        assert!(!s.has("a"));
    }

    fn tmpdir(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("jaiden-keys-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn file_store_roundtrip_and_permissions() {
        let d = tmpdir("file");
        let s = KeyStore::memory_only();
        s.configure(d.clone(), false);
        assert_eq!(s.storage(), "memory");
        // Clave de sesión previa: se migra al activar el archivo.
        s.set("a", Some("k-sesion")).unwrap();
        s.set_file_mode(true).unwrap();
        assert_eq!(s.storage(), "file");
        assert_eq!(s.get("a").as_deref(), Some("k-sesion"));
        s.set("b", Some(" k-b ")).unwrap();
        let text = std::fs::read_to_string(d.join(FILE_NAME)).unwrap();
        assert!(text.contains("k-b") && text.contains("k-sesion"));
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            assert_eq!(
                std::fs::metadata(d.join(FILE_NAME))
                    .unwrap()
                    .permissions()
                    .mode()
                    & 0o777,
                0o600
            );
        }
        // Una instancia nueva (otro arranque) la ve.
        let s2 = KeyStore::memory_only();
        s2.configure(d.clone(), true);
        assert_eq!(s2.get("b").as_deref(), Some("k-b"));
        s2.delete("b");
        assert!(!s2.has("b") && s2.has("a"));
        // Desactivar: vuelven a la sesión y el archivo desaparece.
        s2.set_file_mode(false).unwrap();
        assert!(!d.join(FILE_NAME).exists());
        assert_eq!(s2.get("a").as_deref(), Some("k-sesion"));
        assert_eq!(s2.storage(), "memory");
        std::fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn corrupt_key_file_is_set_aside_not_overwritten() {
        let _l = crate::config::TEST_LOCK
            .lock()
            .unwrap_or_else(|e| e.into_inner());
        let d = tmpdir("corrupt");
        std::fs::write(d.join(FILE_NAME), "roto{").unwrap();
        let s = KeyStore::memory_only();
        s.configure(d.clone(), true);
        assert!(!s.has("a"));
        assert!(std::fs::read_dir(&d).unwrap().any(|e| {
            e.unwrap()
                .file_name()
                .to_string_lossy()
                .starts_with("keys.json.corrupt-")
        }));
        s.set("a", Some("k")).unwrap();
        assert_eq!(s.get("a").as_deref(), Some("k"));
        crate::config::take_warnings();
        std::fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn env_override_only_for_active_profile_without_key() {
        assert_eq!(pick_env(Some("  sk-env \n")).as_deref(), Some("sk-env"));
        assert_eq!(pick_env(Some("  ")), None);
        assert_eq!(pick_env(None), None);
        // `resolve` prefiere la clave guardada y no usa el entorno en perfiles inactivos.
        let s = KeyStore::memory_only();
        s.set("p", Some("guardada")).unwrap();
        assert_eq!(s.resolve("p", true).as_deref(), Some("guardada"));
        assert_eq!(s.resolve("otro", false), None);
    }
}
