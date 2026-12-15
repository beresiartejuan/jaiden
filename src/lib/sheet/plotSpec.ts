// Plot cells ("Gráfico"): the form's content (PlotSpec) and its conversions. Pure: no Svelte, no DOM.
//
// - specToCommand: the equivalent plot(...) / plot3d(...) command (the cell's `source`).
// - parsePlotCommand: a single plot/plot3d command → spec (null if it is not one or is ambiguous).
// - specToJson / specFromJson: the `plot` object of a .jaiden cell (docs/FORMAT.md).
// - validateSpec: inline errors of the form, in Spanish.
// - decoratePlotOutput: applies colours, legend labels and the manual y range to the engine output.
// - Adjustable constants (sliders): paramConfig / withParam / runParams / substituteParams.
//
// Range bounds are expressions as typed. Numbers and constant expressions (`-2*pi`, `sqrt(2)`) are
// checked here; a bound with other names (`a`, `2*L`) is left to the engine, which evaluates it with
// the variables of the cells above (exactly like a bound typed in a plot command).
import { IDENT, containsToken, matchCall, splitLines, splitTopLevel } from "../engine/parse";
import type { CellOutput, OutputItem, PlotAxis, PlotFunction, PlotParam, PlotSpec, RunOptions } from "../types";
import { PALETTE } from "../ui/plotRender";

/** Range used when a bound is left empty (the sheet's plotXMin / plotXMax). */
export interface RangeDefaults {
  plotXMin: number;
  plotXMax: number;
}

const CONSTANTS = new Set(["pi", "e"]);
const COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const NUMBER_RE = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i;

export function defaultSpec(mode: "2d" | "3d" = "2d"): PlotSpec {
  return { mode, functions: [{ expr: "" }], x: { var: "x" }, y: { var: "y" } };
}

/** Default colour of the function at `i` (same palette as plot()). */
export const paletteColor = (i: number): string => PALETTE[i % PALETTE.length];

/** Deep copy with a fixed key order (stable for comparisons and snapshots). Works on $state proxies. */
export function cloneSpec(s: PlotSpec): PlotSpec {
  const axis = (a: PlotAxis): PlotAxis => {
    const out: PlotAxis = { var: a.var };
    if (a.min !== undefined) out.min = a.min;
    if (a.max !== undefined) out.max = a.max;
    return out;
  };
  const out: PlotSpec = {
    mode: s.mode,
    functions: s.functions.map((f) => {
      const g: PlotFunction = { expr: f.expr };
      if (f.color !== undefined) g.color = f.color;
      if (f.label !== undefined) g.label = f.label;
      return g;
    }),
    x: axis(s.x),
    y: axis(s.y),
  };
  if (s.yRange) out.yRange = { min: s.yRange.min, max: s.yRange.max };
  if (s.params?.length) out.params = s.params.map(cloneParam);
  return out;
}

function cloneParam(p: PlotParam): PlotParam {
  const q: PlotParam = { name: p.name };
  for (const k of PARAM_KEYS) if (p[k] !== undefined) q[k] = p[k];
  return q;
}

export const sameSpec = (a: PlotSpec | undefined, b: PlotSpec | undefined): boolean =>
  a === b || (!!a && !!b && JSON.stringify(cloneSpec(a)) === JSON.stringify(cloneSpec(b)));

/** The functions that are plotted (non-empty rows), with their row index. */
export function plottedFunctions(spec: PlotSpec): { f: PlotFunction; row: number }[] {
  return spec.functions.map((f, row) => ({ f, row })).filter(({ f }) => f.expr.trim() !== "");
}

// ---------------------------------------------------------------- constant expressions

/**
 * Value of a constant expression: numbers, pi, e, + - * / ^, parentheses and a few functions.
 * Returns "symbolic" when it names something else (a variable the engine may know) and null on a
 * syntax error.
 */
export function evalConst(src: string): number | "symbolic" | null {
  const toks = src.match(/\d+\.?\d*(?:e[+-]?\d+)?|\.\d+(?:e[+-]?\d+)?|[A-Za-z_][A-Za-z0-9_]*|\S/gi) ?? [];
  let i = 0;
  let symbolic = false;
  const FUNCS: Record<string, (v: number) => number> = {
    sqrt: Math.sqrt, abs: Math.abs, sin: Math.sin, cos: Math.cos, tan: Math.tan, exp: Math.exp, log: Math.log,
    log10: Math.log10, asin: Math.asin, acos: Math.acos, atan: Math.atan, sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
  };
  const fail = () => {
    throw new SyntaxError();
  };
  // expr := term (('+'|'-') term)* ; term := unary (('*'|'/') unary)* ; unary := '-' unary | power ;
  // power := atom ('^' unary)?
  function expr(): number {
    let v = term();
    while (toks[i] === "+" || toks[i] === "-") v = toks[i++] === "+" ? v + term() : v - term();
    return v;
  }
  function term(): number {
    let v = unary();
    while (toks[i] === "*" || toks[i] === "/") v = toks[i++] === "*" ? v * unary() : v / unary();
    return v;
  }
  function unary(): number {
    if (toks[i] === "-") return i++, -unary();
    if (toks[i] === "+") return i++, unary();
    return power();
  }
  function power(): number {
    const b = atom();
    if (toks[i] === "^") return i++, b ** unary();
    return b;
  }
  function atom(): number {
    const t = toks[i++];
    if (t === undefined) return fail();
    if (t === "(") {
      const v = expr();
      if (toks[i++] !== ")") fail();
      return v;
    }
    if (/^[\d.]/.test(t)) {
      const v = Number(t);
      return Number.isNaN(v) ? fail() : v;
    }
    if (IDENT.test(t)) {
      if (toks[i] === "(") {
        i++;
        const arg = expr();
        if (toks[i++] !== ")") fail();
        const f = FUNCS[t];
        if (!f) symbolic = true;
        return f ? f(arg) : NaN;
      }
      if (t === "pi") return Math.PI;
      if (t === "e") return Math.E;
      symbolic = true;
      return NaN;
    }
    return fail();
  }
  try {
    if (toks.length === 0) return null;
    const v = expr();
    if (i !== toks.length) return null;
    return symbolic ? "symbolic" : v;
  } catch {
    return null;
  }
}

/** Balanced (), [] and {} (no closing before opening). */
function balanced(s: string): boolean {
  let depth = 0;
  for (const ch of s) {
    if (ch === "(" || ch === "[" || ch === "{") depth++;
    else if (ch === ")" || ch === "]" || ch === "}") if (--depth < 0) return false;
  }
  return depth === 0;
}

// ---------------------------------------------------------------- spec → command

const fmtNum = (n: number): string => String(n);

/**
 * A bound as a command argument. A bare name (`a`) is wrapped in parentheses: plot() would take a
 * bare name in the last position for the variable when it has no value, and silently plot
 * something else.
 */
function boundArg(s: string): string {
  const t = s.trim();
  if ((IDENT.test(t) && !CONSTANTS.has(t)) || splitTopLevel(t).length > 1) return `(${t})`;
  return t;
}

const hasBound = (a: PlotAxis) => (a.min ?? "").trim() !== "" || (a.max ?? "").trim() !== "";

function bounds(a: PlotAxis, d: RangeDefaults): string[] {
  const lo = (a.min ?? "").trim();
  const hi = (a.max ?? "").trim();
  return [lo ? boundArg(lo) : fmtNum(d.plotXMin), hi ? boundArg(hi) : fmtNum(d.plotXMax)];
}

/**
 * The plot(...) / plot3d(...) command that draws the spec ("" when no function is written).
 * Without bounds it uses the short forms plot(f, x) / plot3d(f, x, y), which take the sheet's
 * default range; if only one bound is written the other one is the sheet default.
 */
export function specToCommand(spec: PlotSpec, d: RangeDefaults): string {
  const exprs = plottedFunctions(spec).map(({ f }) => f.expr.trim());
  if (exprs.length === 0) return "";
  const xv = spec.x.var.trim() || "x";
  if (spec.mode === "3d") {
    const yv = spec.y.var.trim() || "y";
    if (!hasBound(spec.x) && !hasBound(spec.y)) return `plot3d(${[...exprs, xv, yv].join(", ")})`;
    return `plot3d(${[...exprs, xv, ...bounds(spec.x, d), yv, ...bounds(spec.y, d)].join(", ")})`;
  }
  const args = [...exprs, xv];
  if (hasBound(spec.x)) args.push(...bounds(spec.x, d));
  return `plot(${args.join(", ")})`;
}

// ---------------------------------------------------------------- command → spec

/** `(a)` → `a` (the wrapping specToCommand adds to bare-name bounds). */
function unwrapBound(s: string): string {
  const m = /^\(\s*([A-Za-z_][A-Za-z0-9_]*)\s*\)$/.exec(s);
  return m ? m[1] : s;
}

/**
 * Can `s` be a range bound of variable `v`, as plot() decides it? "no" = it depends on the variable;
 * "ambiguous" = a bare name: plot() treats it as a bound or as the variable depending on whether
 * the name has a value, which is not known without running the sheet.
 */
function boundKind(s: string, vars: string[]): "yes" | "no" | "ambiguous" {
  if (s === "" || vars.some((v) => containsToken(s, v))) return "no";
  if (IDENT.test(s) && !CONSTANTS.has(s)) return "ambiguous";
  return "yes";
}

/**
 * Parses a cell source that is exactly one plot(...) or plot3d(...) command (comments and blank
 * lines aside) into a spec. Null when it is something else or its meaning depends on the values
 * of the sheet (e.g. `plot(f, x, 0, L)`: L may be the upper bound or the variable).
 */
export function parsePlotCommand(source: string): PlotSpec | null {
  const lines = splitLines(source);
  if (lines.length !== 1) return null;
  const text = lines[0].text;
  const in3 = matchCall(text, "plot3d");
  const in2 = in3 === null ? matchCall(text, "plot") : null;
  const inner = in3 ?? in2;
  if (inner === null) return null;
  const args = splitTopLevel(inner);
  const n = args.length;
  if (n === 0 || args.some((a) => a === "" || !balanced(a))) return null;
  const fns = (list: string[]) => (list.length ? list.map((expr) => ({ expr })) : null);

  if (in3 !== null) {
    let spec: PlotSpec | null = null;
    if (n >= 7 && IDENT.test(args[n - 6]) && IDENT.test(args[n - 3])) {
      const xv = args[n - 6];
      const yv = args[n - 3];
      const b = [args[n - 5], args[n - 4], args[n - 2], args[n - 1]];
      const kinds = b.map((s) => boundKind(s, [xv, yv]));
      if (kinds.includes("ambiguous")) return null;
      if (kinds.every((k) => k === "yes")) {
        const functions = fns(args.slice(0, n - 6));
        if (!functions) return null;
        const [x0, x1, y0, y1] = b.map(unwrapBound);
        spec = { mode: "3d", functions, x: { var: xv, min: x0, max: x1 }, y: { var: yv, min: y0, max: y1 } };
      }
    }
    if (!spec && n >= 3 && IDENT.test(args[n - 1]) && IDENT.test(args[n - 2])) {
      const functions = fns(args.slice(0, n - 2));
      if (!functions) return null;
      spec = { mode: "3d", functions, x: { var: args[n - 2] }, y: { var: args[n - 1] } };
    }
    if (!spec || spec.x.var === spec.y.var) return null;
    return spec;
  }

  if (n >= 4 && IDENT.test(args[n - 3])) {
    const v = args[n - 3];
    const kinds = [args[n - 2], args[n - 1]].map((s) => boundKind(s, [v]));
    if (kinds.includes("ambiguous")) return null;
    if (kinds.every((k) => k === "yes")) {
      return {
        mode: "2d",
        functions: args.slice(0, n - 3).map((expr) => ({ expr })),
        x: { var: v, min: unwrapBound(args[n - 2]), max: unwrapBound(args[n - 1]) },
        y: { var: "y" },
      };
    }
  }
  if (n >= 2 && IDENT.test(args[n - 1])) {
    return { mode: "2d", functions: args.slice(0, n - 1).map((expr) => ({ expr })), x: { var: args[n - 1] }, y: { var: "y" } };
  }
  return { mode: "2d", functions: args.map((expr) => ({ expr })), x: { var: "x" }, y: { var: "y" } };
}

// ---------------------------------------------------------------- .jaiden JSON

/** A bound in the file: a number when the text is a plain number that reads back the same, else the text. */
function boundToJson(s: string): number | string {
  const t = s.trim();
  if (NUMBER_RE.test(t) && Number.isFinite(Number(t)) && String(Number(t)) === t) return Number(t);
  return t;
}

function boundFromJson(v: unknown): string | undefined {
  if (typeof v === "number" && Number.isFinite(v)) return fmtNum(v);
  if (typeof v === "string" && v.trim() !== "") return v.trim();
  return undefined;
}

function axisToJson(a: PlotAxis, defVar: string): Record<string, unknown> | undefined {
  const out: Record<string, unknown> = {};
  if (a.var !== defVar) out.var = a.var;
  if ((a.min ?? "").trim() !== "") out.min = boundToJson(a.min!);
  if ((a.max ?? "").trim() !== "") out.max = boundToJson(a.max!);
  return Object.keys(out).length ? out : undefined;
}

/**
 * The cell's `plot` object (docs/FORMAT.md): canonical key order, only non-default fields
 * (`mode` and `functions` are always written).
 */
export function specToJson(spec: PlotSpec): Record<string, unknown> {
  const out: Record<string, unknown> = {
    mode: spec.mode,
    functions: spec.functions.map((f) => {
      const g: Record<string, unknown> = { expr: f.expr };
      if (f.color !== undefined) g.color = f.color;
      if (f.label !== undefined && f.label !== "") g.label = f.label;
      return g;
    }),
  };
  const x = axisToJson(spec.x, "x");
  if (x) out.x = x;
  if (spec.mode === "3d") {
    const y = axisToJson(spec.y, "y");
    if (y) out.y = y;
  }
  if (spec.mode === "2d" && spec.yRange) out.yRange = { min: boundToJson(spec.yRange.min), max: boundToJson(spec.yRange.max) };
  const params = paramsToJson(spec);
  if (params.length) out.params = params;
  return out;
}

/**
 * The `params` list of the file: settings that differ from the defaults, for names that the
 * functions or ranges still mention (settings of names no longer written anywhere are dropped).
 */
function paramsToJson(spec: PlotSpec): Record<string, unknown>[] {
  const texts = [
    ...spec.functions.map((f) => f.expr),
    ...[spec.x.min, spec.x.max, ...(spec.mode === "3d" ? [spec.y.min, spec.y.max] : [])].map((b) => b ?? ""),
  ];
  const out: Record<string, unknown>[] = [];
  const seen = new Set<string>();
  for (const p of spec.params ?? []) {
    if (seen.has(p.name) || !texts.some((t) => containsToken(t, p.name))) continue;
    seen.add(p.name);
    const e: Record<string, unknown> = { name: p.name };
    for (const k of PARAM_KEYS) {
      const v = p[k];
      if (typeof v === "number" && Number.isFinite(v) && v !== PARAM_DEFAULTS[k]) e[k] = v;
    }
    if (Object.keys(e).length > 1) out.push(e);
  }
  return out;
}

function paramsFromJson(raw: unknown): PlotParam[] {
  if (!Array.isArray(raw)) return [];
  const out: PlotParam[] = [];
  for (const p of raw) {
    if (!isRecord(p) || typeof p.name !== "string" || !IDENT.test(p.name) || out.some((q) => q.name === p.name)) continue;
    const q: PlotParam = { name: p.name };
    for (const k of PARAM_KEYS) {
      const v = p[k];
      if (typeof v === "number" && Number.isFinite(v)) q[k] = v;
    }
    out.push(q);
  }
  return out;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function axisFromJson(raw: unknown, defVar: string): PlotAxis {
  const a: PlotAxis = { var: defVar };
  if (!isRecord(raw)) return a;
  if (typeof raw.var === "string" && IDENT.test(raw.var)) a.var = raw.var;
  const lo = boundFromJson(raw.min);
  const hi = boundFromJson(raw.max);
  if (lo !== undefined) a.min = lo;
  if (hi !== undefined) a.max = hi;
  return a;
}

/**
 * Reads the `plot` object of a cell. Null when it is unusable (not an object, unknown `mode`, no
 * `functions` list or a function without a text `expr`); the reader then falls back to `source`.
 * Optional fields with a wrong type or value are ignored (they take their default).
 */
export function specFromJson(raw: unknown): PlotSpec | null {
  if (!isRecord(raw)) return null;
  if (raw.mode !== "2d" && raw.mode !== "3d") return null;
  if (!Array.isArray(raw.functions) || raw.functions.length === 0) return null;
  const functions: PlotFunction[] = [];
  for (const f of raw.functions) {
    if (!isRecord(f) || typeof f.expr !== "string") return null;
    const g: PlotFunction = { expr: f.expr };
    if (typeof f.color === "string" && COLOR_RE.test(f.color)) g.color = f.color.toLowerCase();
    if (typeof f.label === "string" && f.label !== "") g.label = f.label;
    functions.push(g);
  }
  const spec: PlotSpec = { mode: raw.mode, functions, x: axisFromJson(raw.x, "x"), y: axisFromJson(raw.y, "y") };
  if (isRecord(raw.yRange)) {
    const lo = boundFromJson(raw.yRange.min);
    const hi = boundFromJson(raw.yRange.max);
    if (lo !== undefined && hi !== undefined) spec.yRange = { min: lo, max: hi };
  }
  const params = paramsFromJson(raw.params);
  if (params.length) spec.params = params;
  return spec;
}

// ---------------------------------------------------------------- adjustable constants

/** Slider settings of a constant the user has not touched. */
export const PARAM_DEFAULTS = { value: 1, min: -5, max: 5, step: 0.1 } as const;
const PARAM_KEYS = ["value", "min", "max", "step"] as const;

export type ParamConfig = { name: string; value: number; min: number; max: number; step: number };

/** Full slider settings of `name` (stored fields over PARAM_DEFAULTS; a broken range falls back to the defaults). */
export function paramConfig(spec: PlotSpec, name: string): ParamConfig {
  const p = spec.params?.find((q) => q.name === name);
  const c: ParamConfig = { name, ...PARAM_DEFAULTS };
  if (!p) return c;
  for (const k of PARAM_KEYS) {
    const v = p[k];
    if (typeof v === "number" && Number.isFinite(v)) c[k] = v;
  }
  if (!(c.step > 0)) c.step = PARAM_DEFAULTS.step;
  if (!(c.min < c.max)) [c.min, c.max] = [PARAM_DEFAULTS.min, PARAM_DEFAULTS.max];
  // A value outside the range widens it (the slider must be able to show it).
  if (c.value < c.min) c.min = c.value;
  if (c.value > c.max) c.max = c.value;
  return c;
}

/** Decimals that `step` needs (0.1 → 1, 0.25 → 2, 5 → 0), at most 10. */
export function stepDecimals(step: number): number {
  if (!(step > 0) || !Number.isFinite(step)) return 2;
  for (let d = 0; d <= 10; d++) if (Math.abs(Math.round(step * 10 ** d) - step * 10 ** d) < 1e-9 * 10 ** d) return d;
  return 10;
}

/** `v` rounded to the decimals of `step` (no 0.30000000000000004 from slider arithmetic). */
export function roundToStep(v: number, step: number): number {
  return Number(v.toFixed(stepDecimals(step)));
}

/** A value as shown next to its slider and in captions. */
export function formatParamValue(v: number, step: number): string {
  return String(roundToStep(v, step));
}

/**
 * A copy of `spec` with the settings of `name` changed. Setting a value outside the range widens
 * the range; setting a bound past the value moves the value inside. Ranges with min ≥ max and
 * steps ≤ 0 are not stored (the caller validates the inputs).
 */
export function withParam(spec: PlotSpec, name: string, patch: Partial<Omit<PlotParam, "name">>): PlotSpec {
  const out = cloneSpec(spec);
  const c = paramConfig(spec, name);
  if (patch.min !== undefined) c.min = patch.min;
  if (patch.max !== undefined) c.max = patch.max;
  if (patch.step !== undefined && patch.step > 0) c.step = patch.step;
  if (!(c.min < c.max)) return out;
  if (patch.value !== undefined) {
    c.value = patch.value;
    if (c.value < c.min) c.min = c.value;
    if (c.value > c.max) c.max = c.value;
  } else c.value = Math.min(c.max, Math.max(c.min, c.value));
  const entry: PlotParam = { name };
  for (const k of PARAM_KEYS) if (c[k] !== PARAM_DEFAULTS[k]) entry[k] = c[k];
  const list = out.params ?? [];
  const i = list.findIndex((p) => p.name === name);
  if (i >= 0) list[i] = entry;
  else list.push(entry);
  out.params = list;
  return out;
}

/** The engine option of a plot-cell run: the stored values, and the default for the other constants. */
export function runParams(spec: PlotSpec): NonNullable<RunOptions["params"]> {
  const values: Record<string, number> = {};
  for (const p of spec.params ?? []) values[p.name] = paramConfig(spec, p.name).value;
  return { values, fallback: PARAM_DEFAULTS.value };
}

/** Current values of the constants `names`. */
export function paramValues(spec: PlotSpec, names: readonly string[]): Record<string, number> {
  return Object.fromEntries(names.map((n) => [n, paramConfig(spec, n).value]));
}

/** The constants among `names` that appear in a range bound (changing them changes the range). */
export function rangeParams(spec: PlotSpec, names: readonly string[]): Set<string> {
  const bounds = [spec.x.min, spec.x.max, ...(spec.mode === "3d" ? [spec.y.min, spec.y.max] : [])].filter(Boolean) as string[];
  return new Set(names.filter((n) => bounds.some((b) => containsToken(b, n))));
}

/** "a = 2, b = 0.5" (print caption, assistant context). */
export function describeParams(spec: PlotSpec, names: readonly string[]): string {
  return names.map((n) => {
    const c = paramConfig(spec, n);
    return `${n} = ${formatParamValue(c.value, c.step)}`;
  }).join(", ");
}

/**
 * `text` with each constant of `values` replaced by its value (`a*sin(x)` → `2*sin(x)`, a negative
 * value in parentheses). Names written as calls (`a(x)`) and longer names (`ab`) are left alone;
 * `2a` becomes `2*3`.
 */
export function substituteParams(text: string, values: Record<string, number>): string {
  return text.replace(/(\d*\.?\d+(?:e[+-]?\d+)?)|([A-Za-z_][A-Za-z0-9_]*)/gi, (m, num: string | undefined, id: string | undefined, at: number) => {
    if (num !== undefined || id === undefined || !Object.prototype.hasOwnProperty.call(values, id)) return m;
    if (/^\s*\(/.test(text.slice(at + m.length))) return m;
    const v = values[id];
    const lit = v < 0 || Object.is(v, -0) ? `(${fmtNum(v)})` : fmtNum(v);
    return /[\d.]$/.test(text.slice(0, at)) ? `*${lit}` : lit;
  });
}

/** The spec with the constants replaced by their values (for "Convertir en cálculo"). */
export function substituteSpec(spec: PlotSpec, values: Record<string, number>): PlotSpec {
  const out = cloneSpec(spec);
  const sub = (s: string | undefined) => (s === undefined ? s : substituteParams(s, values));
  for (const f of out.functions) f.expr = sub(f.expr)!;
  for (const a of [out.x, out.y]) {
    if (a.min !== undefined) a.min = sub(a.min);
    if (a.max !== undefined) a.max = sub(a.max);
  }
  delete out.params;
  return out;
}

// ---------------------------------------------------------------- validation

export interface PlotErrors {
  /** Per function row (same indices as spec.functions). */
  functions: (string | undefined)[];
  xVar?: string;
  xMin?: string;
  xMax?: string;
  yVar?: string;
  yMin?: string;
  yMax?: string;
  yRangeMin?: string;
  yRangeMax?: string;
}

export function hasErrors(e: PlotErrors): boolean {
  return e.functions.some(Boolean) || Object.entries(e).some(([k, v]) => k !== "functions" && !!v);
}

function varError(v: string, unit: string): string | undefined {
  const t = v.trim();
  if (t === "") return "Escribe el nombre de la variable.";
  if (!IDENT.test(t)) return "Nombre de variable no válido: usa letras, números o _ (sin espacios).";
  if (CONSTANTS.has(t) || t === unit) return `«${t}» es una constante; usa otro nombre.`;
  return undefined;
}

/** Error of one bound, or undefined; `value` gets its number when it is a constant expression. */
function boundError(s: string | undefined, vars: string[]): { error?: string; value?: number } {
  const t = (s ?? "").trim();
  if (t === "") return {};
  if (splitTopLevel(t).length > 1) return { error: "No puede contener comas." };
  const v = vars.find((name) => name && containsToken(t, name));
  if (v) return { error: `El rango no puede depender de la variable ${v}.` };
  const r = evalConst(t);
  if (r === null) return { error: `«${t}» no es un número válido.` };
  if (r === "symbolic") return {}; // the engine evaluates it with the sheet's variables
  if (!Number.isFinite(r)) return { error: "El valor no es un número finito." };
  return { value: r };
}

function checkAxis(a: PlotAxis, vars: string[], d: [number, number]): { min?: string; max?: string } {
  const lo = boundError(a.min, vars);
  const hi = boundError(a.max, vars);
  const out = { min: lo.error, max: hi.error };
  if (!out.min && !out.max) {
    const x0 = (a.min ?? "").trim() === "" ? d[0] : lo.value;
    const x1 = (a.max ?? "").trim() === "" ? d[1] : hi.value;
    if (x0 !== undefined && x1 !== undefined && !(x0 < x1)) out.max = "«Hasta» debe ser mayor que «desde».";
  }
  return out;
}

/**
 * Inline errors of the form. Function texts are only checked for shape (the engine reports the
 * rest after running, with the variables of the cells above).
 */
export function validateSpec(spec: PlotSpec, d: RangeDefaults, imaginaryUnit = "i"): PlotErrors {
  const errors: PlotErrors = { functions: spec.functions.map(() => undefined) };
  const plotted = plottedFunctions(spec);
  if (plotted.length === 0) errors.functions[0] = "Escribe una función para graficar.";
  for (const { f, row } of plotted) {
    const t = f.expr.trim();
    if (!balanced(t)) errors.functions[row] = "Faltan o sobran paréntesis.";
    else if (splitTopLevel(t).length > 1) errors.functions[row] = "Una función no puede tener comas fuera de paréntesis.";
  }
  const xv = spec.x.var.trim();
  errors.xVar = varError(spec.x.var, imaginaryUnit);
  const dr: [number, number] = [d.plotXMin, d.plotXMax];
  const vars = [xv];
  if (spec.mode === "3d") {
    errors.yVar = varError(spec.y.var, imaginaryUnit);
    if (!errors.yVar && !errors.xVar && spec.y.var.trim() === xv) errors.yVar = "Las dos variables deben ser distintas.";
    vars.push(spec.y.var.trim());
    const y = checkAxis(spec.y, vars, dr);
    errors.yMin = y.min;
    errors.yMax = y.max;
  }
  const x = checkAxis(spec.x, vars, dr);
  errors.xMin = x.min;
  errors.xMax = x.max;
  if (spec.mode === "2d" && spec.yRange) {
    const r = yRangeValues(spec.yRange);
    errors.yRangeMin = r.minError;
    errors.yRangeMax = r.maxError;
  }
  return errors;
}

/** The manual y range as numbers (constants only: it is applied when drawing, not by the engine). */
export function yRangeValues(r: { min: string; max: string }): { range?: [number, number]; minError?: string; maxError?: string } {
  const one = (s: string): { v?: number; e?: string } => {
    const t = s.trim();
    if (t === "") return { e: "Escribe un número." };
    const v = evalConst(t);
    if (v === null) return { e: `«${t}» no es un número válido.` };
    if (v === "symbolic") return { e: "Solo números o constantes como pi." };
    if (!Number.isFinite(v)) return { e: "El valor no es un número finito." };
    return { v };
  };
  const lo = one(r.min);
  const hi = one(r.max);
  if (lo.e || hi.e) return { minError: lo.e, maxError: hi.e };
  if (!(lo.v! < hi.v!)) return { maxError: "El máximo debe ser mayor que el mínimo." };
  return { range: [lo.v!, hi.v!] };
}

/**
 * Rows to point at for an engine error: the functions that mention the variable the engine could
 * not evaluate ("La variable 'a' no tiene valor numérico"), else none.
 */
export function rowsForEngineError(message: string, spec: PlotSpec): number[] {
  const m = /La variable '([A-Za-z_][A-Za-z0-9_]*)' no tiene valor numérico/.exec(message);
  if (!m) return [];
  return plottedFunctions(spec).filter(({ f }) => containsToken(f.expr, m[1])).map(({ row }) => row);
}

// ---------------------------------------------------------------- output

/**
 * The engine output of a plot cell with the form's colours, labels and manual y range applied
 * (and errors without a line number).
 */
export function decoratePlotOutput(output: CellOutput, spec: PlotSpec): CellOutput {
  const fns = plottedFunctions(spec).map(({ f }) => f);
  const yr = spec.mode === "2d" && spec.yRange ? yRangeValues(spec.yRange).range : undefined;
  const series = <S extends { color?: string; name?: string }>(list: S[]): S[] =>
    list.map((s, i) => {
      const f = fns[i];
      if (!f) return s;
      const out = { ...s };
      if (f.color) out.color = f.color;
      if (f.label?.trim()) out.name = f.label.trim();
      return out;
    });
  const items = output.items.map((item): OutputItem => {
    if (item.kind === "plot") {
      const out = { ...item, series: series(item.series) };
      if (yr) out.yView = yr;
      return out;
    }
    if (item.kind === "plot3d") return { ...item, series: series(item.series) };
    // The command is one line the user never typed: "Línea 1" would mean nothing.
    if (item.kind === "error") return { ...item, line: 0 };
    return item;
  });
  return { ...output, items };
}

/** One-line description ("sin(x), cos(x) · x de -10 a 10") for the collapsed cell and the assistant. */
export function describeSpec(spec: PlotSpec, d: RangeDefaults): string {
  const names = plottedFunctions(spec).map(({ f }) => f.label?.trim() || f.expr.trim());
  if (names.length === 0) return "Sin funciones";
  const range = (a: PlotAxis) => `${a.var} de ${(a.min ?? "").trim() || fmtNum(d.plotXMin)} a ${(a.max ?? "").trim() || fmtNum(d.plotXMax)}`;
  const parts = [names.join(", "), range(spec.x)];
  if (spec.mode === "3d") parts.push(range(spec.y));
  return parts.join(" · ");
}
