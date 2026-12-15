import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../api", () => ({
  sampleFunction: vi.fn(async () => ({ xs: [0, 1], ys: [0, 1] })),
  sampleSurface: vi.fn(async () => ({ xs: [0], ys: [0], zs: [0] })),
  integrateNumeric: vi.fn(async () => ({ value: 1.5, errorEstimate: 1e-9 })),
}));

// Scripted provider: each aiChat call consumes the next turn (a list of events), delivered asynchronously.
let script: AiChatEvent[][] = [];
const requests: AiChatRequest[] = [];
const aiChat = vi.fn(async (req: AiChatRequest, cb: (e: AiChatEvent) => void) => {
  requests.push(JSON.parse(JSON.stringify(req)));
  const turn = script.shift() ?? [{ type: "done", stopReason: "end" }];
  setTimeout(() => turn.forEach((e) => cb(e)), 0);
  return `req-${requests.length}`;
});
const aiCancelChat = vi.fn(async () => {});
vi.mock("./api", () => ({
  aiChat: (...a: [AiChatRequest, (e: AiChatEvent) => void]) => aiChat(...a),
  aiCancelChat: () => aiCancelChat(),
  aiGetConfig: vi.fn(),
  aiSetPermissions: vi.fn(),
}));

import { aiState } from "./config.svelte";
import { chat, clearChat, MAX_TOOL_ROUNDS, NO_TOOLS_NOTICE, resolveApproval, ROUND_LIMIT_NOTICE, sendMessage, setToolHost, stopChat } from "./chat.svelte";
import { createTestHost, type TestHost } from "./testHost";
import { DEFAULT_PERMISSIONS, type AiChatEvent, type AiChatRequest, type AiPermissions } from "./types";

const call = (id: string, name: string, args: Record<string, unknown>): AiChatEvent => ({ type: "toolCall", id, name, arguments: args });
const toolTurn = (...calls: AiChatEvent[]): AiChatEvent[] => [...calls, { type: "done", stopReason: "tool_use" }];
const endTurn = (text: string): AiChatEvent[] => [{ type: "text", text }, { type: "done", stopReason: "end" }];
const idle = () => vi.waitFor(() => expect(chat.streaming).toBe(false));
const approvalPending = (id: string) => vi.waitFor(() => expect(chat.messages.flatMap((m) => m.toolCalls ?? []).find((c) => c.id === id)?.status).toBe("approval"));

let host: TestHost;

function setup(perms: Partial<AiPermissions> = {}, useTools = true) {
  aiState.config = {
    keyStorage: "memory",
    activeProfileId: "p1",
    permissions: { ...DEFAULT_PERMISSIONS, ...perms },
    profiles: [
      { id: "p1", name: "T", protocol: "openai", baseUrl: "http://x/v1", authStyle: "none", model: "m", maxTokens: 10, anthropicVersion: "", extraHeaders: {}, hasKey: false, useTools },
    ],
  };
}

beforeEach(() => {
  clearChat();
  script = [];
  requests.length = 0;
  aiChat.mockClear();
  aiCancelChat.mockClear();
  host = createTestHost([
    ["markdown", "# Título"],
    ["math", "a = 3"],
  ]);
  setToolHost(host);
  setup();
});

const send = (t = "hola") => sendMessage(t, () => "SHEET-TEXT");

describe("agent loop", () => {
  it("offers only the available tools and the sheet in the system prompt", async () => {
    script = [endTurn("ok")];
    await send();
    await idle();
    const names = requests[0].tools!.map((t) => t.name);
    expect(names).toContain("read_sheet");
    expect(names).toContain("evaluate");
    expect(names).not.toContain("web_fetch");
    expect(requests[0].system).toContain("SHEET-TEXT");
    expect(requests[0].system).toContain("## Herramientas");
    expect(requests[0].system).not.toContain("web_fetch");
  });

  it("executes a tool and continues the conversation with its result", async () => {
    script = [[{ type: "text", text: "Calculo." }, ...toolTurn(call("c1", "evaluate", { expression: "a + 1" }))], endTurn("Da 4.")];
    await send();
    await idle();
    expect(aiChat).toHaveBeenCalledTimes(2);
    const msgs = requests[1].messages;
    expect(msgs.map((m) => m.role)).toEqual(["user", "assistant", "tool"]);
    expect(msgs[1].toolCalls).toEqual([{ id: "c1", name: "evaluate", arguments: { expression: "a + 1" } }]);
    expect(msgs[1].content).toBe("Calculo.");
    expect(msgs[2].toolCallId).toBe("c1");
    expect(chat.messages.map((m) => m.role)).toEqual(["user", "assistant", "assistant"]);
    expect(chat.messages[1].toolCalls![0].status).toBe("done");
    expect(chat.messages[2].content).toBe("Da 4.");
    expect(host.steps).toEqual([]); // evaluate leaves the sheet alone
  });

  it("runs several calls of one turn in order", async () => {
    setup({ insert: "allow", run: "allow" });
    script = [toolTurn(call("c1", "insert_cell", { type: "math", source: "7" }), call("c2", "run_cells", { ns: [3] })), endTurn("hecho")];
    await send();
    await idle();
    expect(host.cells[2].source).toBe("7");
    const tools = requests[1].messages.filter((m) => m.role === "tool");
    expect(tools.map((t) => t.toolCallId)).toEqual(["c1", "c2"]);
    expect(tools[1].content).toContain("7");
  });

  it("stops after the maximum number of tool rounds with a notice", async () => {
    script = Array.from({ length: MAX_TOOL_ROUNDS + 3 }, (_, i) => toolTurn(call(`c${i}`, "evaluate", { expression: "1" })));
    await send();
    await idle();
    expect(aiChat).toHaveBeenCalledTimes(MAX_TOOL_ROUNDS + 1);
    const last = chat.messages[chat.messages.length - 1];
    expect(last.content).toContain(ROUND_LIMIT_NOTICE);
    expect(last.toolCalls![0].status).toBe("error");
    expect(last.toolCalls![0].result).toContain("límite de rondas");
    expect(chat.error).toBeNull();
  });
});

describe("permissions", () => {
  it("blocked tools are not sent, and a call to one anyway is refused", async () => {
    setup({ insert: "block", readSheet: false });
    script = [toolTurn(call("c1", "insert_cell", { type: "math", source: "x" })), endTurn("no pude")];
    await send();
    await idle();
    const names = requests[0].tools!.map((t) => t.name);
    expect(names).not.toContain("insert_cell");
    expect(names).not.toContain("read_sheet");
    expect(names).not.toContain("read_cell");
    expect(requests[0].system).not.toContain("SHEET-TEXT");
    expect(requests[0].system).toContain("No tienes permiso para leer la hoja");
    expect(host.cells).toHaveLength(2);
    expect(chat.messages[1].toolCalls![0].status).toBe("error");
    expect(chat.messages[1].toolCalls![0].result).toContain("no está disponible");
  });

  it("with no tool available at all, no tools are sent and the prompt is the proposal mode", async () => {
    setup({ readSheet: false, insert: "block", modify: "block", run: "block", evaluate: "block", internet: "block" });
    script = [endTurn("ok")];
    await send();
    await idle();
    expect(requests[0].tools).toBeUndefined();
    expect(requests[0].system).toContain("```nerdamer");
  });

  it("ask: waits for approval, then runs on Permitir", async () => {
    script = [toolTurn(call("c1", "insert_cell", { type: "math", source: "9" })), endTurn("listo")];
    await send();
    await approvalPending("c1");
    expect(host.cells).toHaveLength(2); // nothing happened yet
    expect(chat.streaming).toBe(true);
    resolveApproval("c1", "allow");
    await idle();
    expect(host.cells).toHaveLength(3);
    expect(host.steps).toEqual(["insertar celda (asistente)"]);
    expect(chat.messages[1].toolCalls![0].status).toBe("done");
    expect(chat.allowAlways).toEqual([]);
  });

  it("ask: Rechazar returns a 'declined' result to the model and changes nothing", async () => {
    script = [toolTurn(call("c1", "delete_cell", { n: 2 })), endTurn("entendido")];
    await send();
    await approvalPending("c1");
    expect(chat.messages[1].toolCalls![0].before).toBe("a = 3"); // approval card can show what would go
    resolveApproval("c1", "deny");
    await idle();
    expect(host.cells).toHaveLength(2);
    expect(chat.messages[1].toolCalls![0].status).toBe("denied");
    const toolMsg = requests[1].messages.find((m) => m.role === "tool")!;
    expect(toolMsg.content).toContain("rechazó");
    expect(host.steps).toEqual([]);
  });

  it("Permitir siempre in this conversation skips later approvals for that tool only", async () => {
    script = [
      toolTurn(call("c1", "insert_cell", { type: "math", source: "1" })),
      toolTurn(call("c2", "insert_cell", { type: "math", source: "2" })),
      toolTurn(call("c3", "edit_cell", { n: 1, source: "x" })),
      endTurn("fin"),
    ];
    await send();
    await approvalPending("c1");
    resolveApproval("c1", "always");
    await approvalPending("c3"); // c2 ran without asking; edit_cell is a different tool and does ask
    expect(chat.allowAlways).toEqual(["insert_cell"]);
    expect(host.cells.map((c) => c.source)).toContain("2");
    resolveApproval("c3", "deny");
    await idle();
    clearChat();
    expect(chat.allowAlways).toEqual([]);
  });

  it("allow mode runs without asking", async () => {
    setup({ insert: "allow" });
    script = [toolTurn(call("c1", "insert_cell", { type: "markdown", source: "nota" })), endTurn("ok")];
    await send();
    await idle();
    expect(host.cells[2].source).toBe("nota");
  });

  it("permissions changed while the model was answering are honored at execution", async () => {
    setup({ insert: "allow" });
    script = [toolTurn(call("c1", "insert_cell", { type: "math", source: "1" })), endTurn("ok")];
    const p = send();
    aiState.config!.permissions.insert = "block";
    await p;
    await idle();
    expect(host.cells).toHaveLength(2);
    expect(chat.messages[1].toolCalls![0].status).toBe("denied");
  });
});

describe("cancel (Detener)", () => {
  it("aborts the loop while an approval is pending and closes the calls", async () => {
    script = [toolTurn(call("c1", "insert_cell", { type: "math", source: "9" })), endTurn("no debería llegar")];
    await send();
    await approvalPending("c1");
    stopChat();
    expect(chat.streaming).toBe(false);
    await new Promise((r) => setTimeout(r, 10));
    expect(aiChat).toHaveBeenCalledTimes(1);
    expect(host.cells).toHaveLength(2);
    expect(chat.messages[1].toolCalls![0].status).toBe("error");
    expect(chat.messages[1].toolCalls![0].result).toContain("Cancelado");
  });

  it("cancels a running tool through the host and does not continue", async () => {
    setup({ internet: "allow" });
    host = createTestHost([["math", "1"]], () => new Promise<string>(() => {})); // never resolves
    setToolHost(host);
    script = [toolTurn(call("c1", "web_fetch", { url: "https://example.com" })), endTurn("no")];
    await send();
    await vi.waitFor(() => expect(host.fetched).toHaveLength(1));
    stopChat();
    await new Promise((r) => setTimeout(r, 10));
    expect(host.cancelled).toBe(1);
    expect(aiChat).toHaveBeenCalledTimes(1);
    expect(chat.streaming).toBe(false);
  });

  it("stopping while the model streams cancels the request", async () => {
    script = [[{ type: "text", text: "..." }]]; // never finishes
    await send();
    stopChat();
    expect(aiCancelChat).toHaveBeenCalled();
    expect(chat.streaming).toBe(false);
  });
});

describe("tools unsupported fallback", () => {
  it("retries once without tools, in proposal mode, with a notice", async () => {
    script = [[{ type: "error", status: 400, message: "El proveedor respondió 400: No endpoints found that support tool use" }], endTurn("Propongo...")];
    await send();
    await idle();
    expect(aiChat).toHaveBeenCalledTimes(2);
    expect(requests[0].tools!.length).toBeGreaterThan(0);
    expect(requests[1].tools).toBeUndefined();
    expect(requests[1].system).toContain("```nerdamer");
    expect(chat.notice).toBe(NO_TOOLS_NOTICE);
    expect(chat.error).toBeNull();
    expect(chat.messages.map((m) => m.role)).toEqual(["user", "assistant"]);
  });

  it("an unrelated error is shown, not retried", async () => {
    script = [[{ type: "error", status: 401, message: "El proveedor respondió 401: bad key" }]];
    await send();
    await idle();
    expect(aiChat).toHaveBeenCalledTimes(1);
    expect(chat.error?.message).toContain("401");
    expect(chat.notice).toBeNull();
  });

  it("profile with useTools off never sends tools", async () => {
    setup({}, false);
    script = [endTurn("ok")];
    await send();
    await idle();
    expect(requests[0].tools).toBeUndefined();
    expect(requests[0].system).toContain("```nerdamer");
  });
});
