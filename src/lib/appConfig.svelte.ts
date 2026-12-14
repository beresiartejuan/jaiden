// App-level configuration (config.json, owned by Rust). Loaded once at startup.
import { getAppConfig, setAppConfig } from "./api";
import { DEFAULT_SETTINGS, type AppConfig, type SheetDefaults, type ThemePref } from "./types";

export function defaultSheetDefaults(): SheetDefaults {
  const { theme: _theme, ...rest } = DEFAULT_SETTINGS;
  return { ...rest, protectedNames: [...rest.protectedNames] };
}

export const appConfig = $state<AppConfig & { loaded: boolean }>({
  loaded: false,
  schemaVersion: 2,
  memoryLimitMb: null,
  theme: "system",
  compressSheets: true,
  sheetDefaults: defaultSheetDefaults(),
  recentFiles: [],
  welcomeShown: true, // until the real value loads: never flash the tutorial
});

function apply(c: AppConfig) {
  appConfig.schemaVersion = c.schemaVersion;
  appConfig.memoryLimitMb = c.memoryLimitMb;
  appConfig.theme = c.theme;
  appConfig.compressSheets = c.compressSheets;
  appConfig.sheetDefaults = { ...defaultSheetDefaults(), ...c.sheetDefaults };
  appConfig.recentFiles = c.recentFiles;
  appConfig.welcomeShown = c.welcomeShown ?? true;
}

/** Loads the config from Rust. On failure the in-memory defaults stay (the app still works). */
export async function loadAppConfig(): Promise<boolean> {
  try {
    apply(await getAppConfig());
    appConfig.loaded = true;
    return true;
  } catch {
    return false;
  }
}

/** Saves a partial change. The UI updates immediately; Rust validates and its answer is authoritative. */
export async function updateAppConfig(patch: Partial<AppConfig>): Promise<void> {
  const prev = $state.snapshot(appConfig) as AppConfig;
  apply({ ...prev, ...patch });
  try {
    apply(await setAppConfig(patch));
  } catch (e) {
    apply(prev);
    throw e;
  }
}

export function resolveTheme(pref: ThemePref, systemDark: boolean): "dark" | "light" {
  return pref === "system" ? (systemDark ? "dark" : "light") : pref;
}

/** Puts `path` first in the recent-files list (max 10, no duplicates). Failures are ignored. */
export function rememberRecent(path: string): Promise<void> {
  const list = [path, ...appConfig.recentFiles.filter((p) => p !== path)].slice(0, 10);
  return updateAppConfig({ recentFiles: list }).catch(() => {});
}

/** Empties the recent-files list. */
export function clearRecent(): Promise<void> {
  return updateAppConfig({ recentFiles: [] }).catch(() => {});
}

/** Removes one path from the recent-files list. */
export function forgetRecent(path: string): Promise<void> {
  return updateAppConfig({ recentFiles: appConfig.recentFiles.filter((p) => p !== path) }).catch(() => {});
}
