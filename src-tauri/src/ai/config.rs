//! Perfiles de proveedor: tipos, validación y persistencia en `<app_config_dir>/ai.json`.
//! Aquí nunca se guardan claves.

use reqwest::Url;
use reqwest::header::HeaderName;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::collections::hash_map::RandomState;
use std::hash::{BuildHasher, Hasher};
use std::path::Path;

#[derive(Serialize, Deserialize, Debug, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Protocol {
    Openai,
    Anthropic,
}

#[derive(Serialize, Deserialize, Debug, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "kebab-case")]
pub enum AuthStyle {
    Bearer,
    XApiKey,
    None,
}

#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Profile {
    #[serde(default)]
    pub id: String,
    pub name: String,
    pub protocol: Protocol,
    pub base_url: String,
    pub auth_style: AuthStyle,
    pub model: String,
    pub max_tokens: u32,
    #[serde(default)]
    pub anthropic_version: String,
    #[serde(default)]
    pub extra_headers: BTreeMap<String, String>,
    /// Solo salida: lo rellena Rust. Se ignora al entrar y no se persiste como verdadero.
    #[serde(default)]
    pub has_key: bool,
    /// Si el asistente puede usar herramientas con este modelo (desactivar si el proveedor no las admite).
    #[serde(default = "default_true")]
    pub use_tools: bool,
}

fn default_true() -> bool {
    true
}

/// Qué hacer cuando el modelo pide usar una herramienta.
#[derive(Serialize, Deserialize, Debug, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum PermissionMode {
    Allow,
    Ask,
    Block,
}

/// Permisos globales del asistente (un solo juego para todos los perfiles).
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct Permissions {
    /// Leer la hoja (herramientas de lectura y hoja incluida en el prompt).
    pub read_sheet: bool,
    pub insert: PermissionMode,
    pub modify: PermissionMode,
    pub run: PermissionMode,
    pub evaluate: PermissionMode,
    pub internet: PermissionMode,
}

impl Default for Permissions {
    fn default() -> Self {
        Self {
            read_sheet: true,
            insert: PermissionMode::Ask,
            modify: PermissionMode::Ask,
            run: PermissionMode::Ask,
            evaluate: PermissionMode::Allow,
            internet: PermissionMode::Block,
        }
    }
}

#[derive(Serialize, Deserialize, Debug, Clone, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct StoredConfig {
    #[serde(default)]
    pub profiles: Vec<Profile>,
    #[serde(default)]
    pub active_profile_id: Option<String>,
    #[serde(default)]
    pub permissions: Permissions,
}

const RESERVED_HEADERS: [&str; 4] = [
    "authorization",
    "x-api-key",
    "content-type",
    "anthropic-version",
];

/// Id aleatorio corto en hexadecimal (no criptográfico; solo identifica perfiles/peticiones).
pub fn random_id() -> String {
    let a = RandomState::new().build_hasher().finish();
    let t = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_nanos() as u64)
        .unwrap_or(0);
    let mut h = RandomState::new().build_hasher();
    h.write_u64(a ^ t);
    format!("{:08x}", (h.finish() >> 16) as u32)
}

pub fn join_url(base: &str, path: &str) -> String {
    format!(
        "{}/{}",
        base.trim_end_matches('/'),
        path.trim_start_matches('/')
    )
}

fn is_local_host(url: &Url) -> bool {
    match url.host() {
        Some(url::Host::Domain(d)) => {
            let d = d.to_ascii_lowercase();
            d == "localhost" || d.ends_with(".local") || d.ends_with(".localhost")
        }
        Some(url::Host::Ipv4(ip)) => ip.is_loopback(),
        Some(url::Host::Ipv6(ip)) => ip.is_loopback(),
        None => false,
    }
}

fn validate_header_name(name: &str) -> Result<(), String> {
    let hn = HeaderName::from_bytes(name.as_bytes())
        .map_err(|_| format!("Nombre de cabecera inválido: '{name}'."))?;
    if RESERVED_HEADERS.contains(&hn.as_str()) {
        return Err(format!(
            "La cabecera '{name}' está reservada y no se puede definir como extra."
        ));
    }
    Ok(())
}

/// Normaliza (recorta espacios, quita `/` finales) y valida. No toca `id` ni `has_key`.
pub fn validate_profile(p: &Profile) -> Result<Profile, String> {
    let mut p = p.clone();
    p.name = p.name.trim().to_string();
    p.model = p.model.trim().to_string();
    p.base_url = p.base_url.trim().trim_end_matches('/').to_string();
    p.anthropic_version = p.anthropic_version.trim().to_string();
    if p.name.is_empty() {
        return Err("El nombre del perfil no puede estar vacío.".into());
    }
    if p.model.is_empty() {
        return Err("El modelo no puede estar vacío.".into());
    }
    let url = Url::parse(&p.base_url).map_err(|_| "La URL base no es válida.".to_string())?;
    match url.scheme() {
        "https" => {}
        "http" if is_local_host(&url) => {}
        "http" => {
            return Err("La URL base debe usar https (http solo se permite para localhost, 127.0.0.1, ::1 o *.local).".into());
        }
        _ => return Err("La URL base debe empezar por http:// o https://.".into()),
    }
    if !(1..=200_000).contains(&p.max_tokens) {
        return Err("El máximo de tokens debe estar entre 1 y 200000.".into());
    }
    if p.protocol == Protocol::Anthropic && p.anthropic_version.is_empty() {
        return Err("La versión de Anthropic no puede estar vacía.".into());
    }
    let mut headers = BTreeMap::new();
    for (k, v) in &p.extra_headers {
        let k = k.trim();
        validate_header_name(k)?;
        if reqwest::header::HeaderValue::from_str(v).is_err() {
            return Err(format!("Valor inválido para la cabecera '{k}'."));
        }
        headers.insert(k.to_string(), v.clone());
    }
    p.extra_headers = headers;
    p.has_key = false;
    Ok(p)
}

#[cfg(test)]
pub fn path_in(dir: &Path) -> std::path::PathBuf {
    dir.join("ai.json")
}

fn parse_stored(text: &str) -> Option<StoredConfig> {
    serde_json::from_str(text).ok()
}

/// Lee `ai.json`. Si está corrupto se aparta (`ai.json.corrupt-<ts>`), se usa `ai.json.bak`
/// o los valores por defecto, y se encola un aviso para el frontend.
pub fn read_config(dir: &Path) -> StoredConfig {
    let rec = crate::config::read_recovering(dir, "ai.json", parse_stored);
    let cfg = rec.value.unwrap_or_default();
    if rec.repaired {
        let _ = write_config(dir, &cfg);
    }
    cfg
}

pub fn write_config(dir: &Path, cfg: &StoredConfig) -> Result<(), String> {
    let mut cfg = cfg.clone();
    for p in &mut cfg.profiles {
        p.has_key = false;
    }
    let json = serde_json::to_string_pretty(&cfg).map_err(|e| e.to_string())?;
    crate::config::write_with_backup(dir, "ai.json", &json, |t| parse_stored(t).is_some())
}

/// Inserta o actualiza (id vacío → nuevo id). Devuelve el perfil guardado.
pub fn upsert(cfg: &mut StoredConfig, profile: &Profile) -> Result<Profile, String> {
    let mut p = validate_profile(profile)?;
    if profile.id.trim().is_empty() {
        loop {
            p.id = random_id();
            if !cfg.profiles.iter().any(|x| x.id == p.id) {
                break;
            }
        }
        cfg.profiles.push(p.clone());
    } else {
        p.id = profile.id.trim().to_string();
        match cfg.profiles.iter_mut().find(|x| x.id == p.id) {
            Some(slot) => *slot = p.clone(),
            None => return Err("El perfil no existe.".into()),
        }
    }
    if cfg.active_profile_id.is_none() {
        cfg.active_profile_id = Some(p.id.clone());
    }
    Ok(p)
}

#[cfg(test)]
mod tests {
    use super::*;

    pub fn sample() -> Profile {
        Profile {
            id: String::new(),
            name: "OpenRouter".into(),
            protocol: Protocol::Openai,
            base_url: "https://openrouter.ai/api/v1/".into(),
            auth_style: AuthStyle::Bearer,
            model: "x/y:free".into(),
            max_tokens: 1024,
            anthropic_version: "2023-06-01".into(),
            extra_headers: BTreeMap::new(),
            has_key: true,
            use_tools: true,
        }
    }

    #[test]
    fn valid_profile_normalized() {
        let p = validate_profile(&sample()).unwrap();
        assert_eq!(p.base_url, "https://openrouter.ai/api/v1");
        assert!(!p.has_key);
    }

    #[test]
    fn rejects_bad_fields() {
        let mut p = sample();
        p.name = "  ".into();
        assert!(validate_profile(&p).unwrap_err().contains("nombre"));
        let mut p = sample();
        p.model = "".into();
        assert!(validate_profile(&p).unwrap_err().contains("modelo"));
        for t in [0, 200_001] {
            let mut p = sample();
            p.max_tokens = t;
            assert!(validate_profile(&p).is_err());
        }
        let mut p = sample();
        p.max_tokens = 200_000;
        assert!(validate_profile(&p).is_ok());
        let mut p = sample();
        p.protocol = Protocol::Anthropic;
        p.anthropic_version = " ".into();
        assert!(validate_profile(&p).is_err());
        p.protocol = Protocol::Openai;
        assert!(validate_profile(&p).is_ok());
    }

    #[test]
    fn url_rules() {
        let mut p = sample();
        for ok in [
            "http://localhost:11434/v1",
            "http://127.0.0.1:8080",
            "http://[::1]:1234/v1",
            "http://mi-pc.local/v1",
            "https://api.example.com",
        ] {
            p.base_url = ok.into();
            assert!(validate_profile(&p).is_ok(), "{ok}");
        }
        for bad in [
            "http://example.com/v1",
            "http://10.0.0.5",
            "ftp://x.com",
            "no es url",
            "",
            "file:///etc",
        ] {
            p.base_url = bad.into();
            assert!(validate_profile(&p).is_err(), "{bad}");
        }
        p.base_url = "http://example.com".into();
        assert!(validate_profile(&p).unwrap_err().contains("https"));
    }

    #[test]
    fn header_names() {
        let mut p = sample();
        p.extra_headers
            .insert("HTTP-Referer".into(), "https://jaiden.app".into());
        p.extra_headers
            .insert("X-OpenRouter-Title".into(), "Jaiden".into());
        assert!(validate_profile(&p).is_ok());
        for bad in [
            "Authorization",
            "x-api-key",
            "Content-Type",
            "Anthropic-Version",
            "mala cabecera",
            "",
            "a:b",
        ] {
            let mut p = sample();
            p.extra_headers.insert(bad.into(), "v".into());
            assert!(validate_profile(&p).is_err(), "{bad}");
        }
        let mut p = sample();
        p.extra_headers.insert("X-Ok".into(), "línea\nnueva".into());
        assert!(validate_profile(&p).is_err());
    }

    #[test]
    fn upsert_and_persist() {
        let dir = std::env::temp_dir().join(format!("jaiden-ai-cfg-{}", std::process::id()));
        let mut cfg = StoredConfig::default();
        let a = upsert(&mut cfg, &sample()).unwrap();
        assert_eq!(a.id.len(), 8);
        assert_eq!(cfg.active_profile_id.as_deref(), Some(a.id.as_str()));
        let mut edit = a.clone();
        edit.model = "otro".into();
        upsert(&mut cfg, &edit).unwrap();
        assert_eq!(cfg.profiles.len(), 1);
        assert_eq!(cfg.profiles[0].model, "otro");
        let mut ghost = sample();
        ghost.id = "nope".into();
        assert!(upsert(&mut cfg, &ghost).is_err());
        write_config(&dir, &cfg).unwrap();
        let text = std::fs::read_to_string(path_in(&dir)).unwrap();
        assert!(text.contains("\"baseUrl\"") && text.contains("\"authStyle\": \"bearer\""));
        assert_eq!(read_config(&dir).profiles.len(), 1);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn corrupt_ai_json_recovers_from_backup_or_defaults() {
        let _l = crate::config::TEST_LOCK
            .lock()
            .unwrap_or_else(|e| e.into_inner());
        let dir = std::env::temp_dir().join(format!("jaiden-ai-corrupt-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let mut cfg = StoredConfig::default();
        upsert(&mut cfg, &sample()).unwrap();
        write_config(&dir, &cfg).unwrap();
        let mut edit = cfg.clone();
        edit.profiles[0].model = "otro".into();
        write_config(&dir, &edit).unwrap(); // .bak = primera versión
        crate::config::take_warnings();
        std::fs::write(path_in(&dir), "{{ roto").unwrap();
        let got = read_config(&dir);
        assert_eq!(got.profiles.len(), 1);
        assert_eq!(got.profiles[0].model, "x/y:free");
        assert!(
            crate::config::take_warnings()
                .iter()
                .any(|w| w.contains("ai.json") && w.contains("restauró"))
        );
        assert!(std::fs::read_dir(&dir).unwrap().any(|e| {
            e.unwrap()
                .file_name()
                .to_string_lossy()
                .starts_with("ai.json.corrupt-")
        }));
        // Sin copia buena → valores por defecto.
        let _ = std::fs::remove_file(dir.join("ai.json.bak"));
        std::fs::write(path_in(&dir), "nada").unwrap();
        assert!(read_config(&dir).profiles.is_empty());
        assert!(
            crate::config::take_warnings()
                .iter()
                .any(|w| w.contains("por defecto"))
        );
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn serde_names_and_join() {
        let j = serde_json::to_string(&AuthStyle::XApiKey).unwrap();
        assert_eq!(j, "\"x-api-key\"");
        assert_eq!(
            join_url("https://a.b/api/v1/", "/chat/completions"),
            "https://a.b/api/v1/chat/completions"
        );
        assert_eq!(
            join_url("https://a.b/api", "v1/messages"),
            "https://a.b/api/v1/messages"
        );
    }

    #[test]
    fn old_files_load_with_default_permissions_and_tools_on() {
        let old = r#"{"profiles":[{"id":"a","name":"n","protocol":"openai","baseUrl":"https://x.test/v1","authStyle":"bearer","model":"m","maxTokens":10}],"activeProfileId":"a"}"#;
        let c = parse_stored(old).unwrap();
        assert!(c.profiles[0].use_tools);
        assert_eq!(c.permissions, Permissions::default());
        assert!(c.permissions.read_sheet);
        assert_eq!(c.permissions.insert, PermissionMode::Ask);
        assert_eq!(c.permissions.evaluate, PermissionMode::Allow);
        assert_eq!(c.permissions.internet, PermissionMode::Block);
    }

    #[test]
    fn permissions_roundtrip_and_partial_objects() {
        let c = parse_stored(r#"{"permissions":{"internet":"allow","readSheet":false}}"#).unwrap();
        assert_eq!(c.permissions.internet, PermissionMode::Allow);
        assert!(!c.permissions.read_sheet);
        assert_eq!(c.permissions.run, PermissionMode::Ask);
        let j = serde_json::to_value(&c).unwrap();
        assert_eq!(j["permissions"]["internet"], "allow");
        assert!(parse_stored(&serde_json::to_string(&c).unwrap()).is_some());
    }
}
