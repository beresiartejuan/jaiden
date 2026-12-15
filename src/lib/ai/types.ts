// Contract between the AI assistant UI and the Rust `ai` module (src-tauri/src/ai/).
// See docs/ARCHITECTURE.md › "Asistente de IA". The assistant is an agent: it can call tools
// (read/insert/edit/delete/run cells, evaluate, web_fetch) that the frontend executes under the
// user's permissions (tools.ts). Without tools it only proposes code blocks.

/** Wire dialect spoken by the provider. */
export type AiProtocol = "openai" | "anthropic";

/** How the API key is sent. */
export type AiAuthStyle = "bearer" | "x-api-key" | "none";

export interface AiProfile {
  id: string;
  name: string;
  protocol: AiProtocol;
  /**
   * openai:    base INCLUDING the version segment, e.g. https://openrouter.ai/api/v1 → POST {base}/chat/completions
   * anthropic: base WITHOUT /v1, e.g. https://openrouter.ai/api → POST {base}/v1/messages
   */
  baseUrl: string;
  authStyle: AiAuthStyle;
  model: string;
  maxTokens: number;
  /** Only for protocol "anthropic". Default "2023-06-01" (accepted by Anthropic and compatible servers). */
  anthropicVersion: string;
  /** Extra HTTP headers (e.g. OpenRouter's HTTP-Referer / X-OpenRouter-Title). Never put secrets here. */
  extraHeaders: Record<string, string>;
  /** Read-only, filled by Rust: whether a key is stored in the OS keyring (or session memory). */
  hasKey: boolean;
  /** Let the assistant call tools with this model (default true). Off = proposals as code blocks only. */
  useTools: boolean;
}

/** What to do when the model asks for a tool: run it, ask the user first, or never offer it. */
export type AiPermissionMode = "allow" | "ask" | "block";

/** Global assistant permissions (stored in ai.json). */
export interface AiPermissions {
  /** Read the sheet: read_sheet/read_cell and the sheet in the system prompt. */
  readSheet: boolean;
  insert: AiPermissionMode;
  modify: AiPermissionMode;
  run: AiPermissionMode;
  evaluate: AiPermissionMode;
  internet: AiPermissionMode;
}

export const DEFAULT_PERMISSIONS: AiPermissions = {
  readSheet: true,
  insert: "ask",
  modify: "ask",
  run: "ask",
  evaluate: "allow",
  internet: "block",
};

export interface AiConfig {
  profiles: AiProfile[];
  activeProfileId: string | null;
  /**
   * Where keys live: "keyring" (OS keychain), "file" (opt-in keys.json, unencrypted, 0600)
   * or "memory" (no keyring available; lost on exit).
   */
  keyStorage: "keyring" | "file" | "memory";
  permissions: AiPermissions;
}

export interface AiToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

/** Tool definition sent to the model (JSON-schema parameters). */
export interface AiToolSpec {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface AiChatMessage {
  /** "tool" = result of the call `toolCallId`. */
  role: "user" | "assistant" | "tool";
  content: string;
  /** Assistant messages: the tool calls it made. */
  toolCalls?: AiToolCall[];
  /** Tool messages: id of the call this answers. */
  toolCallId?: string;
}

export interface AiChatRequest {
  profileId: string;
  /** System prompt (built by the frontend, includes the serialized sheet). */
  system: string;
  messages: AiChatMessage[];
  /** Tools offered to the model (omit or empty = none). */
  tools?: AiToolSpec[];
}

/** Streamed through a Tauri Channel. Exactly one terminal event: "done" or "error". */
export type AiChatEvent =
  | { type: "text"; text: string }
  /** Reasoning/thinking deltas (OpenAI-compat `delta.reasoning`/`reasoning_content`, Anthropic `thinking_delta`). */
  | { type: "reasoning"; text: string }
  /** A complete tool call (arguments already assembled). Arrives before "done". */
  | { type: "toolCall"; id: string; name: string; arguments: Record<string, unknown> }
  | {
      type: "done";
      /** Normalized: "end" | "max_tokens" | "tool_use" | "other". */
      stopReason: "end" | "max_tokens" | "tool_use" | "other";
      usage?: { inputTokens?: number; outputTokens?: number };
    }
  | {
      type: "error";
      message: string;
      /** HTTP status if any (429 = rate limited → UI suggests retrying). */
      status?: number;
      retryAfterSeconds?: number;
    };

export interface AiTestResult {
  ok: boolean;
  latencyMs: number;
  message: string;
}
