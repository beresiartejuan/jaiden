// Chat state for the assistant. History lives for the app session only (never saved in the sheet).
import { aiCancelChat, aiChat } from "./api";
import { buildSystemPrompt } from "./prompt";
import { activeProfile, aiState } from "./config.svelte";
import type { AiChatEvent, AiChatMessage } from "./types";

export const MAX_HISTORY = 20;
export const RATE_LIMIT_MESSAGE = "El modelo está saturado o limitado (429). Reintentá en unos segundos o elegí otro modelo.";

export interface ChatMessage {
  id: number;
  role: "user" | "assistant";
  content: string;
  reasoning: string;
}

export interface ChatError {
  message: string;
  status?: number;
}

export const chat = $state({
  messages: [] as ChatMessage[],
  streaming: false,
  requestId: null as string | null,
  error: null as ChatError | null,
  draft: "",
});

let nextId = 1;
let run = 0; // token of the in-flight request; stale events are ignored
let cancelledRun = 0; // run token that the user stopped
let lastSheetText: (() => string) | null = null;

/** Last `MAX_HISTORY` messages with content, starting on a user turn. */
export function historyFor(messages: ChatMessage[]): AiChatMessage[] {
  const h = messages
    .filter((m) => m.content.trim() !== "")
    .slice(-MAX_HISTORY)
    .map((m) => ({ role: m.role, content: m.content }));
  while (h.length && h[0].role !== "user") h.shift();
  return h;
}

async function start(sheetText: () => string) {
  const profile = activeProfile(aiState.config);
  if (!profile) {
    chat.error = { message: "No hay un perfil de IA activo. Configura el asistente primero." };
    return;
  }
  lastSheetText = sheetText;
  chat.error = null;
  const history = historyFor(chat.messages);
  chat.messages.push({ id: nextId++, role: "assistant", content: "", reasoning: "" });
  const reply = chat.messages[chat.messages.length - 1];
  chat.streaming = true;
  chat.requestId = null;
  const my = ++run;

  const finish = () => {
    if (my !== run) return;
    chat.streaming = false;
    chat.requestId = null;
    // Drop an empty assistant bubble (error or cancel before any text).
    const i = chat.messages.findIndex((m) => m.id === reply.id);
    if (i >= 0 && chat.messages[i].content === "" && chat.messages[i].reasoning === "") chat.messages.splice(i, 1);
  };

  const onEvent = (ev: AiChatEvent) => {
    if (my !== run) return;
    const m = chat.messages.find((x) => x.id === reply.id);
    if (!m) return;
    if (ev.type === "text") m.content += ev.text;
    else if (ev.type === "reasoning") m.reasoning += ev.text;
    else if (ev.type === "done") {
      if (ev.stopReason === "max_tokens") m.content += "\n\n*(Respuesta cortada por el límite de tokens.)*";
      finish();
    } else if (ev.type === "error") {
      chat.error = { message: ev.status === 429 ? RATE_LIMIT_MESSAGE : ev.message, status: ev.status };
      finish();
    }
  };

  try {
    const id = await aiChat({ profileId: profile.id, system: buildSystemPrompt(sheetText()), messages: history }, onEvent);
    if (my !== run) {
      if (cancelledRun === my) aiCancelChat(id).catch(() => {}); // stopped before the id arrived
      return;
    }
    chat.requestId = id;
  } catch (e) {
    if (my !== run) return;
    chat.error = { message: e instanceof Error ? e.message : String(e) };
    finish();
  }
}

/** Sends a user message; `sheetText` is evaluated now (the sheet may change while streaming). */
export async function sendMessage(text: string, sheetText: () => string) {
  const t = text.trim();
  if (!t || chat.streaming) return;
  chat.messages.push({ id: nextId++, role: "user", content: t, reasoning: "" });
  chat.draft = "";
  await start(sheetText);
}

/** Re-asks the last user message after an error. */
export async function retryLast() {
  if (chat.streaming || !lastSheetText) return;
  // Remove a partial assistant answer that came after the last user message.
  while (chat.messages.length && chat.messages[chat.messages.length - 1].role === "assistant") chat.messages.pop();
  if (!chat.messages.length) return;
  await start(lastSheetText);
}

export function stopChat() {
  if (!chat.streaming) return;
  const id = chat.requestId;
  cancelledRun = run;
  run++; // ignore any further events of this request
  chat.streaming = false;
  chat.requestId = null;
  const last = chat.messages[chat.messages.length - 1];
  if (last && last.role === "assistant" && last.content === "" && last.reasoning === "") chat.messages.pop();
  if (id) aiCancelChat(id).catch(() => {});
}

export function clearChat() {
  if (chat.streaming) stopChat();
  chat.messages.splice(0);
  chat.error = null;
}
