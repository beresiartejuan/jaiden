// Path presentation helpers shared by the Archivo menu, the home screen and file flows (pure, tested).
// Paths may use "/" or "\" (or both); trailing separators are ignored.

const DEFAULT_TITLE = "Sin título";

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

/**
 * Folder of `path` for display: the home directory (if given) shown as "~", and the middle elided
 * ("/home/ana/…/curso/algebra") beyond `max` characters, keeping the root and the last segments.
 */
export function displayDir(path: string, home: string | null = null, max = 40): string {
  const sep = path.includes("\\") && !path.includes("/") ? "\\" : "/";
  const norm = (p: string) => p.replace(/[\\/]+/g, sep);
  const rooted = /^[\\/]/.test(path);
  const parts = segments(path);
  parts.pop(); // file name
  let dir = (rooted ? sep : "") + parts.join(sep);
  if (!dir) dir = sep;
  if (home) {
    const h = norm(home).replace(new RegExp(`${sep === "\\" ? "\\\\" : "/"}+$`), "");
    if (h && (dir === h || dir.startsWith(h + sep))) dir = "~" + dir.slice(h.length);
  }
  if (dir.length <= max) return dir;
  const segs = dir.split(sep);
  const first = segs[0] === "" ? sep + (segs[1] ?? "") : segs[0];
  const start = segs[0] === "" ? 2 : 1;
  const tail: string[] = [];
  let len = first.length + 2; // + sep + "…"
  for (let i = segs.length - 1; i >= start; i--) {
    if (len + segs[i].length + 1 > max && tail.length > 0) break;
    tail.unshift(segs[i]);
    len += segs[i].length + 1;
  }
  const short = `${first}${sep}…${sep}${tail.join(sep)}`;
  return short.length < dir.length ? short : dir;
}
