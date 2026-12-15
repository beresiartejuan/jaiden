// Typed wrappers for the Rust AI commands (src-tauri/src/ai/). Keys are write-only:
// the frontend can set or clear a key but never read it back.
import { Channel, invoke } from "@tauri-apps/api/core";
import type { AiChatEvent, AiChatRequest, AiConfig, AiPermissions, AiProfile, AiTestResult } from "./types";

export function aiGetConfig(): Promise<AiConfig> {
  return invoke<AiConfig>("ai_get_config");
}

/** Creates (empty id) or updates a profile. `hasKey` is ignored on input. Returns the stored profile. */
export function aiSaveProfile(profile: AiProfile): Promise<AiProfile> {
  return invoke<AiProfile>("ai_save_profile", { profile });
}

/** Also deletes its stored key. */
export function aiDeleteProfile(id: string): Promise<void> {
  return invoke<void>("ai_delete_profile", { id });
}

export function aiSetActiveProfile(id: string | null): Promise<void> {
  return invoke<void>("ai_set_active_profile", { id });
}

export function aiSetPermissions(permissions: AiPermissions): Promise<void> {
  return invoke<void>("ai_set_permissions", { permissions });
}

/** `web_fetch` tool: readable text of a public URL (Rust validates scheme, host and IPs). */
export function aiWebFetch(url: string): Promise<string> {
  return invoke<string>("ai_web_fetch", { url });
}

/** Stores the key in the OS keyring (or session memory). `null` deletes it. */
export function aiSetKey(profileId: string, key: string | null): Promise<void> {
  return invoke<void>("ai_set_key", { profileId, key });
}

/** Opt-in: keep keys in `<config>/keys.json` (NOT encrypted, only 0600 permissions). Moves existing keys. */
export function aiSetKeyFileStorage(enabled: boolean): Promise<void> {
  return invoke<void>("ai_set_key_file_storage", { enabled });
}

/** GET {base}/models (openai) or {base}/v1/models (anthropic). Sorted ids. */
export function aiListModels(profileId: string): Promise<string[]> {
  return invoke<string[]>("ai_list_models", { profileId });
}

/** Tiny non-streaming request (max_tokens 16) to check URL, key and model. */
export function aiTestConnection(profileId: string): Promise<AiTestResult> {
  return invoke<AiTestResult>("ai_test_connection", { profileId });
}

/**
 * Starts a streaming chat. Events arrive through `onEvent`; the promise resolves with a
 * request id usable with aiCancelChat as soon as the request is started.
 */
export async function aiChat(
  request: AiChatRequest,
  onEvent: (event: AiChatEvent) => void,
): Promise<string> {
  const channel = new Channel<AiChatEvent>();
  channel.onmessage = onEvent;
  return invoke<string>("ai_chat", { request, onEvent: channel });
}

export function aiCancelChat(requestId: string): Promise<void> {
  return invoke<void>("ai_cancel_chat", { requestId });
}
