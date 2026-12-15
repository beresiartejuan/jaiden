// Pure logic for the home screen: groups, pinned sheets, filtering and Spanish presentation helpers.
// Groups are virtual collections of file paths (nothing moves on disk). Limits mirror config.rs.
import { fileName } from "../sheet/recent";

export const GROUP_COLORS = ["blue", "green", "orange", "red", "purple", "pink", "teal", "gray"] as const;
export type GroupColor = (typeof GROUP_COLORS)[number];

export const MAX_GROUPS = 50;
export const MAX_GROUP_FILES = 500;
export const MAX_PINNED = 200;
export const MAX_RECENT = 30;
export const MAX_GROUP_NAME = 60;

export interface Group {
  id: string;
  name: string;
  color?: GroupColor;
  files: string[];
  collapsed?: boolean;
}

/** Everything the home screen reads and writes (all persisted in config.json). */
export interface Library {
  recentFiles: string[];
  pinned: string[];
  groups: Group[];
}

/** Trims and limits a group name; null when it ends up empty. */
export function normalizeGroupName(name: string): string | null {
  const n = name.trim().slice(0, MAX_GROUP_NAME).trim();
  return n || null;
}

export function newGroupId(): string {
  return `g${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

/** The next palette colour not yet used (cycles when all are). */
export function nextColor(groups: Group[]): GroupColor {
  const used = new Set(groups.map((g) => g.color));
  return GROUP_COLORS.find((c) => !used.has(c)) ?? GROUP_COLORS[groups.length % GROUP_COLORS.length];
}

const mapGroup = (lib: Library, id: string, f: (g: Group) => Group): Library => ({
  ...lib,
  groups: lib.groups.map((g) => (g.id === id ? f(g) : g)),
});

export function createGroup(lib: Library, id: string, name: string, color?: GroupColor, files: string[] = []): Library {
  const n = normalizeGroupName(name);
  if (!n || lib.groups.length >= MAX_GROUPS || lib.groups.some((g) => g.id === id)) return lib;
  const g: Group = { id, name: n, color: color ?? nextColor(lib.groups), files: [...new Set(files)].slice(0, MAX_GROUP_FILES) };
  return { ...lib, groups: [...lib.groups, g] };
}

export function renameGroup(lib: Library, id: string, name: string): Library {
  const n = normalizeGroupName(name);
  return n ? mapGroup(lib, id, (g) => ({ ...g, name: n })) : lib;
}

export function setGroupColor(lib: Library, id: string, color: GroupColor): Library {
  return mapGroup(lib, id, (g) => ({ ...g, color }));
}

export function toggleGroupCollapsed(lib: Library, id: string): Library {
  return mapGroup(lib, id, (g) => ({ ...g, collapsed: !g.collapsed }));
}

/** Deleting a group never touches files. */
export function deleteGroup(lib: Library, id: string): Library {
  return { ...lib, groups: lib.groups.filter((g) => g.id !== id) };
}

export function addToGroup(lib: Library, id: string, path: string): Library {
  return mapGroup(lib, id, (g) =>
    g.files.includes(path) || g.files.length >= MAX_GROUP_FILES ? g : { ...g, files: [...g.files, path] },
  );
}

export function removeFromGroup(lib: Library, id: string, path: string): Library {
  return mapGroup(lib, id, (g) => ({ ...g, files: g.files.filter((f) => f !== path) }));
}

export function isPinned(lib: Library, path: string): boolean {
  return lib.pinned.includes(path);
}

export function togglePinned(lib: Library, path: string): Library {
  if (lib.pinned.includes(path)) return { ...lib, pinned: lib.pinned.filter((p) => p !== path) };
  return lib.pinned.length >= MAX_PINNED ? lib : { ...lib, pinned: [path, ...lib.pinned] };
}

export function groupsOf(lib: Library, path: string): Group[] {
  return lib.groups.filter((g) => g.files.includes(path));
}

export function removeRecent(lib: Library, path: string): Library {
  return { ...lib, recentFiles: lib.recentFiles.filter((p) => p !== path) };
}

/** Puts `path` first in the recents (no duplicates, capped). */
export function pushRecent(lib: Library, path: string): Library {
  return { ...lib, recentFiles: [path, ...lib.recentFiles.filter((p) => p !== path)].slice(0, MAX_RECENT) };
}

/** Replaces `from` by `to` keeping the position of the first occurrence and dropping duplicates. */
function swap(list: string[], from: string, to: string): string[] {
  const out: string[] = [];
  for (const p of list) {
    const q = p === from ? to : p;
    if (!out.includes(q)) out.push(q);
  }
  return out;
}

/** The sheet moved (or "Buscar…" found it): update every reference. `recents: false` leaves the recents alone. */
export function relocate(lib: Library, from: string, to: string, opts: { recents?: boolean } = {}): Library {
  if (from === to) return lib;
  return {
    recentFiles: opts.recents === false ? lib.recentFiles : swap(lib.recentFiles, from, to),
    pinned: swap(lib.pinned, from, to),
    groups: lib.groups.map((g) => (g.files.includes(from) ? { ...g, files: swap(g.files, from, to) } : g)),
  };
}

// ---------------------------------------------------------------- search

const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Keeps the paths whose file name, folder or (optional) sheet title contain every word of `query`. */
export function filterPaths(paths: string[], query: string, titles: Record<string, string | undefined> = {}): string[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return paths;
  return paths.filter((p) => {
    const hay = fold(`${p} ${titles[p] ?? ""}`);
    return words.every((w) => hay.includes(w));
  });
}

// ---------------------------------------------------------------- presentation

/** File name without the extension ("algebra.jaiden" → "algebra"). */
export function baseName(path: string): string {
  const n = fileName(path);
  const dot = n.lastIndexOf(".");
  return dot > 0 ? n.slice(0, dot) : n;
}

/** Folder of `path` with the home directory shown as "~", elided in the middle beyond `max` characters. */
export function displayDir(path: string, home: string | null, max = 38): string {
  const sep = path.includes("\\") && !path.includes("/") ? "\\" : "/";
  const parts = path.split(/[\\/]/);
  parts.pop();
  let dir = parts.join(sep) || sep;
  if (home) {
    const h = home.replace(/[\\/]+$/, "");
    if (h && (dir === h || dir.startsWith(h + sep))) dir = "~" + dir.slice(h.length);
  }
  if (dir.length <= max) return dir;
  const segs = dir.split(sep);
  const first = segs[0] === "" ? sep + (segs[1] ?? "") : segs[0];
  const tail: string[] = [];
  let len = first.length + 2;
  for (let i = segs.length - 1; i >= 1; i--) {
    if (len + segs[i].length + 1 > max && tail.length > 0) break;
    tail.unshift(segs[i]);
    len += segs[i].length + 1;
  }
  const short = `${first}${sep}…${sep}${tail.join(sep)}`;
  return short.length < dir.length ? short : dir;
}

/** "hace un momento", "hace 5 min", "hace 2 h", "hace 3 días", "hace 2 semanas", "hace 4 meses", "hace 1 año". */
export function timeAgoMs(modifiedMs: number, nowMs = Date.now()): string {
  const s = Math.max(0, Math.floor((nowMs - modifiedMs) / 1000));
  const min = Math.floor(s / 60);
  if (min < 1) return "hace un momento";
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.floor(h / 24);
  if (d < 7) return d === 1 ? "hace 1 día" : `hace ${d} días`;
  if (d < 30) {
    const w = Math.floor(d / 7);
    return w === 1 ? "hace 1 semana" : `hace ${w} semanas`;
  }
  if (d < 365) {
    const m = Math.floor(d / 30);
    return m === 1 ? "hace 1 mes" : `hace ${m} meses`;
  }
  const y = Math.floor(d / 365);
  return y === 1 ? "hace 1 año" : `hace ${y} años`;
}

/** Validates what comes from config.json (already cleaned in Rust; this guards the types). */
export function parseGroups(raw: unknown): Group[] {
  if (!Array.isArray(raw)) return [];
  const out: Group[] = [];
  for (const g of raw) {
    if (!g || typeof g !== "object") continue;
    const o = g as Record<string, unknown>;
    if (typeof o.id !== "string" || typeof o.name !== "string") continue;
    out.push({
      id: o.id,
      name: o.name,
      color: (GROUP_COLORS as readonly unknown[]).includes(o.color) ? (o.color as GroupColor) : undefined,
      files: Array.isArray(o.files) ? o.files.filter((f): f is string => typeof f === "string") : [],
      collapsed: o.collapsed === true ? true : undefined,
    });
  }
  return out;
}
