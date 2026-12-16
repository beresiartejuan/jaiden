// In-app updates: the startup check, «Buscar actualizaciones» and, on the "updater" channel
// (AppImage), download → install → restart. Rust decides the channel and refuses to install on
// the others (src-tauri/src/updates.rs); the pure rules live in ./updates.ts.
import { updateChannel, updateCheck, updateInstall, type UpdateChannelInfo } from "../api";
import { appConfig, updateAppConfig } from "../appConfig.svelte";
import { errMsg, showToast } from "../ui/state.svelte";
import { compareVersions, shouldAutoCheck } from "./updates";

export type UpdatePhase =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "upToDate" }
  | { kind: "available"; version: string; notes: string | null }
  | { kind: "downloading"; version: string; downloaded: number; total: number | null }
  | { kind: "installing"; version: string }
  | { kind: "ready"; version: string }
  | { kind: "error"; message: string; version?: string };

export class Updates {
  /** Channel, install type, version and OS (null until loaded or outside Tauri). */
  info = $state<UpdateChannelInfo | null>(null);
  phase = $state<UpdatePhase>({ kind: "idle" });
  /** The «Jaiden X.Y.Z está disponible» notice is on screen. */
  bannerOpen = $state(false);
  #infoLoad: Promise<UpdateChannelInfo | null> | null = null;

  constructor(
    /** Restart through the unsaved-changes guard (FileActions.restart). */
    private readonly restart: () => Promise<void>,
    private readonly now: () => number = () => Date.now(),
  ) {}

  /** The version on offer, while there is one. */
  get offered(): string | null {
    const p = this.phase;
    return p.kind === "available" || p.kind === "downloading" || p.kind === "installing" || p.kind === "ready"
      ? p.version
      : p.kind === "error"
        ? (p.version ?? null)
        : null;
  }

  get busy(): boolean {
    const k = this.phase.kind;
    return k === "checking" || k === "downloading" || k === "installing";
  }

  loadInfo(): Promise<UpdateChannelInfo | null> {
    this.#infoLoad ??= updateChannel()
      .then((i) => (this.info = i))
      .catch(() => null);
    return this.#infoLoad;
  }

  /** Startup check: at most once every 24 h, only if enabled; failures stay silent. */
  async autoCheck(): Promise<void> {
    const info = await this.loadInfo();
    if (!info || !appConfig.loaded) return;
    const due = shouldAutoCheck({
      enabled: appConfig.checkUpdates,
      disabled: info.disabled,
      last: appConfig.lastUpdateCheck,
      now: this.now(),
    });
    if (!due || this.busy || this.offered) return;
    // Remember the attempt even if it fails (offline): the next try is in 24 h, not every launch.
    updateAppConfig({ lastUpdateCheck: this.now() }).catch(() => {});
    await this.#check(false);
  }

  /** «Buscar actualizaciones»: always runs and always reports the result. */
  async check(): Promise<void> {
    await this.loadInfo();
    if (this.busy) return;
    if (this.offered && this.phase.kind !== "error") {
      this.bannerOpen = true; // already known: show it again
      return;
    }
    await this.#check(true);
  }

  async #check(manual: boolean): Promise<void> {
    const prev = this.phase;
    this.phase = { kind: "checking" };
    try {
      const r = await updateCheck();
      if (r.status === "disabled") {
        this.phase = { kind: "idle" };
        if (manual) showToast("Las actualizaciones están desactivadas en esta instalación (JAIDEN_DISABLE_UPDATES).", "info", 6000);
        return;
      }
      const current = this.info?.version;
      if (r.status === "upToDate" || (current && compareVersions(r.version, current) <= 0)) {
        this.phase = { kind: "upToDate" };
        if (manual) showToast(`Tienes la última versión de Jaiden${current ? ` (${current})` : ""}.`, "success", 4000);
        return;
      }
      this.phase = { kind: "available", version: r.version, notes: r.notes };
      this.bannerOpen = true;
    } catch (e) {
      if (manual) {
        this.phase = { kind: "error", message: errMsg(e) };
        showToast(errMsg(e), "error", 7000);
      } else {
        this.phase = prev.kind === "checking" ? { kind: "idle" } : prev; // quiet
      }
    }
  }

  /** «Actualizar» (only offered on the "updater" channel; Rust refuses elsewhere). */
  async install(): Promise<void> {
    const p = this.phase;
    if (p.kind !== "available" && !(p.kind === "error" && p.version)) return;
    const version = p.kind === "available" ? p.version : p.version!;
    this.phase = { kind: "downloading", version, downloaded: 0, total: null };
    try {
      await updateInstall((ev) => {
        if (ev.event === "progress") this.phase = { kind: "downloading", version, downloaded: ev.downloaded, total: ev.total };
        else this.phase = { kind: "installing", version };
      });
      this.phase = { kind: "ready", version };
      this.bannerOpen = true;
    } catch (e) {
      this.phase = { kind: "error", message: errMsg(e), version };
      this.bannerOpen = true;
    }
  }

  /** «Reiniciar ahora»: offers to save first (Guardar / No guardar / Cancelar). */
  restartNow(): Promise<void> {
    return this.restart();
  }

  /** «Más tarde» / close: hides the notice; «Buscar actualizaciones» shows it again. */
  later(): void {
    this.bannerOpen = false;
  }
}
