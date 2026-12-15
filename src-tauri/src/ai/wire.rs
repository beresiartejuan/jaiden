//! Dialectos de red (OpenAI-compatible y Anthropic): construcción de peticiones,
//! mapeo de eventos SSE a `AiChatEvent` y formato de errores.

use super::config::{AuthStyle, Profile, Protocol, join_url};
use super::keys::redact;
use super::sse::SseEvent;
use reqwest::header::{HeaderName, HeaderValue};
use reqwest::{Client, RequestBuilder};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

/// Llamada a herramienta pedida por el modelo (o repetida en el historial).
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ToolCall {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub arguments: Value,
}

/// Definición de herramienta (esquema JSON de los argumentos), neutral al proveedor.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
pub struct ToolSpec {
    pub name: String,
    pub description: String,
    pub parameters: Value,
}

/// Mensaje del historial. Roles: `user`, `assistant` (con `tool_calls` opcionales) y
/// `tool` (resultado de una llamada, con `tool_call_id`).
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq, Default)]
#[serde(rename_all = "camelCase")]
pub struct ChatMessage {
    pub role: String,
    pub content: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub tool_calls: Vec<ToolCall>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tool_call_id: Option<String>,
}

impl ChatMessage {
    pub fn new(role: &str, content: &str) -> Self {
        Self {
            role: role.into(),
            content: content.into(),
            ..Default::default()
        }
    }
}

/// Entrada de una petición de chat.
pub struct ChatInput<'a> {
    pub system: &'a str,
    pub messages: &'a [ChatMessage],
    pub tools: &'a [ToolSpec],
}

#[derive(Serialize, Debug, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum StopReason {
    End,
    MaxTokens,
    ToolUse,
    Other,
}

#[derive(Serialize, Debug, Clone, Copy, PartialEq, Eq, Default)]
#[serde(rename_all = "camelCase")]
pub struct Usage {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub input_tokens: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub output_tokens: Option<u64>,
}

/// Unión etiquetada que coincide con `AiChatEvent` de `src/lib/ai/types.ts`.
#[derive(Serialize, Debug, Clone, PartialEq)]
#[serde(
    tag = "type",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum AiChatEvent {
    Text {
        text: String,
    },
    Reasoning {
        text: String,
    },
    /// Llamada a herramienta completa (argumentos ya reunidos). Llega antes de `Done`.
    ToolCall {
        id: String,
        name: String,
        arguments: Value,
    },
    Done {
        stop_reason: StopReason,
        #[serde(skip_serializing_if = "Option::is_none")]
        usage: Option<Usage>,
    },
    Error {
        message: String,
        #[serde(skip_serializing_if = "Option::is_none")]
        status: Option<u16>,
        #[serde(skip_serializing_if = "Option::is_none")]
        retry_after_seconds: Option<u64>,
    },
}

impl AiChatEvent {
    pub fn error(message: impl Into<String>) -> Self {
        AiChatEvent::Error {
            message: message.into(),
            status: None,
            retry_after_seconds: None,
        }
    }
}

// ------------------------------------------------------------------ peticiones

pub fn chat_url(p: &Profile) -> String {
    match p.protocol {
        Protocol::Openai => join_url(&p.base_url, "chat/completions"),
        Protocol::Anthropic => join_url(&p.base_url, "v1/messages"),
    }
}

pub fn models_url(p: &Profile) -> String {
    match p.protocol {
        Protocol::Openai => join_url(&p.base_url, "models"),
        Protocol::Anthropic => join_url(&p.base_url, "v1/models?limit=1000"),
    }
}

fn openai_messages(input: &ChatInput) -> Vec<Value> {
    let mut msgs = vec![json!({"role": "system", "content": input.system})];
    for m in input.messages {
        msgs.push(match m.role.as_str() {
            "tool" => json!({"role": "tool", "tool_call_id": m.tool_call_id, "content": m.content}),
            "assistant" if !m.tool_calls.is_empty() => json!({
                "role": "assistant",
                "content": if m.content.is_empty() { Value::Null } else { Value::String(m.content.clone()) },
                "tool_calls": m.tool_calls.iter().map(|c| json!({
                    "id": c.id, "type": "function",
                    "function": {"name": c.name, "arguments": c.arguments.to_string()},
                })).collect::<Vec<_>>(),
            }),
            _ => json!({"role": m.role, "content": m.content}),
        });
    }
    msgs
}

fn anthropic_messages(input: &ChatInput) -> Vec<Value> {
    let mut msgs: Vec<Value> = vec![];
    for m in input.messages {
        match m.role.as_str() {
            "tool" => {
                let block = json!({"type": "tool_result", "tool_use_id": m.tool_call_id, "content": m.content});
                // Resultados consecutivos van juntos en un único mensaje de usuario.
                if let Some(last) = msgs.last_mut()
                    && last["role"] == "user"
                    && last["content"]
                        .as_array()
                        .is_some_and(|a| a.iter().all(|b| b["type"] == "tool_result"))
                {
                    last["content"].as_array_mut().unwrap().push(block);
                } else {
                    msgs.push(json!({"role": "user", "content": [block]}));
                }
            }
            "assistant" if !m.tool_calls.is_empty() => {
                let mut blocks = vec![];
                if !m.content.is_empty() {
                    blocks.push(json!({"type": "text", "text": m.content}));
                }
                for c in &m.tool_calls {
                    blocks.push(json!({"type": "tool_use", "id": c.id, "name": c.name, "input": c.arguments}));
                }
                msgs.push(json!({"role": "assistant", "content": blocks}));
            }
            _ => msgs.push(json!({"role": m.role, "content": m.content})),
        }
    }
    msgs
}

pub fn chat_body(p: &Profile, input: &ChatInput, max_tokens: u32, stream: bool) -> Value {
    match p.protocol {
        Protocol::Openai => {
            let mut b = json!({"model": p.model, "messages": openai_messages(input), "max_tokens": max_tokens, "stream": stream});
            if !input.tools.is_empty() {
                b["tools"] = input
                    .tools
                    .iter()
                    .map(|t| json!({"type": "function", "function": {"name": t.name, "description": t.description, "parameters": t.parameters}}))
                    .collect();
            }
            b
        }
        Protocol::Anthropic => {
            let mut b = json!({"model": p.model, "system": input.system, "messages": anthropic_messages(input), "max_tokens": max_tokens, "stream": stream});
            if !input.tools.is_empty() {
                b["tools"] = input
                    .tools
                    .iter()
                    .map(|t| json!({"name": t.name, "description": t.description, "input_schema": t.parameters}))
                    .collect();
            }
            b
        }
    }
}

/// Aplica autenticación y cabeceras del perfil.
pub fn decorate(
    mut rb: RequestBuilder,
    p: &Profile,
    key: Option<&str>,
) -> Result<RequestBuilder, String> {
    match (p.auth_style, key) {
        (AuthStyle::None, _) => {}
        (_, None) => return Err("Falta la clave de API de este perfil.".into()),
        (AuthStyle::Bearer, Some(k)) => rb = rb.header("Authorization", format!("Bearer {k}")),
        (AuthStyle::XApiKey, Some(k)) => rb = rb.header("x-api-key", k),
    }
    if p.protocol == Protocol::Anthropic {
        rb = rb.header("anthropic-version", &p.anthropic_version);
    }
    for (k, v) in &p.extra_headers {
        if let (Ok(n), Ok(v)) = (
            HeaderName::from_bytes(k.as_bytes()),
            HeaderValue::from_str(v),
        ) {
            rb = rb.header(n, v);
        }
    }
    Ok(rb)
}

pub fn chat_request(
    client: &Client,
    p: &Profile,
    key: Option<&str>,
    input: &ChatInput,
    max_tokens: u32,
    stream: bool,
) -> Result<RequestBuilder, String> {
    let rb = client
        .post(chat_url(p))
        .header("content-type", "application/json")
        .body(chat_body(p, input, max_tokens, stream).to_string());
    let rb = decorate(rb, p, key)?;
    Ok(if stream {
        rb.header("accept", "text/event-stream")
    } else {
        rb
    })
}

// ------------------------------------------------------------------ errores

#[derive(Debug, Clone, PartialEq)]
pub struct ApiError {
    pub message: String,
    pub status: Option<u16>,
    pub retry_after_seconds: Option<u64>,
}

impl ApiError {
    pub fn into_event(self) -> AiChatEvent {
        AiChatEvent::Error {
            message: self.message,
            status: self.status,
            retry_after_seconds: self.retry_after_seconds,
        }
    }
}

fn truncate(s: &str, max: usize) -> String {
    let s = s.trim();
    if s.chars().count() <= max {
        s.to_string()
    } else {
        format!("{}…", s.chars().take(max).collect::<String>())
    }
}

fn as_u64(v: &Value) -> Option<u64> {
    v.as_u64()
        .or_else(|| v.as_f64().filter(|f| *f >= 0.0).map(|f| f.ceil() as u64))
}

/// Extrae `(mensaje, retry_after)` de un cuerpo JSON de error (ambos dialectos + OpenRouter).
fn parse_error_json(v: &Value) -> (Option<String>, Option<u64>) {
    let err = v.get("error");
    let mut msg = match err {
        Some(Value::String(s)) => Some(s.clone()),
        Some(e) => e.get("message").and_then(Value::as_str).map(String::from),
        None => v.get("message").and_then(Value::as_str).map(String::from),
    };
    let raw = err
        .and_then(|e| e.pointer("/metadata/raw"))
        .or_else(|| v.pointer("/metadata/raw"))
        .and_then(Value::as_str)
        .filter(|r| !r.trim().is_empty());
    if let Some(raw) = raw {
        let raw = truncate(raw, 300);
        msg = Some(match msg {
            Some(m) if !m.contains(&raw) => format!("{m} ({raw})"),
            Some(m) => m,
            None => raw,
        });
    }
    let retry = [
        v.get("retry_after_seconds"),
        err.and_then(|e| e.get("retry_after_seconds")),
        err.and_then(|e| e.pointer("/metadata/retry_after_seconds")),
    ]
    .into_iter()
    .flatten()
    .find_map(as_u64);
    (msg, retry)
}

/// Mensaje en español para una respuesta HTTP no 2xx.
pub fn format_http_error(
    status: u16,
    body: &str,
    retry_after_header: Option<&str>,
    key: Option<&str>,
) -> ApiError {
    let json: Option<Value> = serde_json::from_str(body).ok();
    let (msg, retry_body) = json.as_ref().map(parse_error_json).unwrap_or((None, None));
    let detail = msg.unwrap_or_else(|| truncate(body, 300));
    let message = if detail.is_empty() {
        format!("El proveedor respondió {status}.")
    } else {
        format!(
            "El proveedor respondió {status}: {}",
            truncate(&detail, 600)
        )
    };
    let retry = retry_after_header
        .and_then(|h| h.trim().parse::<u64>().ok())
        .or(retry_body);
    ApiError {
        message: redact(&message, key),
        status: Some(status),
        retry_after_seconds: retry,
    }
}

/// Mensaje en español para un fallo de red de `reqwest`.
pub fn format_network_error(e: &reqwest::Error, key: Option<&str>) -> String {
    let mut detail = e.to_string();
    if let Some(u) = e.url() {
        detail = detail.replace(u.as_str(), "(url)");
    }
    let mut src = std::error::Error::source(e);
    while let Some(s) = src {
        detail = format!("{detail}: {s}");
        src = s.source();
    }
    let msg = if e.is_timeout() {
        "Se agotó el tiempo de espera de la conexión con el proveedor.".to_string()
    } else if e.is_connect() {
        format!("No se pudo conectar con el proveedor ({detail}).")
    } else {
        format!("Error de red al hablar con el proveedor ({detail}).")
    };
    redact(&msg, key)
}

// ------------------------------------------------------------------ mapeo de streams

fn stop_openai(s: &str) -> StopReason {
    match s {
        "stop" => StopReason::End,
        "length" => StopReason::MaxTokens,
        "tool_calls" | "function_call" => StopReason::ToolUse,
        _ => StopReason::Other,
    }
}

fn stop_anthropic(s: &str) -> StopReason {
    match s {
        "end_turn" => StopReason::End,
        "max_tokens" => StopReason::MaxTokens,
        "tool_use" => StopReason::ToolUse,
        _ => StopReason::Other,
    }
}

/// Convierte eventos SSE de un dialecto en eventos de chat. Emite exactamente un evento terminal.
pub struct StreamMapper {
    protocol: Protocol,
    stop: Option<StopReason>,
    input: Option<u64>,
    output: Option<u64>,
    finished: bool,
    calls: Vec<PendingCall>,
    call_seq: u32,
}

/// Llamada a herramienta que aún se está reuniendo desde los deltas del stream.
struct PendingCall {
    index: u64,
    id: String,
    name: String,
    args: String,
}

fn finish_call(c: PendingCall, seq: u32) -> AiChatEvent {
    let raw = c.args.trim();
    let arguments = if raw.is_empty() {
        json!({})
    } else {
        match serde_json::from_str::<Value>(raw) {
            Ok(v) if v.is_object() => v,
            _ => json!({"_invalidJson": raw}),
        }
    };
    let id = if c.id.is_empty() {
        format!("call_{seq}")
    } else {
        c.id
    };
    AiChatEvent::ToolCall {
        id,
        name: c.name,
        arguments,
    }
}

impl StreamMapper {
    pub fn new(protocol: Protocol) -> Self {
        Self {
            protocol,
            stop: None,
            input: None,
            output: None,
            finished: false,
            calls: vec![],
            call_seq: 0,
        }
    }

    pub fn is_finished(&self) -> bool {
        self.finished
    }

    fn usage(&self) -> Option<Usage> {
        (self.input.is_some() || self.output.is_some()).then_some(Usage {
            input_tokens: self.input,
            output_tokens: self.output,
        })
    }

    /// Emite las llamadas pendientes (si las hay) y el evento terminal.
    fn done(&mut self) -> Vec<AiChatEvent> {
        let mut out = self.flush_calls();
        self.finished = true;
        let mut stop = self.stop.unwrap_or(StopReason::Other);
        if self.call_seq > 0 {
            stop = StopReason::ToolUse;
        }
        out.push(AiChatEvent::Done {
            stop_reason: stop,
            usage: self.usage(),
        });
        out
    }

    fn flush_calls(&mut self) -> Vec<AiChatEvent> {
        let calls = std::mem::take(&mut self.calls);
        calls
            .into_iter()
            .map(|c| {
                self.call_seq += 1;
                finish_call(c, self.call_seq)
            })
            .collect()
    }

    fn fail(&mut self, ev: AiChatEvent) -> AiChatEvent {
        self.finished = true;
        ev
    }

    pub fn handle(&mut self, ev: &SseEvent) -> Vec<AiChatEvent> {
        if self.finished {
            return vec![];
        }
        match self.protocol {
            Protocol::Openai => self.openai(ev),
            Protocol::Anthropic => self.anthropic(ev),
        }
    }

    /// El flujo terminó sin evento terminal explícito.
    pub fn finish(&mut self) -> Vec<AiChatEvent> {
        if self.finished {
            return vec![];
        }
        if self.stop.is_some() {
            self.done()
        } else {
            vec![self.fail(AiChatEvent::error(
                "La conexión se cerró antes de que terminara la respuesta.",
            ))]
        }
    }

    fn openai(&mut self, ev: &SseEvent) -> Vec<AiChatEvent> {
        let data = ev.data.trim();
        if data == "[DONE]" {
            return self.done();
        }
        let Ok(v) = serde_json::from_str::<Value>(data) else {
            return vec![];
        };
        if v.get("error").is_some_and(|e| !e.is_null()) {
            let (msg, retry) = parse_error_json(&v);
            let status = v
                .pointer("/error/code")
                .and_then(|c| c.as_u64().or_else(|| c.as_str()?.parse().ok()));
            let message = format!(
                "El proveedor devolvió un error: {}",
                msg.unwrap_or_else(|| "desconocido".into())
            );
            return vec![
                self.fail(AiChatEvent::Error {
                    message,
                    status: status
                        .and_then(|s| u16::try_from(s).ok())
                        .filter(|s| (100..600).contains(s)),
                    retry_after_seconds: retry,
                }),
            ];
        }
        if let Some(u) = v.get("usage").filter(|u| u.is_object()) {
            self.input = u
                .get("prompt_tokens")
                .and_then(Value::as_u64)
                .or(self.input);
            self.output = u
                .get("completion_tokens")
                .and_then(Value::as_u64)
                .or(self.output);
        }
        let mut out = vec![];
        if let Some(choice) = v.pointer("/choices/0") {
            let delta = choice.get("delta");
            for k in ["reasoning", "reasoning_content"] {
                if let Some(t) = delta
                    .and_then(|d| d.get(k))
                    .and_then(Value::as_str)
                    .filter(|t| !t.is_empty())
                {
                    out.push(AiChatEvent::Reasoning { text: t.into() });
                    break;
                }
            }
            if let Some(t) = delta
                .and_then(|d| d.get("content"))
                .and_then(Value::as_str)
                .filter(|t| !t.is_empty())
            {
                out.push(AiChatEvent::Text { text: t.into() });
            }
            for tc in delta
                .and_then(|d| d.get("tool_calls"))
                .and_then(Value::as_array)
                .into_iter()
                .flatten()
            {
                let index = tc.get("index").and_then(Value::as_u64).unwrap_or(0);
                let id = tc.get("id").and_then(Value::as_str).unwrap_or("");
                let f = tc.get("function");
                let name = f
                    .and_then(|f| f.get("name"))
                    .and_then(Value::as_str)
                    .unwrap_or("");
                let args = f
                    .and_then(|f| f.get("arguments"))
                    .and_then(Value::as_str)
                    .unwrap_or("");
                let pos = self.calls.iter().position(|c| {
                    c.index == index && (id.is_empty() || c.id.is_empty() || c.id == id)
                });
                let c = match pos {
                    Some(i) => &mut self.calls[i],
                    None => {
                        self.calls.push(PendingCall {
                            index,
                            id: String::new(),
                            name: String::new(),
                            args: String::new(),
                        });
                        self.calls.last_mut().unwrap()
                    }
                };
                if !id.is_empty() {
                    c.id = id.into();
                }
                c.name.push_str(name);
                c.args.push_str(args);
            }
            if let Some(f) = choice.get("finish_reason").and_then(Value::as_str) {
                self.stop = Some(stop_openai(f));
            }
        }
        out
    }

    fn anthropic(&mut self, ev: &SseEvent) -> Vec<AiChatEvent> {
        let Ok(v) = serde_json::from_str::<Value>(ev.data.trim()) else {
            return vec![];
        };
        let kind = v
            .get("type")
            .and_then(Value::as_str)
            .or(ev.event.as_deref())
            .unwrap_or("");
        match kind {
            "message_start" => {
                if let Some(u) = v.pointer("/message/usage") {
                    self.input = u.get("input_tokens").and_then(Value::as_u64).or(self.input);
                    self.output = u
                        .get("output_tokens")
                        .and_then(Value::as_u64)
                        .or(self.output);
                }
                vec![]
            }
            "content_block_start" => {
                let b = v.get("content_block");
                if b.and_then(|b| b.get("type")).and_then(Value::as_str) == Some("tool_use") {
                    let s = |k: &str| {
                        b.and_then(|b| b.get(k))
                            .and_then(Value::as_str)
                            .unwrap_or("")
                            .to_string()
                    };
                    let index = v.get("index").and_then(Value::as_u64).unwrap_or(0);
                    self.calls.push(PendingCall {
                        index,
                        id: s("id"),
                        name: s("name"),
                        args: String::new(),
                    });
                }
                vec![]
            }
            "content_block_stop" => {
                let index = v.get("index").and_then(Value::as_u64).unwrap_or(0);
                match self.calls.iter().position(|c| c.index == index) {
                    Some(i) => {
                        let c = self.calls.remove(i);
                        self.call_seq += 1;
                        vec![finish_call(c, self.call_seq)]
                    }
                    None => vec![],
                }
            }
            "content_block_delta" => {
                let d = v.get("delta");
                match d.and_then(|d| d.get("type")).and_then(Value::as_str) {
                    Some("input_json_delta") => {
                        let index = v.get("index").and_then(Value::as_u64).unwrap_or(0);
                        let part = d
                            .and_then(|d| d.get("partial_json"))
                            .and_then(Value::as_str)
                            .unwrap_or("");
                        if let Some(c) = self.calls.iter_mut().find(|c| c.index == index) {
                            c.args.push_str(part);
                        }
                        vec![]
                    }
                    Some("text_delta") => d
                        .and_then(|d| d.get("text"))
                        .and_then(Value::as_str)
                        .filter(|t| !t.is_empty())
                        .map(|t| vec![AiChatEvent::Text { text: t.into() }])
                        .unwrap_or_default(),
                    Some("thinking_delta") => d
                        .and_then(|d| d.get("thinking"))
                        .and_then(Value::as_str)
                        .filter(|t| !t.is_empty())
                        .map(|t| vec![AiChatEvent::Reasoning { text: t.into() }])
                        .unwrap_or_default(),
                    _ => vec![],
                }
            }
            "message_delta" => {
                if let Some(s) = v.pointer("/delta/stop_reason").and_then(Value::as_str) {
                    self.stop = Some(stop_anthropic(s));
                }
                if let Some(u) = v.get("usage") {
                    self.input = u.get("input_tokens").and_then(Value::as_u64).or(self.input);
                    self.output = u
                        .get("output_tokens")
                        .and_then(Value::as_u64)
                        .or(self.output);
                }
                vec![]
            }
            "message_stop" => self.done(),
            "error" => {
                let (msg, retry) = parse_error_json(&v);
                let status = match v.pointer("/error/type").and_then(Value::as_str) {
                    Some("rate_limit_error") => Some(429),
                    Some("overloaded_error") => Some(529),
                    _ => None,
                };
                let message = format!(
                    "El proveedor devolvió un error: {}",
                    msg.unwrap_or_else(|| "desconocido".into())
                );
                vec![self.fail(AiChatEvent::Error {
                    message,
                    status,
                    retry_after_seconds: retry,
                })]
            }
            _ => vec![],
        }
    }
}

// ------------------------------------------------------------------ respuestas no streaming

/// Texto de una respuesta no streaming (para la prueba de conexión).
pub fn extract_reply(protocol: Protocol, v: &Value) -> Option<String> {
    match protocol {
        Protocol::Openai => v
            .pointer("/choices/0/message/content")
            .and_then(Value::as_str)
            .map(String::from),
        Protocol::Anthropic => v.get("content")?.as_array()?.iter().find_map(|b| {
            (b.get("type")?.as_str()? == "text")
                .then(|| b.get("text")?.as_str().map(String::from))
                .flatten()
        }),
    }
}

/// `data[].id` ordenado y sin duplicados (también acepta un arreglo raíz).
pub fn parse_models(v: &Value) -> Vec<String> {
    let arr = v
        .get("data")
        .and_then(Value::as_array)
        .or_else(|| v.as_array());
    let mut ids: Vec<String> = arr
        .into_iter()
        .flatten()
        .filter_map(|m| m.get("id").and_then(Value::as_str).map(String::from))
        .collect();
    ids.sort();
    ids.dedup();
    ids
}

#[cfg(test)]
mod tests {
    use super::super::config::AuthStyle;
    use super::super::sse::SseParser;
    use super::*;
    use std::collections::BTreeMap;

    fn profile(protocol: Protocol) -> Profile {
        Profile {
            id: "p1".into(),
            name: "t".into(),
            protocol,
            base_url: "https://x.test/api".into(),
            auth_style: AuthStyle::Bearer,
            model: "m".into(),
            max_tokens: 50,
            anthropic_version: "2023-06-01".into(),
            extra_headers: BTreeMap::new(),
            has_key: false,
            use_tools: true,
        }
    }

    fn run(protocol: Protocol, stream: &str) -> Vec<AiChatEvent> {
        let mut p = SseParser::new();
        let mut m = StreamMapper::new(protocol);
        let mut out = vec![];
        for e in p.feed(stream.as_bytes()).into_iter().chain(p.finish()) {
            out.extend(m.handle(&e));
        }
        out.extend(m.finish());
        out
    }

    const OPENAI_FIXTURE: &str = concat!(
        ": OPENROUTER PROCESSING\n\n",
        "data: {\"choices\":[{\"delta\":{\"content\":\"\",\"reasoning\":\"Here\"}}]}\n\n",
        "data: {\"choices\":[{\"index\":0,\"delta\":{\"content\":\"Hola\",\"role\":\"assistant\"},\"finish_reason\":null}]}\n\n",
        "data: {\"choices\":[{\"delta\":{\"content\":\" mundo\"},\"finish_reason\":\"length\"}]}\n\n",
        "data: {\"choices\":[],\"usage\":{\"prompt_tokens\":12,\"completion_tokens\":5}}\n\n",
        "data: [DONE]\n\n",
        "data: {\"choices\":[{\"delta\":{\"content\":\"ignorado\"}}]}\n\n",
    );

    #[test]
    fn openai_mapping() {
        let ev = run(Protocol::Openai, OPENAI_FIXTURE);
        assert_eq!(
            ev,
            vec![
                AiChatEvent::Reasoning {
                    text: "Here".into()
                },
                AiChatEvent::Text {
                    text: "Hola".into()
                },
                AiChatEvent::Text {
                    text: " mundo".into()
                },
                AiChatEvent::Done {
                    stop_reason: StopReason::MaxTokens,
                    usage: Some(Usage {
                        input_tokens: Some(12),
                        output_tokens: Some(5)
                    })
                },
            ]
        );
    }

    #[test]
    fn openai_reasoning_content_and_other_stop() {
        let s = "data: {\"choices\":[{\"delta\":{\"reasoning_content\":\"hm\"},\"finish_reason\":\"content_filter\"}]}\n\ndata: [DONE]\n\n";
        assert_eq!(
            run(Protocol::Openai, s),
            vec![
                AiChatEvent::Reasoning { text: "hm".into() },
                AiChatEvent::Done {
                    stop_reason: StopReason::Other,
                    usage: None
                }
            ]
        );
    }

    #[test]
    fn openai_stream_ends_without_done() {
        let s =
            "data: {\"choices\":[{\"delta\":{\"content\":\"a\"},\"finish_reason\":\"stop\"}]}\n\n";
        let ev = run(Protocol::Openai, s);
        assert_eq!(
            ev.last(),
            Some(&AiChatEvent::Done {
                stop_reason: StopReason::End,
                usage: None
            })
        );
        let ev = run(
            Protocol::Openai,
            "data: {\"choices\":[{\"delta\":{\"content\":\"a\"}}]}\n\n",
        );
        assert!(matches!(ev.last(), Some(AiChatEvent::Error { .. })));
    }

    #[test]
    fn openai_in_stream_error() {
        let s = "data: {\"error\":{\"message\":\"Provider returned error\",\"code\":429,\"metadata\":{\"raw\":\"temporarily rate-limited upstream\"}}}\n\n";
        let ev = run(Protocol::Openai, s);
        assert_eq!(ev.len(), 1);
        match &ev[0] {
            AiChatEvent::Error {
                message, status, ..
            } => {
                assert_eq!(*status, Some(429));
                assert!(
                    message.contains("Provider returned error") && message.contains("rate-limited")
                );
            }
            e => panic!("{e:?}"),
        }
    }

    const ANTHROPIC_FIXTURE: &str = concat!(
        "event: message_start\ndata: {\"type\":\"message_start\",\"message\":{\"usage\":{\"input_tokens\":9,\"output_tokens\":1}}}\n\n",
        "event: content_block_start\ndata: {\"type\":\"content_block_start\",\"index\":0,\"content_block\":{\"type\":\"thinking\",\"thinking\":\"\"}}\n\n",
        "event: ping\ndata: {\"type\":\"ping\"}\n\n",
        "event: content_block_delta\ndata: {\"type\":\"content_block_delta\",\"index\":0,\"delta\":{\"type\":\"thinking_delta\",\"thinking\":\"Pienso\"}}\n\n",
        "event: content_block_delta\ndata: {\"type\":\"content_block_delta\",\"index\":0,\"delta\":{\"type\":\"signature_delta\",\"signature\":\"abc\"}}\n\n",
        "event: content_block_start\ndata: {\"type\":\"content_block_start\",\"index\":1,\"content_block\":{\"type\":\"text\",\"text\":\"\"}}\n\n",
        "event: content_block_delta\ndata: {\"type\":\"content_block_delta\",\"index\":1,\"delta\":{\"type\":\"text_delta\",\"text\":\"Hola\"}}\n\n",
        "event: message_delta\ndata: {\"type\":\"message_delta\",\"delta\":{\"stop_reason\":\"end_turn\"},\"usage\":{\"output_tokens\":7}}\n\n",
        "event: message_stop\ndata: {\"type\":\"message_stop\"}\n\n",
    );

    #[test]
    fn anthropic_mapping() {
        assert_eq!(
            run(Protocol::Anthropic, ANTHROPIC_FIXTURE),
            vec![
                AiChatEvent::Reasoning {
                    text: "Pienso".into()
                },
                AiChatEvent::Text {
                    text: "Hola".into()
                },
                AiChatEvent::Done {
                    stop_reason: StopReason::End,
                    usage: Some(Usage {
                        input_tokens: Some(9),
                        output_tokens: Some(7)
                    })
                },
            ]
        );
    }

    #[test]
    fn anthropic_error_event_and_chunking() {
        let s = "event: error\ndata: {\"type\":\"error\",\"error\":{\"type\":\"rate_limit_error\",\"message\":\"Provider returned error\"},\"metadata\":{\"raw\":\"temporarily rate-limited upstream\"}}\n\n";
        let ev = run(Protocol::Anthropic, s);
        match &ev[..] {
            [
                AiChatEvent::Error {
                    message,
                    status: Some(429),
                    ..
                },
            ] => {
                assert!(message.contains("rate-limited"));
            }
            e => panic!("{e:?}"),
        }
        // Mismo resultado byte a byte.
        let mut p = SseParser::new();
        let mut m = StreamMapper::new(Protocol::Anthropic);
        let mut out = vec![];
        for b in ANTHROPIC_FIXTURE.as_bytes().chunks(3) {
            for e in p.feed(b) {
                out.extend(m.handle(&e));
            }
        }
        assert_eq!(out.len(), 3);
    }

    #[test]
    fn anthropic_max_tokens() {
        let s = "data: {\"type\":\"message_delta\",\"delta\":{\"stop_reason\":\"max_tokens\"}}\n\ndata: {\"type\":\"message_stop\"}\n\n";
        assert_eq!(
            run(Protocol::Anthropic, s),
            vec![AiChatEvent::Done {
                stop_reason: StopReason::MaxTokens,
                usage: None
            }]
        );
    }

    #[test]
    fn http_errors() {
        let b = r#"{"error":{"message":"Provider returned error","code":429,"metadata":{"raw":"x is temporarily rate-limited upstream"}}}"#;
        let e = format_http_error(429, b, Some("7"), None);
        assert_eq!(e.status, Some(429));
        assert_eq!(e.retry_after_seconds, Some(7));
        assert!(
            e.message
                .starts_with("El proveedor respondió 429: Provider returned error")
        );
        assert!(e.message.contains("rate-limited upstream"));

        let b = r#"{"type":"error","error":{"type":"rate_limit_error","message":"Provider returned error"},"metadata":{"raw":"slow down"},"retry_after_seconds":3}"#;
        let e = format_http_error(429, b, None, None);
        assert_eq!(e.retry_after_seconds, Some(3));
        assert!(e.message.contains("slow down"));

        let e = format_http_error(502, "<html>Bad gateway</html>", None, None);
        assert!(e.message.contains("Bad gateway") && e.retry_after_seconds.is_none());
        assert_eq!(
            format_http_error(500, "", None, None).message,
            "El proveedor respondió 500."
        );

        let e = format_http_error(
            401,
            r#"{"error":{"message":"bad key sk-secret-1"}}"#,
            None,
            Some("sk-secret-1"),
        );
        assert!(!e.message.contains("sk-secret-1") && e.message.contains("***"));
    }

    #[test]
    fn urls_and_bodies() {
        let o = profile(Protocol::Openai);
        assert_eq!(chat_url(&o), "https://x.test/api/chat/completions");
        assert_eq!(models_url(&o), "https://x.test/api/models");
        let a = profile(Protocol::Anthropic);
        assert_eq!(chat_url(&a), "https://x.test/api/v1/messages");
        let msgs = [ChatMessage::new("user", "hi")];
        let input = ChatInput {
            system: "sys",
            messages: &msgs,
            tools: &[],
        };
        let b = chat_body(&o, &input, 50, true);
        assert_eq!(b["messages"][0], json!({"role":"system","content":"sys"}));
        assert_eq!(b["messages"][1]["content"], "hi");
        assert_eq!(b["stream"], true);
        let b = chat_body(&a, &input, 50, true);
        assert_eq!(b["system"], "sys");
        assert!(b.get("temperature").is_none() && b.get("thinking").is_none());
        assert_eq!(b["messages"].as_array().unwrap().len(), 1);
    }

    #[test]
    fn auth_headers() {
        let c = Client::new();
        let mut p = profile(Protocol::Anthropic);
        p.extra_headers.insert("X-Title".into(), "Jaiden".into());
        let req = chat_request(
            &c,
            &p,
            Some("K"),
            &ChatInput {
                system: "s",
                messages: &[],
                tools: &[],
            },
            10,
            true,
        )
        .unwrap()
        .build()
        .unwrap();
        let h = req.headers();
        assert_eq!(h["authorization"], "Bearer K");
        assert_eq!(h["anthropic-version"], "2023-06-01");
        assert_eq!(h["x-title"], "Jaiden");
        p.auth_style = AuthStyle::XApiKey;
        let req = chat_request(
            &c,
            &p,
            Some("K"),
            &ChatInput {
                system: "s",
                messages: &[],
                tools: &[],
            },
            10,
            true,
        )
        .unwrap()
        .build()
        .unwrap();
        assert_eq!(req.headers()["x-api-key"], "K");
        assert!(req.headers().get("authorization").is_none());
        p.auth_style = AuthStyle::None;
        let req = chat_request(
            &c,
            &p,
            None,
            &ChatInput {
                system: "s",
                messages: &[],
                tools: &[],
            },
            10,
            true,
        )
        .unwrap()
        .build()
        .unwrap();
        assert!(
            req.headers().get("authorization").is_none()
                && req.headers().get("x-api-key").is_none()
        );
        p.auth_style = AuthStyle::Bearer;
        assert!(
            chat_request(
                &c,
                &p,
                None,
                &ChatInput {
                    system: "s",
                    messages: &[],
                    tools: &[]
                },
                10,
                true
            )
            .is_err()
        );
    }

    #[test]
    fn event_serialization_matches_ts() {
        let j = serde_json::to_value(AiChatEvent::Done {
            stop_reason: StopReason::MaxTokens,
            usage: Some(Usage {
                input_tokens: Some(1),
                output_tokens: None,
            }),
        })
        .unwrap();
        assert_eq!(
            j,
            json!({"type":"done","stopReason":"max_tokens","usage":{"inputTokens":1}})
        );
        let j = serde_json::to_value(AiChatEvent::Error {
            message: "m".into(),
            status: Some(429),
            retry_after_seconds: Some(2),
        })
        .unwrap();
        assert_eq!(
            j,
            json!({"type":"error","message":"m","status":429,"retryAfterSeconds":2})
        );
        assert_eq!(
            serde_json::to_value(AiChatEvent::Text { text: "a".into() }).unwrap(),
            json!({"type":"text","text":"a"})
        );
    }

    #[test]
    fn models_and_reply() {
        let v = json!({"data":[{"id":"b"},{"id":"a"},{"id":"b"},{"x":1}]});
        assert_eq!(parse_models(&v), vec!["a", "b"]);
        assert_eq!(
            extract_reply(
                Protocol::Openai,
                &json!({"choices":[{"message":{"content":"ok"}}]})
            )
            .as_deref(),
            Some("ok")
        );
        assert_eq!(
            extract_reply(
                Protocol::Anthropic,
                &json!({"content":[{"type":"thinking"},{"type":"text","text":"ok"}]})
            )
            .as_deref(),
            Some("ok")
        );
    }

    #[test]
    fn openai_tool_calls_stream() {
        let s = concat!(
            "data: {\"choices\":[{\"delta\":{\"role\":\"assistant\",\"content\":\"Voy\"}}]}\n\n",
            "data: {\"choices\":[{\"delta\":{\"tool_calls\":[{\"index\":0,\"id\":\"call_a\",\"type\":\"function\",\"function\":{\"name\":\"read_cell\",\"arguments\":\"\"}}]}}]}\n\n",
            "data: {\"choices\":[{\"delta\":{\"tool_calls\":[{\"index\":0,\"function\":{\"arguments\":\"{\\\"n\\\":\"}}]}}]}\n\n",
            "data: {\"choices\":[{\"delta\":{\"tool_calls\":[{\"index\":0,\"function\":{\"arguments\":\"2}\"}}]}}]}\n\n",
            "data: {\"choices\":[{\"delta\":{\"tool_calls\":[{\"index\":1,\"id\":\"call_b\",\"function\":{\"name\":\"read_sheet\",\"arguments\":\"\"}}]}}]}\n\n",
            "data: {\"choices\":[{\"delta\":{},\"finish_reason\":\"tool_calls\"}]}\n\n",
            "data: [DONE]\n\n",
        );
        assert_eq!(
            run(Protocol::Openai, s),
            vec![
                AiChatEvent::Text { text: "Voy".into() },
                AiChatEvent::ToolCall {
                    id: "call_a".into(),
                    name: "read_cell".into(),
                    arguments: json!({"n": 2})
                },
                AiChatEvent::ToolCall {
                    id: "call_b".into(),
                    name: "read_sheet".into(),
                    arguments: json!({})
                },
                AiChatEvent::Done {
                    stop_reason: StopReason::ToolUse,
                    usage: None
                },
            ]
        );
    }

    #[test]
    fn openai_tool_call_invalid_json_and_missing_id() {
        let s = "data: {\"choices\":[{\"delta\":{\"tool_calls\":[{\"function\":{\"name\":\"x\",\"arguments\":\"{oops\"}}]},\"finish_reason\":\"stop\"}]}\n\ndata: [DONE]\n\n";
        let ev = run(Protocol::Openai, s);
        assert_eq!(
            ev[0],
            AiChatEvent::ToolCall {
                id: "call_1".into(),
                name: "x".into(),
                arguments: json!({"_invalidJson": "{oops"})
            }
        );
        assert!(matches!(
            ev[1],
            AiChatEvent::Done {
                stop_reason: StopReason::ToolUse,
                ..
            }
        ));
    }

    #[test]
    fn anthropic_tool_use_stream() {
        let s = concat!(
            "event: message_start\ndata: {\"type\":\"message_start\",\"message\":{\"usage\":{\"input_tokens\":3}}}\n\n",
            "event: content_block_start\ndata: {\"type\":\"content_block_start\",\"index\":0,\"content_block\":{\"type\":\"text\",\"text\":\"\"}}\n\n",
            "event: content_block_delta\ndata: {\"type\":\"content_block_delta\",\"index\":0,\"delta\":{\"type\":\"text_delta\",\"text\":\"Miro\"}}\n\n",
            "event: content_block_stop\ndata: {\"type\":\"content_block_stop\",\"index\":0}\n\n",
            "event: content_block_start\ndata: {\"type\":\"content_block_start\",\"index\":1,\"content_block\":{\"type\":\"tool_use\",\"id\":\"toolu_1\",\"name\":\"insert_cell\",\"input\":{}}}\n\n",
            "event: content_block_delta\ndata: {\"type\":\"content_block_delta\",\"index\":1,\"delta\":{\"type\":\"input_json_delta\",\"partial_json\":\"{\\\"type\\\":\\\"math\\\",\"}}\n\n",
            "event: content_block_delta\ndata: {\"type\":\"content_block_delta\",\"index\":1,\"delta\":{\"type\":\"input_json_delta\",\"partial_json\":\"\\\"source\\\":\\\"x^2\\\"}\"}}\n\n",
            "event: content_block_stop\ndata: {\"type\":\"content_block_stop\",\"index\":1}\n\n",
            "event: message_delta\ndata: {\"type\":\"message_delta\",\"delta\":{\"stop_reason\":\"tool_use\"},\"usage\":{\"output_tokens\":20}}\n\n",
            "event: message_stop\ndata: {\"type\":\"message_stop\"}\n\n",
        );
        assert_eq!(
            run(Protocol::Anthropic, s),
            vec![
                AiChatEvent::Text {
                    text: "Miro".into()
                },
                AiChatEvent::ToolCall {
                    id: "toolu_1".into(),
                    name: "insert_cell".into(),
                    arguments: json!({"type": "math", "source": "x^2"})
                },
                AiChatEvent::Done {
                    stop_reason: StopReason::ToolUse,
                    usage: Some(Usage {
                        input_tokens: Some(3),
                        output_tokens: Some(20)
                    })
                },
            ]
        );
    }

    #[test]
    fn tool_messages_and_specs_in_request_bodies() {
        let tools = [ToolSpec {
            name: "read_cell".into(),
            description: "d".into(),
            parameters: json!({"type":"object","properties":{"n":{"type":"integer"}}}),
        }];
        let msgs = [
            ChatMessage::new("user", "hola"),
            ChatMessage {
                role: "assistant".into(),
                content: "".into(),
                tool_calls: vec![
                    ToolCall {
                        id: "c1".into(),
                        name: "read_cell".into(),
                        arguments: json!({"n": 1}),
                    },
                    ToolCall {
                        id: "c2".into(),
                        name: "read_cell".into(),
                        arguments: json!({"n": 2}),
                    },
                ],
                tool_call_id: None,
            },
            ChatMessage {
                role: "tool".into(),
                content: "r1".into(),
                tool_calls: vec![],
                tool_call_id: Some("c1".into()),
            },
            ChatMessage {
                role: "tool".into(),
                content: "r2".into(),
                tool_calls: vec![],
                tool_call_id: Some("c2".into()),
            },
        ];
        let input = ChatInput {
            system: "sys",
            messages: &msgs,
            tools: &tools,
        };
        let o = chat_body(&profile(Protocol::Openai), &input, 10, true);
        assert_eq!(o["tools"][0]["function"]["name"], "read_cell");
        assert_eq!(o["tools"][0]["type"], "function");
        assert_eq!(o["messages"][2]["content"], Value::Null);
        assert_eq!(o["messages"][2]["tool_calls"][1]["id"], "c2");
        assert_eq!(
            o["messages"][2]["tool_calls"][0]["function"]["arguments"],
            "{\"n\":1}"
        );
        assert_eq!(
            o["messages"][3],
            json!({"role":"tool","tool_call_id":"c1","content":"r1"})
        );
        assert_eq!(o["messages"].as_array().unwrap().len(), 5);

        let a = chat_body(&profile(Protocol::Anthropic), &input, 10, true);
        assert_eq!(a["tools"][0]["input_schema"]["type"], "object");
        let m = a["messages"].as_array().unwrap();
        assert_eq!(m.len(), 3);
        assert_eq!(
            m[1]["content"][0],
            json!({"type":"tool_use","id":"c1","name":"read_cell","input":{"n":1}})
        );
        assert_eq!(m[2]["role"], "user");
        assert_eq!(m[2]["content"].as_array().unwrap().len(), 2);
        assert_eq!(
            m[2]["content"][1],
            json!({"type":"tool_result","tool_use_id":"c2","content":"r2"})
        );

        // Sin herramientas no se envía el campo.
        let none = chat_body(
            &profile(Protocol::Openai),
            &ChatInput {
                system: "s",
                messages: &msgs[..1],
                tools: &[],
            },
            10,
            true,
        );
        assert!(none.get("tools").is_none());
    }

    #[test]
    fn tool_call_event_serialization() {
        let j = serde_json::to_value(AiChatEvent::ToolCall {
            id: "a".into(),
            name: "n".into(),
            arguments: json!({"x":1}),
        })
        .unwrap();
        assert_eq!(
            j,
            json!({"type":"toolCall","id":"a","name":"n","arguments":{"x":1}})
        );
        let j = serde_json::to_value(AiChatEvent::Done {
            stop_reason: StopReason::ToolUse,
            usage: None,
        })
        .unwrap();
        assert_eq!(j, json!({"type":"done","stopReason":"tool_use"}));
    }
}
