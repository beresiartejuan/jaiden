// Contract between the AI assistant UI and the Rust `ai` module (src-tauri/src/ai/).
// See docs/ARCHITECTURE.md › "Asistente de IA". The assistant never executes cells:
// it only reads the sheet and proposes text/cells that the user may insert.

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
}

export interface AiConfig {
  profiles: AiProfile[];
  activeProfileId: string | null;
  /**
   * Where keys live: "keyring" (OS keychain), "file" (opt-in keys.json, unencrypted, 0600)
   * or "memory" (no keyring available; lost on exit).
   */
  keyStorage: "keyring" | "file" | "memory";
}

export interface AiChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface AiChatRequest {
  profileId: string;
  /** System prompt (built by the frontend, includes the serialized sheet). */
  system: string;
  messages: AiChatMessage[];
}

/** Streamed through a Tauri Channel. Exactly one terminal event: "done" or "error". */
export type AiChatEvent =
  | { type: "text"; text: string }
  /** Reasoning/thinking deltas (OpenAI-compat `delta.reasoning`/`reasoning_content`, Anthropic `thinking_delta`). */
  | { type: "reasoning"; text: string }
  | {
      type: "done";
      /** Normalized: "end" | "max_tokens" | "other". */
      stopReason: "end" | "max_tokens" | "other";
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
