// Typed wrappers for the Tauri commands defined in src-tauri (see docs/ARCHITECTURE.md).
import { Channel, invoke } from "@tauri-apps/api/core";
import type { AppConfig } from "./types";

export interface SampleResult {
  xs: number[];
  ys: (number | null)[];
}

export interface IntegrateResult {
  value: number;
  errorEstimate: number;
}

export function sampleFunction(args: {
  expr: string;
  var: string;
  xMin: number;
  xMax: number;
  samples: number;
  vars: Record<string, number>;
}): Promise<SampleResult> {
  return invoke<SampleResult>("sample_function", args);
}

export interface SurfaceResult {
  xs: number[];
  ys: number[];
  /** Row-major, length xs.length * ys.length; null = non-finite. */
  zs: (number | null)[];
}

export function sampleSurface(args: {
  expr: string;
  xVar: string;
  yVar: string;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  nx: number;
  ny: number;
  vars: Record<string, number>;
}): Promise<SurfaceResult> {
  return invoke<SurfaceResult>("sample_surface", { args });
}

/** JSON can't carry Infinity, so infinite bounds travel as strings. */
export type Bound = number | "inf" | "-inf";

export function integrateNumeric(args: {
  expr: string;
  var: string;
  a: Bound;
  b: Bound;
  vars: Record<string, number>;
}): Promise<IntegrateResult> {
  return invoke<IntegrateResult>("integrate_numeric", args);
}

export function readSheet(path: string): Promise<string> {
  return invoke<string>("read_sheet", { path });
}

/** `compress`: gzip the contents (send compact JSON in that case). Never for Markdown. */
export function writeSheet(path: string, contents: string, compress = false): Promise<void> {
  return invoke<void>("write_sheet", { path, contents, compress });
}

export interface SheetPreview {
  title: string | null;
  snippet: string[];
  cellCount: number;
  modifiedMs: number | null;
  exists: boolean;
  /** The file exists but could not be previewed (corrupt, too large…). */
  error: string | null;
}

/** Title, first lines and metadata of a sheet (reads at most 5 MB; never throws for bad files). */
export function sheetPreview(path: string): Promise<SheetPreview> {
  return invoke<SheetPreview>("sheet_preview", { path });
}

export function getAppConfig(): Promise<AppConfig> {
  return invoke<AppConfig>("get_app_config");
}

/** Merges `patch` into config.json and returns the new config. Rejects invalid values. */
export function setAppConfig(patch: Partial<AppConfig>): Promise<AppConfig> {
  return invoke<AppConfig>("set_app_config", { patch });
}

/** Recovery notices (corrupt config.json / ai.json / keys.json). Drained: each is returned once. */
export function takeConfigWarnings(): Promise<string[]> {
  return invoke<string[]>("take_config_warnings");
}

/** Writes raw bytes (e.g. a PNG) atomically; creates missing parent folders. Sent as a raw IPC body. */
export function writeBinary(path: string, bytes: Uint8Array): Promise<void> {
  return invoke<void>("write_binary", bytes, { headers: { "x-path": encodeURIComponent(path) } });
}

export interface ExportPdfResult {
  /** true: the PDF was written to `path`; false: the system print dialog was opened instead. */
  direct: boolean;
}

/** `background`: `#rrggbb` painted behind every page (dark sheets only); omit it to keep the PDF as printed. */
export function exportPdf(path: string, background?: string): Promise<ExportPdfResult> {
  return invoke<ExportPdfResult>("export_pdf", { path, background });
}

export interface MemoryConfig {
  /** Saved limit (applies after restart). */
  limitMb: number | null;
  supported: boolean;
  applied: boolean;
  /** Limit this process is actually running under. */
  appliedLimitMb: number | null;
  reason?: string | null;
  totalRamMb: number;
}

export interface MemoryUsage {
  currentMb: number;
  limitMb: number | null;
}

export function getMemoryConfig(): Promise<MemoryConfig> {
  return invoke<MemoryConfig>("get_memory_config");
}

export function setMemoryConfig(limitMb: number | null): Promise<void> {
  return invoke<void>("set_memory_config", { limitMb });
}

export function restartApp(): Promise<void> {
  return invoke<void>("restart_app");
}

/** For each path: does it exist as a file? */
export function pathsExist(paths: string[]): Promise<boolean[]> {
  return invoke<boolean[]>("paths_exist", { paths });
}

/** Sheet path passed as the first command-line argument at launch (file association), if any. */
export function getLaunchPath(): Promise<string | null> {
  return invoke<string | null>("get_launch_path");
}

// ---------- Autosave / crash recovery ----------

export interface RecoveryEntry {
  sessionId: string;
  path: string | null;
  title: string;
  /** Unix seconds. */
  savedAt: number;
  /** The sheet as .jaiden JSON. */
  sheet: string;
}

/** Writes (atomically, compressed) the recovery snapshot of this session. */
export function recoveryWrite(sessionId: string, path: string | null, title: string, sheet: string): Promise<void> {
  return invoke<void>("recovery_write", { sessionId, path, title, sheet });
}

export function recoveryDelete(sessionId: string): Promise<void> {
  return invoke<void>("recovery_delete", { sessionId });
}

/** Snapshots left by crashed sessions (never this session's, nor those of live processes). Newest first. */
export function recoveryList(sessionId: string): Promise<RecoveryEntry[]> {
  return invoke<RecoveryEntry[]>("recovery_list", { sessionId });
}

// ---------- Actualizaciones (src-tauri/src/updates.rs) ----------

/** Who updates this install: the app itself (AppImage), apt (.deb + Jaiden's APT repo) or the user. */
export type UpdateChannel = "updater" | "apt" | "manual";

export interface UpdateChannelInfo {
  channel: UpdateChannel;
  /** "appimage" | "deb" | "rpm" | "pacman" | "nsis" | "portable" (Windows) | "macos" | "none" (built from source, tar.gz). */
  bundle: string;
  /** JAIDEN_DISABLE_UPDATES is set: no checks at all. */
  disabled: boolean;
  version: string;
  /** e.g. "Ubuntu 24.04.1 LTS (x86_64)". */
  os: string;
}

export type UpdateCheck =
  | { status: "disabled" }
  | { status: "upToDate" }
  | { status: "available"; version: string; notes: string | null; date: string | null };

export type UpdateInstallEvent =
  | { event: "progress"; downloaded: number; total: number | null }
  | { event: "installing" };

export function updateChannel(): Promise<UpdateChannelInfo> {
  return invoke<UpdateChannelInfo>("update_channel");
}

export function updateCheck(): Promise<UpdateCheck> {
  return invoke<UpdateCheck>("update_check");
}

/** Downloads, verifies and installs the update found by the last check (only on the "updater" channel). */
export async function updateInstall(onEvent: (e: UpdateInstallEvent) => void): Promise<void> {
  const channel = new Channel<UpdateInstallEvent>();
  channel.onmessage = onEvent;
  await invoke("update_install", { onEvent: channel });
}
