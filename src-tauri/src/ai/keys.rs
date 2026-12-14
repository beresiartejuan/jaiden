//! Almacenamiento de claves de API: llavero del SO (Secret Service en Linux) con
//! respaldo en memoria de la sesión. Las claves nunca salen hacia el frontend.

use std::collections::HashMap;
use std::sync::Mutex;
use std::sync::OnceLock;
use std::sync::atomic::{AtomicBool, Ordering};

const SERVICE: &str = "com.jaiden.app";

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
pub struct KeyStore {
    mem: Mutex<HashMap<String, String>>,
    fallback: AtomicBool,
    force_memory: bool,
}

impl KeyStore {
    pub fn new() -> Self {
        Self::default()
    }

    /// Solo memoria (tests).
    #[cfg(test)]
    pub fn memory_only() -> Self {
        Self { force_memory: true, ..Self::default() }
    }

    fn use_keyring(&self) -> bool {
        !self.force_memory && !self.fallback.load(Ordering::Relaxed) && keyring_available()
    }

    pub fn storage(&self) -> &'static str {
        if self.use_keyring() { "keyring" } else { "memory" }
    }

    pub fn get(&self, id: &str) -> Option<String> {
        if let Some(k) = self.mem.lock().unwrap().get(id) {
            return Some(k.clone());
        }
        if self.force_memory || !keyring_available() {
            return None;
        }
        keyring::Entry::new(SERVICE, &user(id)).ok()?.get_password().ok()
    }

    pub fn has(&self, id: &str) -> bool {
        self.get(id).is_some()
    }

    /// `None` (o cadena vacía) borra la clave.
    pub fn set(&self, id: &str, key: Option<&str>) {
        let key = key.map(str::trim).filter(|k| !k.is_empty());
        let Some(key) = key else {
            self.delete(id);
            return;
        };
        if self.use_keyring() {
            let stored = keyring::Entry::new(SERVICE, &user(id)).and_then(|e| e.set_password(key));
            if stored.is_ok() {
                self.mem.lock().unwrap().remove(id);
                return;
            }
            self.fallback.store(true, Ordering::Relaxed);
        }
        self.mem.lock().unwrap().insert(id.to_string(), key.to_string());
    }

    pub fn delete(&self, id: &str) {
        self.mem.lock().unwrap().remove(id);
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
        assert_eq!(redact("bad key sk-abc123 here sk-abc123", Some("sk-abc123")), "bad key *** here ***");
        assert_eq!(redact("nada", None), "nada");
        assert_eq!(redact("nada", Some("")), "nada");
    }

    /// Sondea el llavero real con una clave ficticia (`cargo test -- --ignored keyring_`).
    #[test]
    #[ignore]
    fn keyring_real_roundtrip() {
        let s = KeyStore::new();
        s.set("jaiden-test-dummy", Some("dummy-value"));
        eprintln!("keyStorage = {}", s.storage());
        assert_eq!(s.get("jaiden-test-dummy").as_deref(), Some("dummy-value"));
        s.delete("jaiden-test-dummy");
        assert!(!s.has("jaiden-test-dummy"));
    }

    #[test]
    fn memory_store_roundtrip() {
        let s = KeyStore::memory_only();
        assert!(!s.has("a"));
        s.set("a", Some("  k1 "));
        assert_eq!(s.get("a").as_deref(), Some("k1"));
        assert_eq!(s.storage(), "memory");
        s.set("a", Some(""));
        assert!(!s.has("a"));
        s.set("a", Some("k2"));
        s.set("a", None);
        assert!(!s.has("a"));
    }
}
