// Sheet model: creation, JSON (.jaiden) serialization and validation.
import { DEFAULT_SETTINGS, MAX_PROTECTED_NAMES, PROTECTED_NAME_RE } from "../types";
import pkg from "../../../package.json";
import type { Cell, PlotSpec, Settings, Sheet, SheetDefaults } from "../types";
import { cloneSpec, defaultSpec, parsePlotCommand, specFromJson, specToCommand, specToJson, type RangeDefaults } from "./plotSpec";

const DEFAULT_TITLE = "Sin título";
const FORMAT = "jaiden" as const;
const VERSION = 2 as const;

export function newCellId(): string {
  return crypto.randomUUID().slice(0, 8);
}

export function newCell(type: "math" | "markdown", source?: string): Cell;
export function newCell(type: "plot", source?: string, plot?: PlotSpec): Cell;
export function newCell(type: "math" | "markdown" | "plot", source?: string, plot?: PlotSpec): Cell;
/** A plot cell gets `plot` (default: an empty 2D spec); its `source` should be specToCommand(plot). */
export function newCell(type: "math" | "markdown" | "plot", source = "", plot?: PlotSpec): Cell {
  const c: Cell = { id: newCellId(), type, source };
  if (type === "plot") c.plot = plot ? cloneSpec(plot) : defaultSpec();
  return c;
}

/** A plot cell for `spec`, with its command as source. */
export function newPlotCell(spec: PlotSpec, defaults: RangeDefaults): Cell {
  return newCell("plot", specToCommand(spec, defaults), spec);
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

/** Written to `meta.generator` on every save (no timestamps: files stay deterministic). */
export const GENERATOR = `Jaiden ${pkg.version}`;

/** Newest .jaiden version this build understands (docs/FORMAT.md). */
export const SUPPORTED_VERSION = VERSION;

/**
 * Canonical .jaiden JSON (docs/FORMAT.md, section "Serialización canónica").
 * Plain mode: 2-space indent, trailing newline, multi-line sources as arrays of lines (git-friendly).
 * `compact` (the gzip-compressed form): minimal JSON, sources as single strings.
 * Only settings that differ from the defaults are written; cell ids and results never are.
 */
export function serializeSheet(sheet: Sheet, compact = false, generator = GENERATOR): string {
  const out: Record<string, unknown> = { format: FORMAT, version: VERSION, title: sheet.title };
  const settings = settingsDiff(sheet.settings);
  if (Object.keys(settings).length > 0) out.settings = settings;
  out.meta = { generator, ...omit(sheet.meta, ["generator"]) };
  out.cells = sheet.cells.map((c) => {
    const cell: Record<string, unknown> = { type: c.type };
    cell.source = !compact && c.source.includes("\n") ? c.source.split("\n") : c.source;
    if (c.isolated === true) cell.isolated = true;
    if (c.type === "plot" && c.plot) cell.plot = specToJson(c.plot);
    return Object.assign(cell, c.extra);
  });
  if (sheet.attachments !== undefined) out.attachments = sheet.attachments;
  Object.assign(out, sheet.extra);
  return compact ? JSON.stringify(out) : JSON.stringify(out, null, 2) + "\n";
}

/** The settings that differ from DEFAULT_SETTINGS, in canonical key order. */
function settingsDiff(settings: Settings): Record<string, unknown> {
  const merged = { ...DEFAULT_SETTINGS, ...settings } as unknown as Record<string, unknown>;
  const defaults = DEFAULT_SETTINGS as unknown as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(defaults)) {
    if (JSON.stringify(merged[key]) !== JSON.stringify(defaults[key])) out[key] = merged[key];
  }
  return out;
}

function omit(obj: Record<string, unknown> | undefined, keys: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj ?? {})) if (!keys.includes(k)) out[k] = v;
  return out;
}

/** Parses .jaiden JSON text (v1 or v2). A leading UTF-8 BOM is ignored. */
export function parseSheet(text: string): Sheet {
  let raw: unknown;
  try {
    raw = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text);
  } catch {
    throw new Error("El archivo no es un JSON válido.");
  }
  if (!isRecord(raw)) {
    throw new Error("El archivo no es una hoja de Jaiden.");
  }
  if (raw.format !== FORMAT) {
    throw new Error("El archivo no es una hoja de Jaiden.");
  }
  const v = raw.version;
  if (typeof v === "number" && Number.isInteger(v) && v > SUPPORTED_VERSION) {
    throw new Error("Esta hoja fue creada con una versión más nueva de Jaiden");
  }
  if (typeof v !== "number" || !Number.isInteger(v) || v < 1) {
    throw new Error(`Versión de hoja no soportada: ${String(v)}.`);
  }

  const title =
    typeof raw.title === "string" && raw.title.trim() !== "" ? raw.title : DEFAULT_TITLE;
  const settings = mergeSettings(raw.settings);
  const sheet: Sheet = {
    format: FORMAT,
    version: VERSION,
    title,
    settings,
    cells: parseCells(raw.cells, settings),
  };
  if (isRecord(raw.meta)) sheet.meta = copyRecord(raw.meta);
  if (isRecord(raw.attachments)) sheet.attachments = copyRecord(raw.attachments);
  const extra = restOf(raw, TOP_KEYS);
  if (extra) sheet.extra = extra;
  return sheet;
}

const TOP_KEYS = ["format", "version", "title", "settings", "meta", "cells", "attachments"];
const CELL_KEYS = ["id", "type", "source"];
/** Cell keys read when they have the right type (otherwise they stay in `extra`). */
const cellKeys = (item: Record<string, unknown>) => (typeof item.isolated === "boolean" ? [...CELL_KEYS, "isolated"] : CELL_KEYS);

/**
 * The spec of a plot cell: its `plot` object or, if that is missing or unusable, its `source`
 * parsed as a plot/plot3d command (docs/FORMAT.md). Null when neither can be read.
 */
function readPlot(item: Record<string, unknown>, source: string): PlotSpec | null {
  return specFromJson(item.plot) ?? parsePlotCommand(source);
}

function copyRecord(obj: Record<string, unknown>): Record<string, unknown> {
  return restOf(obj, []) ?? {};
}

/** The keys of `obj` not in `known` (original order); undefined when there are none. */
function restOf(obj: Record<string, unknown>, known: string[]): Record<string, unknown> | undefined {
  let out: Record<string, unknown> | undefined;
  for (const [k, v] of Object.entries(obj)) {
    if (known.includes(k) || k === "__proto__") continue;
    (out ??= {})[k] = v;
  }
  return out;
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
function parseCells(raw: unknown, settings: Settings): Cell[] {
  if (!Array.isArray(raw)) {
    throw new Error("La hoja no tiene una lista de celdas válida.");
  }

  // First pass: validate shape and collect ids that can be kept (first occurrence wins).
  const keptIds = new Set<string>();
  const drafts: { id: string | null; type: string; source: string; isolated: boolean; plot?: PlotSpec; extra?: Record<string, unknown> }[] = [];
  raw.forEach((item, index) => {
    const source = isRecord(item) ? cellSource(item.source) : null;
    if (!isRecord(item) || typeof item.type !== "string" || item.type === "" || source === null) {
      throw new Error(`La celda ${index + 1} no es válida.`);
    }
    let id: string | null = null;
    if (typeof item.id === "string" && item.id !== "" && !keptIds.has(item.id)) {
      id = item.id;
      keptIds.add(item.id);
    }
    if (item.type === "plot") {
      // The structured spec is authoritative; `source` is rewritten from it (they only differ if
      // the file was edited by hand). Unreadable plot cells are kept untouched (read-only).
      // `isolated` means nothing on a plot cell: it stays among the unknown keys.
      const spec = readPlot(item, source);
      const extra = restOf(item, spec ? [...CELL_KEYS, "plot"] : CELL_KEYS);
      if (spec) {
        drafts.push({ id, type: "plot", source: specToCommand(spec, settings), isolated: false, plot: spec, extra });
      } else {
        drafts.push({ id, type: "plot", source, isolated: false, extra });
      }
      return;
    }
    drafts.push({ id, type: item.type, source, isolated: item.isolated === true, extra: restOf(item, cellKeys(item)) });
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
    const cell: Cell = { id, type: draft.type, source: draft.source };
    if (draft.isolated) cell.isolated = true;
    if (draft.plot) cell.plot = draft.plot;
    if (draft.extra) cell.extra = draft.extra;
    return cell;
  });

  if (cells.length === 0) {
    cells.push(newCell("math"));
  }
  return cells;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** `source` is a string, or an array of strings (lines joined with "\n"); null if neither. */
function cellSource(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (Array.isArray(value) && value.every((l) => typeof l === "string")) return value.join("\n");
  return null;
}
