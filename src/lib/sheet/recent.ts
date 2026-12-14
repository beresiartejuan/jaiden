// Presentation helpers for the recent-files list and the recovery dialog (pure, tested).

/** Last segment of a path (handles / and \). */
export function fileName(path: string): string {
  const parts = path.split(/[\\/]/).filter(Boolean);
  return parts.at(-1) ?? path;
}

/**
 * Folder of `path`, shortened to at most `max` characters by eliding the middle
 * ("/home/ana/…/curso/algebra"). Keeps the root segment and as many trailing segments as fit.
 */
export function shortDir(path: string, max = 42): string {
  const sep = path.includes("\\") && !path.includes("/") ? "\\" : "/";
  const parts = path.split(/[\\/]/);
  parts.pop(); // file name
  const dir = parts.join(sep) || sep;
  if (dir.length <= max) return dir;
  const head = parts.slice(0, parts[0] === "" ? 2 : 1); // "", "home"  or  "C:"
  const tail: string[] = [];
  let len = head.join(sep).length + 2; // + sep + "…"
  for (let i = parts.length - 1; i >= head.length; i--) {
    if (len + parts[i].length + 1 > max && tail.length > 0) break;
    tail.unshift(parts[i]);
    len += parts[i].length + 1;
  }
  const short = `${head.join(sep)}${sep}…${sep}${tail.join(sep)}`;
  return short.length < dir.length ? short : dir;
}

/** "hace un momento", "hace 5 min", "hace 3 h", "hace 2 días". */
export function timeAgo(savedAtSecs: number, nowSecs = Math.floor(Date.now() / 1000)): string {
  const s = Math.max(0, nowSecs - savedAtSecs);
  const min = Math.floor(s / 60);
  if (min < 1) return "hace un momento";
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.floor(h / 24);
  return d === 1 ? "hace 1 día" : `hace ${d} días`;
}
