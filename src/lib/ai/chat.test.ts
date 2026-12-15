import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_PERMISSIONS, type AiChatEvent, type AiChatRequest } from "./types";

let handler: ((e: AiChatEvent) => void) | null = null;
let lastRequest: AiChatRequest | null = null;
const aiChat = vi.fn(async (req: AiChatRequest, cb: (e: AiChatEvent) => void) => {
  lastRequest = req;
  handler = cb;
  return "req-1";
});
const aiCancelChat = vi.fn(async () => {});
vi.mock("./api", () => ({ aiChat: (...a: [AiChatRequest, (e: AiChatEvent) => void]) => aiChat(...a), aiCancelChat: () => aiCancelChat(), aiGetConfig: vi.fn() }));

import { aiState } from "./config.svelte";
import { chat, clearChat, historyFor, retryLast, sendMessage, stopChat, RATE_LIMIT_MESSAGE } from "./chat.svelte";

beforeEach(() => {
  clearChat();
  chat.error = null;
  aiChat.mockClear();
  aiCancelChat.mockClear();
  aiState.config = {
    keyStorage: "memory",
    activeProfileId: "p1",
    permissions: { ...DEFAULT_PERMISSIONS },
    profiles: [
      { id: "p1", name: "T", protocol: "openai", baseUrl: "http://x/v1", authStyle: "none", model: "m", maxTokens: 10, anthropicVersion: "", extraHeaders: {}, hasKey: false, useTools: true },
    ],
  };
});

describe("chat", () => {
  it("streams text and reasoning separately", async () => {
    await sendMessage("hola", () => "SHEET");
    expect(lastRequest!.system).toContain("SHEET");
    handler!({ type: "reasoning", text: "pienso" });
    handler!({ type: "text", text: "Ho" });
    handler!({ type: "text", text: "la" });
    handler!({ type: "done", stopReason: "end" });
    const a = chat.messages[1];
    expect(a.content).toBe("Hola");
    expect(a.reasoning).toBe("pienso");
    expect(chat.streaming).toBe(false);
  });

  it("shows the 429 message and retries", async () => {
    await sendMessage("hola", () => "S");
    handler!({ type: "error", message: "rate", status: 429 });
    expect(chat.error?.message).toBe(RATE_LIMIT_MESSAGE);
    expect(chat.messages).toHaveLength(1);
    await retryLast();
    expect(aiChat).toHaveBeenCalledTimes(2);
    expect(chat.error).toBeNull();
  });

  it("stop cancels the request", async () => {
    await sendMessage("hola", () => "S");
    stopChat();
    expect(aiCancelChat).toHaveBeenCalled();
    expect(chat.streaming).toBe(false);
  });

  it("caps history at 20 messages starting on a user turn", () => {
    const msgs = Array.from({ length: 31 }, (_, i) => ({ id: i, role: (i % 2 === 0 ? "user" : "assistant") as "user" | "assistant", content: `m${i}`, reasoning: "" }));
    const h = historyFor(msgs);
    expect(h.length).toBeLessThanOrEqual(20);
    expect(h[0].role).toBe("user");
  });
});
