//! Conector de chat de IA neutral al proveedor (dialectos OpenAI-compatible y Anthropic).
//!
//! Solo hace HTTP de chat + configuración + almacenamiento de claves; no ejecuta nada.
//! Contrato con el frontend: `src/lib/ai/{types,api}.ts`. Ver docs/ARCHITECTURE.md.

mod config;
mod keys;
mod sse;
mod webfetch;
mod wire;

use config::{Permissions, Profile, StoredConfig};
use futures_util::StreamExt;
use keys::{KeyStore, redact};
use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::Manager;
use tauri::async_runtime::{JoinHandle, spawn, spawn_blocking};
use wire::{AiChatEvent, ChatInput, ChatMessage, ToolSpec};

const KEYS_IN_FILE: &str = "aiKeysInFile";
const SHORT_TIMEOUT: Duration = Duration::from_secs(60);

// ------------------------------------------------------------------ estado

struct Inner {
    client: Client,
    keys: KeyStore,
    cfg_lock: Mutex<()>,
    running: Mutex<HashMap<String, JoinHandle<()>>>,
}

/// Estado gestionado por Tauri (clonar es barato).
#[derive(Clone)]
pub struct AiState(Arc<Inner>);

impl AiState {
    pub fn new() -> Self {
        let client = Client::builder()
            .connect_timeout(Duration::from_secs(15))
            .user_agent(format!("Jaiden/{}", env!("CARGO_PKG_VERSION")))
            .gzip(true)
            .build()
            .expect("no se pudo crear el cliente HTTP");
        Self(Arc::new(Inner {
            client,
            keys: KeyStore::new(),
            cfg_lock: Mutex::new(()),
            running: Mutex::new(HashMap::new()),
        }))
    }
}

impl Default for AiState {
    fn default() -> Self {
        Self::new()
    }
}

fn config_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    app.path().app_config_dir().map_err(|e| e.to_string())
}

async fn blocking<T: Send + 'static>(f: impl FnOnce() -> T + Send + 'static) -> Result<T, String> {
    spawn_blocking(f)
        .await
        .map_err(|e| format!("Error interno: {e}"))
}

fn find_profile(dir: &std::path::Path, id: &str) -> Result<Profile, String> {
    config::read_config(dir)
        .profiles
        .into_iter()
        .find(|p| p.id == id)
        .ok_or_else(|| "El perfil de IA no existe.".to_string())
}

// ------------------------------------------------------------------ comandos de configuración

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AiConfig {
    profiles: Vec<Profile>,
    active_profile_id: Option<String>,
    permissions: Permissions,
    key_storage: &'static str,
}

fn build_config(st: &AiState, mut cfg: StoredConfig) -> AiConfig {
    let active = cfg.active_profile_id.clone();
    for p in &mut cfg.profiles {
        p.has_key =
            st.0.keys
                .resolve(&p.id, active.as_deref() == Some(p.id.as_str()))
                .is_some();
    }
    AiConfig {
        profiles: cfg.profiles,
        active_profile_id: cfg.active_profile_id,
        permissions: cfg.permissions,
        key_storage: st.0.keys.storage(),
    }
}

#[tauri::command]
pub async fn ai_get_config(
    app: tauri::AppHandle,
    state: tauri::State<'_, AiState>,
) -> Result<AiConfig, String> {
    let (st, dir) = (state.inner().clone(), config_dir(&app)?);
    blocking(move || build_config(&st, config::read_config(&dir))).await
}

#[tauri::command]
pub async fn ai_save_profile(
    app: tauri::AppHandle,
    state: tauri::State<'_, AiState>,
    profile: Profile,
) -> Result<Profile, String> {
    let (st, dir) = (state.inner().clone(), config_dir(&app)?);
    blocking(move || {
        let _g = st.0.cfg_lock.lock().unwrap();
        let mut cfg = config::read_config(&dir);
        let mut saved = config::upsert(&mut cfg, &profile)?;
        config::write_config(&dir, &cfg)?;
        saved.has_key = st.0.keys.has(&saved.id);
        Ok(saved)
    })
    .await?
}

#[tauri::command]
pub async fn ai_delete_profile(
    app: tauri::AppHandle,
    state: tauri::State<'_, AiState>,
    id: String,
) -> Result<(), String> {
    let (st, dir) = (state.inner().clone(), config_dir(&app)?);
    blocking(move || {
        let _g = st.0.cfg_lock.lock().unwrap();
        let mut cfg = config::read_config(&dir);
        cfg.profiles.retain(|p| p.id != id);
        if cfg.active_profile_id.as_deref() == Some(id.as_str()) {
            cfg.active_profile_id = cfg.profiles.first().map(|p| p.id.clone());
        }
        config::write_config(&dir, &cfg)?;
        st.0.keys.delete(&id);
        Ok(())
    })
    .await?
}

#[tauri::command]
pub async fn ai_set_active_profile(
    app: tauri::AppHandle,
    state: tauri::State<'_, AiState>,
    id: Option<String>,
) -> Result<(), String> {
    let (st, dir) = (state.inner().clone(), config_dir(&app)?);
    blocking(move || {
        let _g = st.0.cfg_lock.lock().unwrap();
        let mut cfg = config::read_config(&dir);
        if let Some(i) = &id
            && !cfg.profiles.iter().any(|p| &p.id == i)
        {
            return Err("El perfil de IA no existe.".to_string());
        }
        cfg.active_profile_id = id;
        config::write_config(&dir, &cfg)
    })
    .await?
}

#[tauri::command]
pub async fn ai_set_permissions(
    app: tauri::AppHandle,
    state: tauri::State<'_, AiState>,
    permissions: Permissions,
) -> Result<(), String> {
    let (st, dir) = (state.inner().clone(), config_dir(&app)?);
    blocking(move || {
        let _g = st.0.cfg_lock.lock().unwrap();
        let mut cfg = config::read_config(&dir);
        cfg.permissions = permissions;
        config::write_config(&dir, &cfg)
    })
    .await?
}

#[tauri::command]
pub async fn ai_set_key(
    app: tauri::AppHandle,
    state: tauri::State<'_, AiState>,
    profile_id: String,
    key: Option<String>,
) -> Result<(), String> {
    let (st, dir) = (state.inner().clone(), config_dir(&app)?);
    blocking(move || {
        find_profile(&dir, &profile_id)?;
        st.0.keys.set(&profile_id, key.as_deref())
    })
    .await?
}

/// Activa/desactiva el archivo local de claves (`keys.json`, sin cifrar; permisos 0600 en Unix,
/// ACL del perfil en Windows).
#[tauri::command]
pub async fn ai_set_key_file_storage(
    app: tauri::AppHandle,
    state: tauri::State<'_, AiState>,
    enabled: bool,
) -> Result<(), String> {
    let (st, dir) = (state.inner().clone(), config_dir(&app)?);
    blocking(move || {
        st.0.keys.set_file_mode(enabled)?;
        crate::config::update(&dir, |c| {
            c.extra
                .insert(KEYS_IN_FILE.into(), serde_json::Value::Bool(enabled));
            Ok(())
        })
        .map(|_| ())
    })
    .await?
}

/// Clave guardada del perfil, o `JAIDEN_AI_KEY` si es el perfil activo y no tiene una.
fn key_for(st: &AiState, dir: &std::path::Path, id: &str) -> Option<String> {
    let active = config::read_config(dir).active_profile_id.as_deref() == Some(id);
    st.0.keys.resolve(id, active)
}

/// Aplica al almacén de claves la preferencia de archivo local (al arrancar).
pub fn init(app: &tauri::AppHandle) {
    let state = app.state::<AiState>();
    if let Ok(dir) = config_dir(app) {
        let on = crate::config::load(&dir)
            .extra
            .get(KEYS_IN_FILE)
            .and_then(|v| v.as_bool())
            .unwrap_or(false);
        state.0.keys.configure(dir, on);
    }
}

// ------------------------------------------------------------------ red

/// Lee la respuesta de error de un servidor y la convierte en `ApiError` (clave redactada).
async fn http_error(resp: reqwest::Response, key: Option<&str>) -> wire::ApiError {
    let status = resp.status().as_u16();
    let retry = resp
        .headers()
        .get("retry-after")
        .and_then(|v| v.to_str().ok())
        .map(String::from);
    let body = resp.text().await.unwrap_or_default();
    wire::format_http_error(status, &body, retry.as_deref(), key)
}

/// Chat en streaming. `emit` devuelve `false` para abandonar (p. ej. canal cerrado).
/// Emite exactamente un evento terminal (`done` o `error`) salvo que `emit` corte antes.
async fn stream_chat(
    client: &Client,
    p: &Profile,
    key: Option<&str>,
    input: &ChatInput<'_>,
    mut emit: impl FnMut(AiChatEvent) -> bool,
) {
    let req = match wire::chat_request(client, p, key, input, p.max_tokens, true) {
        Ok(r) => r,
        Err(m) => {
            emit(AiChatEvent::error(m));
            return;
        }
    };
    let resp = match req.send().await {
        Ok(r) => r,
        Err(e) => {
            emit(AiChatEvent::error(wire::format_network_error(&e, key)));
            return;
        }
    };
    if !resp.status().is_success() {
        emit(http_error(resp, key).await.into_event());
        return;
    }
    let mut parser = sse::SseParser::new();
    let mut mapper = wire::StreamMapper::new(p.protocol);
    let mut body = resp.bytes_stream();
    while let Some(chunk) = body.next().await {
        let bytes = match chunk {
            Ok(b) => b,
            Err(e) => {
                emit(AiChatEvent::error(wire::format_network_error(&e, key)));
                return;
            }
        };
        for ev in parser.feed(&bytes) {
            for out in mapper.handle(&ev) {
                if !emit(out) {
                    return;
                }
            }
            if mapper.is_finished() {
                return;
            }
        }
    }
    for ev in parser.finish() {
        for out in mapper.handle(&ev) {
            if !emit(out) {
                return;
            }
        }
    }
    for out in mapper.finish() {
        if !emit(out) {
            return;
        }
    }
}

async fn list_models(
    client: &Client,
    p: &Profile,
    key: Option<&str>,
) -> Result<Vec<String>, String> {
    let rb = wire::decorate(
        client.get(wire::models_url(p)).timeout(SHORT_TIMEOUT),
        p,
        key,
    )?;
    let resp = rb
        .send()
        .await
        .map_err(|e| wire::format_network_error(&e, key))?;
    if !resp.status().is_success() {
        return Err(http_error(resp, key).await.message);
    }
    let v: serde_json::Value = resp
        .json()
        .await
        .map_err(|_| "El proveedor devolvió una lista de modelos ilegible.".to_string())?;
    Ok(wire::parse_models(&v))
}

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct AiTestResult {
    ok: bool,
    latency_ms: u64,
    message: String,
}

async fn test_connection(client: &Client, p: &Profile, key: Option<&str>) -> AiTestResult {
    let started = Instant::now();
    let fail = |message: String| AiTestResult {
        ok: false,
        latency_ms: started.elapsed().as_millis() as u64,
        message,
    };
    let msgs = [ChatMessage::new("user", "Responde solo con la palabra: ok")];
    let input = ChatInput {
        system: "Eres un asistente breve.",
        messages: &msgs,
        tools: &[],
    };
    let req = match wire::chat_request(client, p, key, &input, 16, false) {
        Ok(r) => r.timeout(SHORT_TIMEOUT),
        Err(m) => return fail(m),
    };
    let resp = match req.send().await {
        Ok(r) => r,
        Err(e) => return fail(wire::format_network_error(&e, key)),
    };
    if !resp.status().is_success() {
        return fail(http_error(resp, key).await.message);
    }
    let v: serde_json::Value = match resp.json().await {
        Ok(v) => v,
        Err(_) => return fail("La respuesta del proveedor no es JSON válido.".into()),
    };
    if v.get("error").is_some_and(|e| !e.is_null()) {
        let msg = wire::format_http_error(200, &v.to_string(), None, key).message;
        return fail(msg);
    }
    let reply = wire::extract_reply(p.protocol, &v).unwrap_or_default();
    let message = if reply.trim().is_empty() {
        "Conexión correcta.".to_string()
    } else {
        format!(
            "Conexión correcta. Respuesta: {}",
            redact(
                reply.trim().chars().take(80).collect::<String>().as_str(),
                key
            )
        )
    };
    AiTestResult {
        ok: true,
        latency_ms: started.elapsed().as_millis() as u64,
        message,
    }
}

#[tauri::command]
pub async fn ai_list_models(
    app: tauri::AppHandle,
    state: tauri::State<'_, AiState>,
    profile_id: String,
) -> Result<Vec<String>, String> {
    let (st, dir) = (state.inner().clone(), config_dir(&app)?);
    let (p, key) = {
        let st = st.clone();
        blocking(move || {
            find_profile(&dir, &profile_id).map(|p| {
                let k = key_for(&st, &dir, &p.id);
                (p, k)
            })
        })
        .await??
    };
    list_models(&st.0.client, &p, key.as_deref()).await
}

#[tauri::command]
pub async fn ai_test_connection(
    app: tauri::AppHandle,
    state: tauri::State<'_, AiState>,
    profile_id: String,
) -> Result<AiTestResult, String> {
    let (st, dir) = (state.inner().clone(), config_dir(&app)?);
    let (p, key) = {
        let st = st.clone();
        blocking(move || {
            find_profile(&dir, &profile_id).map(|p| {
                let k = key_for(&st, &dir, &p.id);
                (p, k)
            })
        })
        .await??
    };
    Ok(test_connection(&st.0.client, &p, key.as_deref()).await)
}

// ------------------------------------------------------------------ chat

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiChatRequest {
    profile_id: String,
    system: String,
    messages: Vec<ChatMessage>,
    #[serde(default)]
    tools: Vec<ToolSpec>,
}

/// Arranca el streaming y devuelve el id de petición enseguida. Los problemas previos
/// (perfil inexistente, mensajes inválidos, falta de clave) se devuelven como `Err`.
#[tauri::command]
pub async fn ai_chat(
    app: tauri::AppHandle,
    state: tauri::State<'_, AiState>,
    request: AiChatRequest,
    on_event: tauri::ipc::Channel<AiChatEvent>,
) -> Result<String, String> {
    if request.messages.is_empty() {
        return Err("No hay mensajes que enviar.".into());
    }
    if request
        .messages
        .iter()
        .any(|m| !matches!(m.role.as_str(), "user" | "assistant" | "tool"))
    {
        return Err("Rol de mensaje inválido (solo 'user', 'assistant' y 'tool').".into());
    }
    let (st, dir) = (state.inner().clone(), config_dir(&app)?);
    let (p, key) = {
        let st = st.clone();
        let id = request.profile_id.clone();
        blocking(move || {
            find_profile(&dir, &id).map(|p| {
                let k = key_for(&st, &dir, &p.id);
                (p, k)
            })
        })
        .await??
    };
    if p.auth_style != config::AuthStyle::None && key.is_none() {
        return Err(
            "Este perfil no tiene clave de API. Configúrala en los ajustes del asistente.".into(),
        );
    }
    let id = config::random_id();
    let mut running = st.0.running.lock().unwrap();
    let task_state = st.clone();
    let task_id = id.clone();
    let handle = spawn(async move {
        let input = ChatInput {
            system: &request.system,
            messages: &request.messages,
            tools: &request.tools,
        };
        stream_chat(&task_state.0.client, &p, key.as_deref(), &input, |ev| {
            on_event.send(ev).is_ok()
        })
        .await;
        task_state.0.running.lock().unwrap().remove(&task_id);
    });
    running.insert(id.clone(), handle);
    Ok(id)
}

/// Herramienta `web_fetch`: texto legible de una URL pública (ver `webfetch.rs`).
#[tauri::command]
pub async fn ai_web_fetch(url: String) -> Result<String, String> {
    webfetch::fetch_text(&url, false).await
}

/// Aborta la petición. Cancelar no envía ningún evento más (ni `done` ni `error`):
/// el frontend sabe que canceló y decide qué mostrar. Cancelar un id desconocido no falla.
#[tauri::command]
pub fn ai_cancel_chat(state: tauri::State<'_, AiState>, request_id: String) -> Result<(), String> {
    if let Some(h) = state.0.running.lock().unwrap().remove(&request_id) {
        h.abort();
    }
    Ok(())
}

// ------------------------------------------------------------------ pruebas en vivo

#[cfg(test)]
mod live_tests {
    use super::config::{AuthStyle, Profile, Protocol};
    use super::*;
    use std::collections::BTreeMap;

    const MODELS: [&str; 3] = [
        "nvidia/nemotron-3.5-lightning:free",
        "google/gemma-4-26b-a4b-it:free",
        "z-ai/glm-5.3:free",
    ];

    fn key() -> Option<String> {
        std::env::var("JAIDEN_TEST_OPENROUTER_KEY")
            .ok()
            .filter(|k| !k.is_empty())
    }

    fn profile(protocol: Protocol, base: &str, model: &str) -> Profile {
        Profile {
            id: "live".into(),
            name: "live".into(),
            protocol,
            base_url: base.into(),
            auth_style: AuthStyle::Bearer,
            model: model.into(),
            max_tokens: 64,
            anthropic_version: "2023-06-01".into(),
            extra_headers: BTreeMap::new(),
            has_key: false,
            use_tools: true,
        }
    }

    async fn live_chat(protocol: Protocol, base: &str) {
        let Some(k) = key() else {
            eprintln!("JAIDEN_TEST_OPENROUTER_KEY no definida; se omite");
            return;
        };
        let client = AiState::new().0.client.clone();
        let msgs = [ChatMessage::new("user", "Di hola en una frase corta.")];
        let mut last_err: Option<AiChatEvent> = None;
        for model in MODELS {
            let p = profile(protocol, base, model);
            let mut events = vec![];
            let input = ChatInput {
                system: "Responde en español, muy breve.",
                messages: &msgs,
                tools: &[],
            };
            stream_chat(&client, &p, Some(&k), &input, |e| {
                events.push(e);
                true
            })
            .await;
            let terminals = events
                .iter()
                .filter(|e| matches!(e, AiChatEvent::Done { .. } | AiChatEvent::Error { .. }))
                .count();
            assert_eq!(terminals, 1, "debe haber un único evento terminal");
            let text: usize = events
                .iter()
                .map(|e| match e {
                    AiChatEvent::Text { text } => text.len(),
                    _ => 0,
                })
                .sum();
            let reasoning: usize = events
                .iter()
                .map(|e| match e {
                    AiChatEvent::Reasoning { text } => text.len(),
                    _ => 0,
                })
                .sum();
            match events.last().unwrap() {
                AiChatEvent::Done { stop_reason, usage } => {
                    eprintln!(
                        "[{protocol:?}] {model}: OK text={text}B reasoning={reasoning}B stop={stop_reason:?} usage={usage:?}"
                    );
                    assert!(text + reasoning > 0, "sin texto ni razonamiento");
                    return;
                }
                err @ AiChatEvent::Error {
                    message,
                    status,
                    retry_after_seconds,
                } => {
                    eprintln!(
                        "[{protocol:?}] {model}: ERROR status={status:?} retry={retry_after_seconds:?} msg={}",
                        redact(message, Some(&k))
                    );
                    assert!(!message.contains(&k));
                    last_err = Some(err.clone());
                }
                _ => unreachable!(),
            }
        }
        match last_err.unwrap() {
            AiChatEvent::Error {
                message, status, ..
            } => {
                assert_eq!(
                    status,
                    Some(429),
                    "todos fallaron y no fue por límite de uso: {message}"
                );
                assert!(message.starts_with("El proveedor"), "{message}");
                eprintln!("[{protocol:?}] todos los modelos devolvieron 429 (error bien formado)");
            }
            _ => unreachable!(),
        }
    }

    #[tokio::test]
    #[ignore]
    async fn live_openai_dialect() {
        live_chat(Protocol::Openai, "https://openrouter.ai/api/v1").await;
    }

    #[tokio::test]
    #[ignore]
    async fn live_anthropic_dialect() {
        live_chat(Protocol::Anthropic, "https://openrouter.ai/api").await;
    }

    #[tokio::test]
    #[ignore]
    async fn live_list_models_both_dialects() {
        let Some(k) = key() else { return };
        let client = AiState::new().0.client.clone();
        for (proto, base) in [
            (Protocol::Openai, "https://openrouter.ai/api/v1"),
            (Protocol::Anthropic, "https://openrouter.ai/api"),
        ] {
            let ids = list_models(&client, &profile(proto, base, "x"), Some(&k))
                .await
                .expect("list_models");
            assert!(!ids.is_empty());
            assert!(
                ids.windows(2).all(|w| w[0] < w[1]),
                "ordenado y sin duplicados"
            );
            eprintln!("[{proto:?}] {} modelos", ids.len());
        }
    }

    #[tokio::test]
    #[ignore]
    async fn live_bad_key_is_redacted_401() {
        let client = AiState::new().0.client.clone();
        let p = profile(Protocol::Openai, "https://openrouter.ai/api/v1", MODELS[0]);
        let mut events = vec![];
        let msgs = [ChatMessage::new("user", "hi")];
        let input = ChatInput {
            system: "s",
            messages: &msgs,
            tools: &[],
        };
        stream_chat(&client, &p, Some("sk-or-invalid-dummy-key"), &input, |e| {
            events.push(e);
            true
        })
        .await;
        match &events[..] {
            [
                AiChatEvent::Error {
                    status: Some(s),
                    message,
                    ..
                },
            ] => {
                assert!(*s == 401 || *s == 403, "{s} {message}");
                assert!(!message.contains("sk-or-invalid-dummy-key"));
            }
            e => panic!("{e:?}"),
        }
    }
}
