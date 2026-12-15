// Links that leave the app.
import { openUrl } from "@tauri-apps/plugin-opener";

/** Opens `url` in the system browser (outside Tauri: a new tab). */
export async function openExternal(url: string): Promise<void> {
  try {
    await openUrl(url);
  } catch {
    window.open(url, "_blank");
  }
}
