// Host platform as seen by the webview (no Tauri plugin needed). Used only to word UI texts.

/** True when running on Windows (WebView2 reports "Windows" in its user agent). */
export function isWindows(ua: string = typeof navigator === "undefined" ? "" : navigator.userAgent): boolean {
  return /\bWindows\b/i.test(ua);
}
