// Path presentation helpers shared by the Archivo menu, the home screen and file flows (pure, tested).
// Paths may use "/" or "\" (or both); trailing separators are ignored.

const DEFAULT_TITLE = "Sin título";

const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

/**
 * File name proposed in a save dialog: characters invalid on Windows or Unix become "_", trailing dots and
 * spaces go (Windows drops them), and device names such as "CON" or "NUL" get a "_" suffix.
 */
export function sanitizeFileName(name: string): string {
  let n = name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").trim().replace(/[. ]+$/, "");
  if (WINDOWS_RESERVED.test(n.split(".")[0])) n = n.replace(/^[^.]*/, (m) => m + "_");
  return n || DEFAULT_TITLE;
}

/** Path segments without empty ones, so trailing and repeated separators do not matter. */
function segments(path: string): string[] {
  return path.split(/[\\/]+/).filter(Boolean);
}

/** Last segment of a path ("/a/b/hoja.jaiden" -> "hoja.jaiden"); "" when the path has none ("/", ""). */
export function fileName(path: string): string {
  return segments(path).at(-1) ?? "";
}

/** File name without its extension ("algebra.jaiden" -> "algebra"; ".oculto" stays). */
export function baseName(path: string): string {
  const n = fileName(path);
  const dot = n.lastIndexOf(".");
  return dot > 0 ? n.slice(0, dot) : n;
}

/** Sheet title proposed for a file: its base name, or "Sin título" when there is none. */
export function titleFromPath(path: string): string {
  return baseName(path).trim() || DEFAULT_TITLE;
}

/** Windows-style path: drive letter ("C:\\x") or UNC ("\\\\servidor\\carpeta\\x"). */
function isWindowsPath(path: string): boolean {
  return /^[A-Za-z]:([\\/]|$)/.test(path) || /^[\\/]{2}[^\\/]/.test(path);
}

/**
 * Folder of `path` for display: the home directory (if given) shown as "~", and the middle elided
 * ("/home/ana/…/curso/algebra") beyond `max` characters, keeping the root and the last segments.
 * Understands Windows drives ("C:\\Users\\Ana") and UNC shares ("\\\\servidor\\carpeta"); there the home
 * match ignores letter case, as the file system does.
 */
export function displayDir(path: string, home: string | null = null, max = 40): string {
  const sep = path.includes("\\") && !path.includes("/") ? "\\" : "/";
  const win = isWindowsPath(path);
  const parts = segments(path);
  parts.pop(); // file name
  // `root` stays fixed when eliding: "C:", "\\\\server\\share" or "/first" (first segment on Unix).
  let root: string;
  let rest: string[];
  const unc = /^[\\/]{2}[^\\/]/.test(path);
  if (unc && parts.length >= 2) {
    root = sep + sep + parts[0] + sep + parts[1];
    rest = parts.slice(2);
  } else if (/^[A-Za-z]:/.test(path)) {
    root = parts[0] ?? path.slice(0, 2);
    rest = parts.slice(1);
  } else {
    root = /^[\\/]/.test(path) ? sep + (parts[0] ?? "") : (parts[0] ?? "");
    rest = parts.slice(1);
  }
  let dir = [root, ...rest].join(sep);
  if (/^[A-Za-z]:$/.test(dir)) dir += sep; // drive root keeps its separator
  if (!dir) dir = sep;
  if (home) {
    const h = home.replace(/[\\/]+/g, sep).replace(sep === "\\" ? /\\+$/ : /\/+$/, "");
    const same = (a: string, b: string) => (win ? a.toLowerCase() === b.toLowerCase() : a === b);
    if (h && (same(dir, h) || same(dir.slice(0, h.length + 1), h + sep))) dir = "~" + dir.slice(h.length);
  }
  if (dir.length <= max) return dir;
  const tail: string[] = [];
  let len = root.length + 2; // + sep + "…"
  for (let i = rest.length - 1; i >= 0; i--) {
    if (len + rest[i].length + 1 > max && tail.length > 0) break;
    tail.unshift(rest[i]);
    len += rest[i].length + 1;
  }
  const short = `${root}${sep}…${sep}${tail.join(sep)}`;
  return short.length < dir.length ? short : dir;
}
