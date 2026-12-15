// App-wide AI configuration (profiles live in Rust; keys are write-only).
import { aiGetConfig, aiSetPermissions } from "./api";
import { DEFAULT_PERMISSIONS, type AiConfig, type AiPermissions, type AiProfile } from "./types";

/** Current global permissions (defaults until the config is loaded or if Rust sent none). */
export function currentPermissions(config: AiConfig | null = aiState.config): AiPermissions {
  return { ...DEFAULT_PERMISSIONS, ...(config?.permissions ?? {}) };
}

/** Saves the permissions and updates the in-memory config. */
export async function savePermissions(p: AiPermissions): Promise<void> {
  await aiSetPermissions(p);
  if (aiState.config) aiState.config.permissions = { ...p };
}

export const aiState = $state({
  config: null as AiConfig | null,
  loaded: false,
  failed: false,
});

export async function refreshAiConfig(): Promise<AiConfig | null> {
  try {
    aiState.config = await aiGetConfig();
    aiState.failed = false;
  } catch {
    aiState.failed = true;
  } finally {
    aiState.loaded = true;
  }
  return aiState.config;
}

export function activeProfile(config: AiConfig | null = aiState.config): AiProfile | null {
  if (!config || !config.activeProfileId) return null;
  return config.profiles.find((p) => p.id === config.activeProfileId) ?? null;
}

/** Why the assistant cannot be used yet ("" = ready). */
export function notReadyReason(p: AiProfile | null): "" | "no-profile" | "no-key" | "no-model" {
  if (!p) return "no-profile";
  if (p.authStyle !== "none" && !p.hasKey) return "no-key";
  if (!p.model.trim()) return "no-model";
  return "";
}
