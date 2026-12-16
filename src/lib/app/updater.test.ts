import { beforeEach, describe, expect, it, vi } from "vitest";
import type { UpdateChannelInfo, UpdateCheck, UpdateInstallEvent } from "../api";

const api = vi.hoisted(() => ({ updateChannel: vi.fn(), updateCheck: vi.fn(), updateInstall: vi.fn() }));
const cfg = vi.hoisted(() => ({ updateAppConfig: vi.fn(async () => {}) }));
vi.mock("../api", async (orig) => ({ ...(await orig<object>()), ...api }));
vi.mock("../appConfig.svelte", async (orig) => ({ ...(await orig<object>()), ...cfg }));

import { appConfig } from "../appConfig.svelte";
import { toasts } from "../ui/state.svelte";
import { Updates } from "./updater.svelte";
import { AUTO_CHECK_INTERVAL_MS } from "./updates";

const NOW = 1_800_000_000_000;
const info = (o: Partial<UpdateChannelInfo> = {}): UpdateChannelInfo => ({
  channel: "updater",
  bundle: "appimage",
  disabled: false,
  version: "0.9.0",
  os: "Linux (x86_64)",
  ...o,
});
const available: UpdateCheck = { status: "available", version: "0.9.1", notes: "Notas", date: null };

function setup(i = info()) {
  api.updateChannel.mockResolvedValue(i);
  const restart = vi.fn(async () => {});
  return { u: new Updates(restart, () => NOW), restart };
}

beforeEach(() => {
  vi.clearAllMocks();
  toasts.splice(0);
  appConfig.loaded = true;
  appConfig.checkUpdates = true;
  appConfig.lastUpdateCheck = null;
});

describe("automatic check", () => {
  it("runs when due, remembers the attempt and opens the notice", async () => {
    const { u } = setup();
    api.updateCheck.mockResolvedValue(available);
    await u.autoCheck();
    expect(cfg.updateAppConfig).toHaveBeenCalledWith({ lastUpdateCheck: NOW });
    expect(u.phase).toEqual({ kind: "available", version: "0.9.1", notes: "Notas" });
    expect(u.bannerOpen).toBe(true);
  });

  it("is skipped within 24 h, when turned off, or with JAIDEN_DISABLE_UPDATES", async () => {
    appConfig.lastUpdateCheck = NOW - AUTO_CHECK_INTERVAL_MS / 2;
    await setup().u.autoCheck();
    appConfig.lastUpdateCheck = null;
    appConfig.checkUpdates = false;
    await setup().u.autoCheck();
    appConfig.checkUpdates = true;
    await setup(info({ disabled: true })).u.autoCheck();
    expect(api.updateCheck).not.toHaveBeenCalled();
    expect(cfg.updateAppConfig).not.toHaveBeenCalled();
  });

  it("stays quiet on failure (offline)", async () => {
    const { u } = setup();
    api.updateCheck.mockRejectedValue(new Error("No se pudo conectar"));
    await u.autoCheck();
    expect(u.phase).toEqual({ kind: "idle" });
    expect(u.bannerOpen).toBe(false);
    expect(toasts).toHaveLength(0);
  });

  it("ignores a version that is not newer than the running one", async () => {
    const { u } = setup();
    api.updateCheck.mockResolvedValue({ ...available, version: "0.9.0" });
    await u.autoCheck();
    expect(u.phase.kind).toBe("upToDate");
    expect(u.bannerOpen).toBe(false);
  });
});

describe("manual check", () => {
  it("reports up to date and errors", async () => {
    const { u } = setup();
    api.updateCheck.mockResolvedValue({ status: "upToDate" });
    await u.check();
    expect(toasts.at(-1)?.text).toMatch(/última versión.*0\.9\.0/);
    api.updateCheck.mockRejectedValue(new Error("La firma de la actualización no es válida"));
    await u.check();
    expect(u.phase).toEqual({ kind: "error", message: "La firma de la actualización no es válida" });
    expect(toasts.at(-1)).toMatchObject({ kind: "error" });
  });

  it("explains when updates are disabled", async () => {
    const { u } = setup(info({ disabled: true }));
    api.updateCheck.mockResolvedValue({ status: "disabled" });
    await u.check();
    expect(toasts.at(-1)?.text).toMatch(/JAIDEN_DISABLE_UPDATES/);
  });

  it("re-opens a known update without asking the server again", async () => {
    const { u } = setup();
    api.updateCheck.mockResolvedValue(available);
    await u.check();
    u.later();
    expect(u.bannerOpen).toBe(false);
    await u.check();
    expect(u.bannerOpen).toBe(true);
    expect(api.updateCheck).toHaveBeenCalledTimes(1);
  });
});

describe("install", () => {
  it("shows progress, then offers the restart through the save guard", async () => {
    const { u, restart } = setup();
    api.updateCheck.mockResolvedValue(available);
    await u.check();
    const seen: string[] = [];
    api.updateInstall.mockImplementation(async (on: (e: UpdateInstallEvent) => void) => {
      on({ event: "progress", downloaded: 10, total: 100 });
      seen.push(JSON.stringify(u.phase));
      on({ event: "installing" });
      seen.push(u.phase.kind);
    });
    await u.install();
    expect(seen).toEqual([
      JSON.stringify({ kind: "downloading", version: "0.9.1", downloaded: 10, total: 100 }),
      "installing",
    ]);
    expect(u.phase).toEqual({ kind: "ready", version: "0.9.1" });
    await u.restartNow();
    expect(restart).toHaveBeenCalledOnce();
  });

  it("keeps the offer after a failure so it can be retried", async () => {
    const { u } = setup();
    api.updateCheck.mockResolvedValue(available);
    await u.check();
    api.updateInstall.mockRejectedValueOnce(new Error("La firma de la actualización no es válida; no se instaló nada."));
    await u.install();
    expect(u.phase).toMatchObject({ kind: "error", version: "0.9.1" });
    expect(u.offered).toBe("0.9.1");
    api.updateInstall.mockResolvedValueOnce(undefined);
    await u.install();
    expect(u.phase).toEqual({ kind: "ready", version: "0.9.1" });
  });

  it("does nothing without an update on offer", async () => {
    const { u } = setup();
    await u.install();
    expect(api.updateInstall).not.toHaveBeenCalled();
  });
});
