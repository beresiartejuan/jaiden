// Sheet model: creation, JSON (.jaiden) serialization and validation.
import { DEFAULT_SETTINGS, MAX_PROTECTED_NAMES, PROTECTED_NAME_RE } from "../types";
import type { Cell, CellType, Settings, Sheet, SheetDefaults } from "../types";

const DEFAULT_TITLE = "Sin título";
const FORMAT = "jaiden" as const;
const VERSION = 1 as const;

export function newCellId(): string {
  return crypto.randomUUID().slice(0, 8);
}

export function newCell(type: CellType, source = ""): Cell {
  return { id: newCellId(), type, source };
}

/** Builds a sheet from a list of cells, guaranteeing at least one cell. */
export function makeSheet(title: string, cells: Cell[], defaults?: Partial<SheetDefaults>): Sheet {
  return {
    format: FORMAT,
    version: VERSION,
    title,
    settings: { ...DEFAULT_SETTINGS, ...defaults, protectedNames: [...(defaults?.protectedNames ?? [])] },
    cells: cells.length > 0 ? cells : [newCell("math")],
  };
}

/** `defaults`: app-level sheet defaults (config.json) applied to the new sheet. */
export function newSheet(title: string = DEFAULT_TITLE, defaults?: Partial<SheetDefaults>): Sheet {
  return makeSheet(title, [newCell("math")], defaults);
}

/** Pretty JSON (git-friendly) by default; `compact` for the gzip-compressed format. */
export function serializeSheet(sheet: Sheet, compact = false): string {
  const out = {
    format: FORMAT,
    version: VERSION,
    title: sheet.title,
    settings: { ...DEFAULT_SETTINGS, ...sheet.settings },
    cells: sheet.cells.map((c) => ({ id: c.id, type: c.type, source: c.source })),
  };
  return compact ? JSON.stringify(out) : JSON.stringify(out, null, 2);
}

export function parseSheet(text: string): Sheet {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("El archivo no es un JSON válido.");
  }
  if (!isRecord(raw)) {
    throw new Error("El archivo no es una hoja de Jaiden.");
  }
  if (raw.format !== FORMAT) {
    throw new Error("El archivo no es una hoja de Jaiden.");
  }
  if (raw.version !== VERSION) {
    if (typeof raw.version === "number" && raw.version > VERSION) {
      throw new Error("Esta hoja fue creada con una versión más nueva de Jaiden");
    }
    throw new Error(`Versión de hoja no soportada: ${String(raw.version)}.`);
  }

  const title =
    typeof raw.title === "string" && raw.title.trim() !== "" ? raw.title : DEFAULT_TITLE;
  const settings = mergeSettings(raw.settings);
  const cells = parseCells(raw.cells);

  return { format: FORMAT, version: VERSION, title, settings, cells };
}

/**
 * The user's protected names: valid identifiers, no duplicates, at most MAX_PROTECTED_NAMES.
 * Invalid entries are dropped; a non-array gives an empty list.
 */
export function cleanProtectedNames(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (out.length >= MAX_PROTECTED_NAMES) break;
    if (typeof item !== "string" || !PROTECTED_NAME_RE.test(item) || seen.has(item)) continue;
    seen.add(item);
    out.push(item);
  }
  return out;
}

/** Merges stored settings over the defaults, ignoring unknown keys and wrongly typed values. */
function mergeSettings(raw: unknown): Settings {
  const out: Record<string, unknown> = { ...DEFAULT_SETTINGS, protectedNames: [] };
  if (!isRecord(raw)) return out as unknown as Settings;

  const defaults = DEFAULT_SETTINGS as unknown as Record<string, unknown>;
  for (const key of Object.keys(defaults)) {
    const value = raw[key];
    if (key === "protectedNames") {
      out[key] = cleanProtectedNames(value);
      continue;
    }
    const expected = defaults[key];
    if (typeof value !== typeof expected) continue;
    if (typeof value === "number" && !Number.isFinite(value)) continue;
    if (key === "theme" && value !== "dark" && value !== "light") continue;
    if (key === "imaginaryUnit" && !/^[A-Za-z][A-Za-z0-9_]*$/.test(value as string)) continue;
    out[key] = value;
  }
  return out as unknown as Settings;
}

/**
 * Validates the cells array. Invalid or duplicate ids are regenerated, malformed
 * cells throw. An empty list yields one empty math cell.
 */
function parseCells(raw: unknown): Cell[] {
  if (!Array.isArray(raw)) {
    throw new Error("La hoja no tiene una lista de celdas válida.");
  }

  // First pass: validate shape and collect ids that can be kept (first occurrence wins).
  const keptIds = new Set<string>();
  const drafts: { id: string | null; type: CellType; source: string }[] = [];
  raw.forEach((item, index) => {
    if (!isRecord(item) || !isCellType(item.type) || typeof item.source !== "string") {
      throw new Error(`La celda ${index + 1} no es válida.`);
    }
    let id: string | null = null;
    if (typeof item.id === "string" && item.id !== "" && !keptIds.has(item.id)) {
      id = item.id;
      keptIds.add(item.id);
    }
    drafts.push({ id, type: item.type, source: item.source });
  });

  // Second pass: assign fresh ids where needed, never colliding with kept ones.
  const cells: Cell[] = drafts.map((draft) => {
    let id = draft.id;
    if (id === null) {
      do {
        id = newCellId();
      } while (keptIds.has(id));
      keptIds.add(id);
    }
    return { id, type: draft.type, source: draft.source };
  });

  if (cells.length === 0) {
    cells.push(newCell("math"));
  }
  return cells;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isCellType(value: unknown): value is CellType {
  return value === "markdown" || value === "math";
}
