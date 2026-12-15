import type { AiAuthStyle, AiProfile, AiProtocol } from "./types";

export interface AiPreset {
  id: string;
  label: string;
  protocol: AiProtocol;
  baseUrl: string;
  authStyle: AiAuthStyle;
  model: string;
  extraHeaders: Record<string, string>;
}

const OPENROUTER_HEADERS = {
  "HTTP-Referer": "https://beresiartejuan.github.io/jaiden/",
  "X-OpenRouter-Title": "Jaiden",
};

function p(
  id: string,
  label: string,
  protocol: AiProtocol,
  baseUrl: string,
  authStyle: AiAuthStyle = "bearer",
  extra: { model?: string; headers?: Record<string, string> } = {},
): AiPreset {
  return { id, label, protocol, baseUrl, authStyle, model: extra.model ?? "", extraHeaders: { ...(extra.headers ?? {}) } };
}

export const AI_PRESETS: AiPreset[] = [
  p("openrouter-openai", "OpenRouter (OpenAI)", "openai", "https://openrouter.ai/api/v1", "bearer", { headers: OPENROUTER_HEADERS }),
  p("openrouter-anthropic", "OpenRouter (Anthropic)", "anthropic", "https://openrouter.ai/api", "bearer", { headers: OPENROUTER_HEADERS }),
  p("openai", "OpenAI", "openai", "https://api.openai.com/v1"),
  p("anthropic", "Anthropic", "anthropic", "https://api.anthropic.com", "x-api-key", { model: "claude-opus-5-5" }),
  p("ollama-openai", "Ollama local (OpenAI)", "openai", "http://localhost:11434/v1", "none"),
  p("ollama-anthropic", "Ollama local (Anthropic)", "anthropic", "http://localhost:11434", "none"),
  p("lmstudio", "LM Studio", "openai", "http://localhost:1234/v1", "none"),
  p("deepseek-openai", "DeepSeek (OpenAI)", "openai", "https://api.deepseek.com"),
  p("deepseek-anthropic", "DeepSeek (Anthropic)", "anthropic", "https://api.deepseek.com/anthropic", "x-api-key"),
  p("groq", "Groq", "openai", "https://api.groq.com/openai/v1"),
  p("mistral", "Mistral", "openai", "https://api.mistral.ai/v1"),
  p("gemini", "Google Gemini", "openai", "https://generativelanguage.googleapis.com/v1beta/openai"),
  p("moonshot", "Moonshot / Kimi", "openai", "https://api.moonshot.ai/v1"),
  p("zai", "Z.ai GLM", "openai", "https://api.z.ai/api/paas/v4"),
  p("custom", "Personalizado", "openai", ""),
];

export const DEFAULT_MAX_TOKENS = 4096;
export const DEFAULT_ANTHROPIC_VERSION = "2023-06-01";

/** New unsaved profile (empty id) from a preset. */
export function profileFromPreset(preset: AiPreset): AiProfile {
  return {
    id: "",
    name: preset.id === "custom" ? "Mi proveedor" : preset.label,
    protocol: preset.protocol,
    baseUrl: preset.baseUrl,
    authStyle: preset.authStyle,
    model: preset.model,
    maxTokens: DEFAULT_MAX_TOKENS,
    anthropicVersion: DEFAULT_ANTHROPIC_VERSION,
    extraHeaders: { ...preset.extraHeaders },
    hasKey: false,
    useTools: true,
  };
}

/** Host of a base URL ("" if it cannot be parsed). */
export function hostOf(baseUrl: string): string {
  try {
    return new URL(baseUrl).hostname;
  } catch {
    return "";
  }
}

export function isLocalHost(host: string): boolean {
  return host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]" || host.endsWith(".localhost");
}

/** Privacy note shown in the chat panel header. */
export function privacyNote(baseUrl: string): string {
  const host = hostOf(baseUrl);
  if (!host) return "El contenido de la hoja se envía al proveedor configurado";
  if (isLocalHost(host)) return "El contenido de la hoja se procesa en tu equipo";
  return `El contenido de la hoja se envía a ${host}`;
}
