// Chat state and agent loop for the assistant. History lives for the app session only (never saved
// in the sheet). One user message can trigger up to MAX_TOOL_ROUNDS rounds of tool calls: the model
// streams a turn, the frontend executes the tools it asked for (under the permissions), sends the
// results back and the model continues, until it answers without tools or the limit is reached.
import { specToJson } from "../sheet/plotSpec";
import { aiCancelChat, aiChat } from "./api";
import { buildSystemPrompt } from "./prompt";
import { activeProfile, aiState, currentPermissions } from "./config.svelte";
import { availableTools, executeTool, isToolName, modeFor, toolSpecs, type CellRef, type ToolHost, type ToolName } from "./tools";
import type { AiChatEvent, AiChatMessage, AiToolCall } from "./types";

export const MAX_HISTORY = 20;
export const MAX_TOOL_ROUNDS = 8;
export const RATE_LIMIT_MESSAGE = "El modelo está saturado o limitado (429). Reintenta en unos segundos o elige otro modelo.";
export const ROUND_LIMIT_NOTICE = `*(Se alcanzó el límite de ${MAX_TOOL_ROUNDS} rondas de herramientas en este mensaje. Pídeme que continúe si hace falta.)*`;
export const NO_TOOLS_NOTICE =
  "Este modelo o proveedor no admite herramientas, así que respondí solo con propuestas de celdas. Desactiva «Usar herramientas» en el perfil del asistente para este modelo.";

export type ToolStatus = "approval" | "running" | "done" | "error" | "denied";
export type Decision = "allow" | "always" | "deny";

export interface ToolCallState {
  id: string;
  name: string;
  args: Record<string, unknown>;
  status: ToolStatus;
  /** Text returned to the model. */
  result: string;
  /** Short Spanish line once finished ("Insertó la celda 4"). */
  summary: string;
  refs: CellRef[];
  /** Current source of the cell about to be edited/deleted (approval card shows before/after). */
  before?: string;
}

export interface ChatMessage {
  id: number;
  role: "user" | "assistant";
  content: string;
  reasoning: string;
  toolCalls?: ToolCallState[];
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
  /** Info banner (e.g. tools unsupported, falling back to proposals). */
  notice: null as string | null,
  draft: "",
  /** Tools the user allowed "always in this conversation". */
  allowAlways: [] as string[],
});

let nextId = 1;
let run = 0; // token of the in-flight agent run; stale events are ignored
let cancelledRun = 0; // run token that the user stopped
let lastSheetText: (() => string) | null = null;
let toolHost: ToolHost | null = null;
const approvals = new Map<string, (d: Decision) => void>();
let abortTurn: (() => void) | null = null;

/** App.svelte registers the sheet the tools act on (app/aiHost). */
export function setToolHost(host: ToolHost | null) {
  toolHost = host;
}

/** Last `MAX_HISTORY` messages with content, starting on a user turn, with tool calls and their results expanded. */
export function historyFor(messages: ChatMessage[]): AiChatMessage[] {
  const kept = messages.filter((m) => m.content.trim() !== "" || (m.toolCalls?.length ?? 0) > 0).slice(-MAX_HISTORY);
  while (kept.length && kept[0].role !== "user") kept.shift();
  const out: AiChatMessage[] = [];
  for (const m of kept) {
    if (m.role === "assistant" && m.toolCalls?.length) {
      const calls: AiToolCall[] = m.toolCalls.map((c) => ({ id: c.id, name: c.name, arguments: c.args }));
      out.push({ role: "assistant", content: m.content, toolCalls: calls });
      for (const c of m.toolCalls) out.push({ role: "tool", toolCallId: c.id, content: c.result || "(sin resultado)" });
    } else {
      out.push({ role: m.role, content: m.content });
    }
  }
  return out;
}

/** True if a provider error looks like "this model does not support tools". */
export function looksLikeToolsUnsupported(ev: { message: string; status?: number }): boolean {
  if (ev.status !== undefined && ![400, 404, 422, 501].includes(ev.status)) return false;
  return /\btools?\b|function[ _]call|tool[ _]use|tool_choice/i.test(ev.message) && /support|enabled|available|invalid|not allowed|no endpoints|unknown|unrecognized|cannot|can't/i.test(ev.message);
}

type TurnOutcome = { kind: "calls"; calls: AiToolCall[] } | { kind: "stop" } | { kind: "retry-no-tools" };

// ------------------------------------------------------------------ aprobaciones

/** The user answered an approval card. */
export function resolveApproval(callId: string, decision: Decision) {
  const r = approvals.get(callId);
  if (r) {
    approvals.delete(callId);
    r(decision);
  }
}

function rejectAllApprovals() {
  for (const [id, r] of [...approvals]) {
    approvals.delete(id);
    r("deny");
  }
}

// ------------------------------------------------------------------ bucle del agente

function findMessage(id: number) {
  return chat.messages.find((m) => m.id === id);
}

/** An assistant bubble that received nothing (no text, reasoning or tool calls). */
const isEmptyReply = (m: ChatMessage) => m.content === "" && m.reasoning === "" && !m.toolCalls?.length;

/** Removes the reply bubble if the turn ended without filling it. */
function dropEmptyReply(replyId: number) {
  const i = chat.messages.findIndex((m) => m.id === replyId);
  if (i >= 0 && isEmptyReply(chat.messages[i])) chat.messages.splice(i, 1);
}

async function runTool(msgId: number, call: AiToolCall, names: ToolName[], my: number) {
  const msg = findMessage(msgId);
  const st = msg?.toolCalls?.find((c) => c.id === call.id);
  if (!st) return;
  const finish = (status: ToolStatus, result: string, summary: string) => {
    st.status = status;
    st.result = result;
    st.summary = summary;
  };
  if (!isToolName(call.name) || !names.includes(call.name)) {
    finish("error", `Error: la herramienta «${call.name}» no está disponible.`, "Herramienta no disponible");
    return;
  }
  const host = toolHost;
  if (!host) {
    finish("error", "Error: la hoja no está disponible.", "Hoja no disponible");
    return;
  }
  const name = call.name;
  // Permissions are re-read now: the user may have changed them while the model was streaming.
  const mode = modeFor(name, currentPermissions());
  if (mode === "block") {
    finish("denied", "El usuario bloqueó esta herramienta; no vuelvas a usarla.", "Acción bloqueada");
    return;
  }
  if (mode === "ask" && !chat.allowAlways.includes(name)) {
    if ((name === "edit_cell" || name === "delete_cell") && typeof call.arguments.n === "number") {
      const c = host.view().cells[call.arguments.n - 1];
      // A plot cell is compared as its form (what edit_cell's «plot» replaces).
      st.before = c?.plot && name === "edit_cell" ? JSON.stringify(specToJson(c.plot), null, 2) : c?.source;
    }
    st.status = "approval";
    const decision = await new Promise<Decision>((resolve) => approvals.set(call.id, resolve));
    if (my !== run) return;
    if (decision === "deny") {
      finish("denied", "El usuario rechazó esta acción. No la repitas; pregúntale qué prefiere.", "Rechazada por el usuario");
      return;
    }
    if (decision === "always" && !chat.allowAlways.includes(name)) chat.allowAlways.push(name);
  }
  st.status = "running";
  const r = await executeTool(name, call.arguments, host);
  if (my !== run) return;
  st.refs = r.refs;
  finish(r.ok ? "done" : "error", r.text, r.summary);
}

async function agent(sheetText: () => string, onStarted: () => void) {
  const profile = activeProfile(aiState.config);
  if (!profile) {
    chat.error = { message: "No hay un perfil de IA activo. Configura el asistente primero." };
    onStarted();
    return;
  }
  lastSheetText = sheetText;
  chat.error = null;
  chat.notice = null;
  chat.streaming = true;
  chat.requestId = null;
  const my = ++run;
  let toolsOn = profile.useTools !== false && availableTools(currentPermissions()).length > 0;
  let rounds = 0;
  let started = false;
  const markStarted = () => {
    if (!started) {
      started = true;
      onStarted();
    }
  };

  const endRun = () => {
    if (my !== run) return;
    chat.streaming = false;
    chat.requestId = null;
  };

  try {
    for (;;) {
      if (my !== run) return;
      const perms = currentPermissions();
      const names = toolsOn ? availableTools(perms) : [];
      const system = buildSystemPrompt(perms.readSheet ? sheetText() : null, { tools: names });
      chat.messages.push({ id: nextId++, role: "assistant", content: "", reasoning: "" });
      const replyId = chat.messages[chat.messages.length - 1].id;
      const history = historyFor(chat.messages.slice(0, -1));
      const outcome = await streamTurn(my, profile.id, system, history, toolSpecs(names), replyId, toolsOn, markStarted);
      if (my !== run) return;
      if (outcome.kind === "retry-no-tools") {
        const i = chat.messages.findIndex((m) => m.id === replyId);
        if (i >= 0) chat.messages.splice(i, 1);
        toolsOn = false;
        chat.notice = NO_TOOLS_NOTICE;
        continue;
      }
      if (outcome.kind === "stop") return;

      // The model asked for tools.
      const msg = findMessage(replyId)!;
      msg.toolCalls = outcome.calls.map((c) => ({ id: c.id, name: c.name, args: c.arguments, status: "running" as ToolStatus, result: "", summary: "", refs: [] }));
      if (rounds >= MAX_TOOL_ROUNDS) {
        for (const c of msg.toolCalls) {
          c.status = "error";
          c.result = "No ejecutada: se alcanzó el límite de rondas de herramientas de este mensaje.";
          c.summary = "No ejecutada (límite de rondas)";
        }
        msg.content += (msg.content ? "\n\n" : "") + ROUND_LIMIT_NOTICE;
        endRun();
        return;
      }
      rounds++;
      for (const c of outcome.calls) {
        await runTool(replyId, c, names, my);
        if (my !== run) return;
      }
    }
  } finally {
    markStarted();
    if (my === run) endRun();
  }
}

/** One streamed model turn. Handles text/reasoning/tool calls; terminal events are applied synchronously. */
function streamTurn(
  my: number,
  profileId: string,
  system: string,
  messages: AiChatMessage[],
  tools: ReturnType<typeof toolSpecs>,
  replyId: number,
  toolsOn: boolean,
  onStarted: () => void,
): Promise<TurnOutcome> {
  return new Promise<TurnOutcome>((resolve) => {
    const calls: AiToolCall[] = [];
    let settled = false;
    const settle = (o: TurnOutcome) => {
      if (settled) return;
      settled = true;
      abortTurn = null;
      resolve(o);
    };
    abortTurn = () => settle({ kind: "stop" });

    const onEvent = (ev: AiChatEvent) => {
      if (my !== run || settled) return;
      const m = findMessage(replyId);
      if (!m) return;
      if (ev.type === "text") m.content += ev.text;
      else if (ev.type === "reasoning") m.reasoning += ev.text;
      else if (ev.type === "toolCall") calls.push({ id: ev.id, name: ev.name, arguments: ev.arguments });
      else if (ev.type === "done") {
        if (ev.stopReason === "max_tokens") m.content += "\n\n*(Respuesta cortada por el límite de tokens.)*";
        if (calls.length > 0) {
          settle({ kind: "calls", calls });
        } else {
          chat.streaming = false;
          chat.requestId = null;
          dropEmptyReply(replyId);
          settle({ kind: "stop" });
        }
      } else if (ev.type === "error") {
        if (toolsOn && m.content === "" && calls.length === 0 && looksLikeToolsUnsupported(ev)) {
          settle({ kind: "retry-no-tools" });
          return;
        }
        chat.error = { message: ev.status === 429 ? RATE_LIMIT_MESSAGE : ev.message, status: ev.status };
        chat.streaming = false;
        chat.requestId = null;
        dropEmptyReply(replyId);
        settle({ kind: "stop" });
      }
    };

    aiChat({ profileId, system, messages, tools: tools.length ? tools : undefined }, onEvent).then(
      (id) => {
        onStarted();
        if (my !== run) {
          if (cancelledRun === my) aiCancelChat(id).catch(() => {}); // stopped before the id arrived
          return;
        }
        chat.requestId = id;
      },
      (e) => {
        onStarted();
        if (my !== run) return;
        chat.error = { message: e instanceof Error ? e.message : String(e) };
        chat.streaming = false;
        dropEmptyReply(replyId);
        settle({ kind: "stop" });
      },
    );
  });
}

/** Sends a user message; `sheetText` is evaluated for every model turn (the sheet may change while the agent works). */
export async function sendMessage(text: string, sheetText: () => string) {
  const t = text.trim();
  if (!t || chat.streaming) return;
  chat.messages.push({ id: nextId++, role: "user", content: t, reasoning: "" });
  chat.draft = "";
  await new Promise<void>((started) => void agent(sheetText, started));
}

/** Re-asks the last user message after an error. */
export async function retryLast() {
  if (chat.streaming || !lastSheetText) return;
  // Remove a partial assistant answer that came after the last user message.
  while (chat.messages.length && chat.messages[chat.messages.length - 1].role === "assistant") chat.messages.pop();
  if (!chat.messages.length) return;
  const sheetText = lastSheetText;
  await new Promise<void>((started) => void agent(sheetText, started));
}

export function stopChat() {
  if (!chat.streaming) return;
  const id = chat.requestId;
  cancelledRun = run;
  run++; // ignore any further events of this run
  chat.streaming = false;
  chat.requestId = null;
  rejectAllApprovals();
  if (chat.messages.some((m) => m.toolCalls?.some((c) => c.status === "running"))) toolHost?.cancelRun?.();
  abortTurn?.();
  // Calls that never finished still need a result so the history stays valid.
  for (const m of chat.messages) {
    for (const c of m.toolCalls ?? []) {
      if (c.status === "approval" || c.status === "running") {
        c.status = "error";
        c.result = "Cancelado por el usuario.";
        c.summary = "Cancelada";
      }
    }
  }
  const last = chat.messages[chat.messages.length - 1];
  if (last && last.role === "assistant" && isEmptyReply(last)) chat.messages.pop();
  if (id) aiCancelChat(id).catch(() => {});
}

export function clearChat() {
  if (chat.streaming) stopChat();
  chat.messages.splice(0);
  chat.error = null;
  chat.notice = null;
  chat.allowAlways = [];
}
