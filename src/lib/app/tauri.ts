// Subscriptions to Tauri sources (window events, backend events) that degrade to no-ops outside Tauri.

/**
 * Starts a subscription and returns the function that ends it. If the component is gone before
 * the subscription resolves, it is ended as soon as it does.
 */
export function subscribe(start: () => Promise<() => void>): () => void {
  let active = true;
  let stop: (() => void) | null = null;
  try {
    start()
      .then((u) => {
        if (active) stop = u;
        else u();
      })
      .catch(() => {});
  } catch {
    /* fuera de Tauri */
  }
  return () => {
    active = false;
    stop?.();
  };
}

let homeDir: Promise<string | null> | null = null;

/** The user's home folder (cached), or null outside Tauri. */
export function loadHomeDir(): Promise<string | null> {
  homeDir ??= import("@tauri-apps/api/path").then((m) => m.homeDir()).catch(() => null);
  return homeDir;
}
