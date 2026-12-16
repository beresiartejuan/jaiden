// App-level configuration (config.json, owned by Rust). Loaded once at startup.
import { getAppConfig, setAppConfig } from "./api";
import { parseGroups, pushRecent, relocate, removeRecent, type Library } from "./home/library";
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
  groups: [],
  pinned: [],
  welcomeShown: true, // until the real value loads: never flash the tutorial
  checkUpdates: true,
  lastUpdateCheck: null,
});

function apply(c: AppConfig) {
  appConfig.schemaVersion = c.schemaVersion;
  appConfig.memoryLimitMb = c.memoryLimitMb;
  appConfig.theme = c.theme;
  appConfig.compressSheets = c.compressSheets;
  appConfig.sheetDefaults = { ...defaultSheetDefaults(), ...c.sheetDefaults };
  appConfig.recentFiles = c.recentFiles;
  appConfig.welcomeShown = c.welcomeShown ?? true;
  appConfig.groups = parseGroups(c.groups);
  appConfig.pinned = Array.isArray(c.pinned) ? c.pinned : [];
  appConfig.checkUpdates = c.checkUpdates ?? true;
  appConfig.lastUpdateCheck = typeof c.lastUpdateCheck === "number" ? c.lastUpdateCheck : null;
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

/** The library (recents, pinned, groups) as it is now. */
export function currentLibrary(): Library {
  return {
    recentFiles: [...appConfig.recentFiles],
    pinned: [...appConfig.pinned],
    groups: $state.snapshot(appConfig.groups) as Library["groups"],
  };
}

/** Saves a new library state, sending only what changed. Errors propagate (the UI rolls back). */
export function commitLibrary(next: Library): Promise<void> {
  const cur = currentLibrary();
  const patch: Partial<AppConfig> = {};
  if (JSON.stringify(next.recentFiles) !== JSON.stringify(cur.recentFiles)) patch.recentFiles = next.recentFiles;
  if (JSON.stringify(next.pinned) !== JSON.stringify(cur.pinned)) patch.pinned = next.pinned;
  if (JSON.stringify(next.groups) !== JSON.stringify(cur.groups)) patch.groups = next.groups;
  return Object.keys(patch).length ? updateAppConfig(patch) : Promise.resolve();
}

/** Puts `path` first in the recent-files list (max 30, no duplicates). Failures are ignored. */
export function rememberRecent(path: string): Promise<void> {
  return commitLibrary(pushRecent(currentLibrary(), path)).catch(() => {});
}

/** Empties the recent-files list. */
export function clearRecent(): Promise<void> {
  return updateAppConfig({ recentFiles: [] }).catch(() => {});
}

/** Removes one path from the recent-files list. */
export function forgetRecent(path: string): Promise<void> {
  return commitLibrary(removeRecent(currentLibrary(), path)).catch(() => {});
}

/** A sheet was saved under a new path: pinned and group references follow it (recents are left alone). */
export function followSavedAs(from: string, to: string): Promise<void> {
  return commitLibrary(relocate(currentLibrary(), from, to, { recents: false })).catch(() => {});
}
