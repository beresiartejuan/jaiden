// What the app shows first, once the config is loaded: a sheet passed on the command line (file
// association), the recovery dialog for crashed sessions, the welcome sheet on the very first
// launch, or the home screen.
import { getLaunchPath, recoveryList, takeConfigWarnings } from "../api";
import { appConfig, updateAppConfig } from "../appConfig.svelte";
import type { SheetSession } from "../sheet/session.svelte";
import { showToast } from "../ui/state.svelte";
import type { FileActions } from "./fileActions.svelte";

/** Runs the startup flow. Returns "home" when the home screen should be shown. */
export async function startup(session: SheetSession, files: FileActions, sessionId: string): Promise<"home" | null> {
  // Nothing opened or typed yet (the sheet on screen is the initial one).
  const pristine = () => !session.dirty && session.path === null;
  // The initial sheet is still untouched: give it the user's defaults too.
  if (pristine()) {
    Object.assign(session.sheet.settings, { ...appConfig.sheetDefaults, protectedNames: [...appConfig.sheetDefaults.protectedNames] });
  }
  try {
    for (const w of await takeConfigWarnings()) showToast(w, "info", 12000);
  } catch {
    /* fuera de Tauri */
  }
  // A sheet passed on the command line replaces the initial sheet.
  let launchPath: string | null = null;
  try {
    launchPath = await getLaunchPath();
  } catch {
    /* fuera de Tauri */
  }
  if (launchPath && pristine()) await files.openPath(launchPath);
  // Crashed sessions next; otherwise the welcome sheet on the very first launch.
  try {
    const found = await recoveryList(sessionId);
    if (found.length > 0) {
      files.recovery = found;
      return null;
    }
  } catch {
    /* fuera de Tauri */
  }
  if (launchPath) return null;
  if (appConfig.loaded && !appConfig.welcomeShown && pristine()) {
    files.showWelcome();
    updateAppConfig({ welcomeShown: true }).catch(() => {});
  } else if (appConfig.loaded && pristine()) {
    return "home"; // not the first launch, nothing passed or to recover: start at Inicio
  }
  return null;
}
