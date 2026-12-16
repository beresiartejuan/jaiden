// Jaiden cell interpreter on top of nerdamer 2.x — the pure core shared by the Web Worker
// (src/lib/engine/worker.ts) and the tests (in-thread).
//
// NOTE: nerdamer keeps its state (variables, functions) in module-level globals,
// so there is effectively ONE runner per JS context. Call createRunner() once per
// context; several runners would share (and reset) the same variables.
//
// The runner never talks to Tauri: everything Rust does (sampling, numeric integration)
// goes through the injected `RustBackend`, which in the worker is an RPC to the main thread.
//
// `import "nerdamer"` resolves to dist/bundle.js, which already includes the
// Algebra, Calculus, Solve, Structures, ... modules (no Calculus/Solve loading needed).
import nerdamer from "nerdamer";
import type { Bound, IntegrateResult, SampleResult, SurfaceResult } from "../api";
import type { CellOutput, OutputItem, PlotSeries, RunOptions, Settings, SurfaceSeries } from "../types";
import { BUILTIN_COMPLETIONS, type Completion } from "./completions";
import { UserError, translateError } from "./errors";
import { findUnknownCall, registerFunctionNames, rewriteAliases, unknownFunctionMessage } from "./calls";
import { runFallback, type FallbackContext } from "./fallbacks";
import { matchInequality, solveInequality, type Inequality } from "./inequalities";
import { LINALG_NAMES, matchLinalg, mentionsLinalg, runLinalg } from "./linalg";
import { hasUnevaluated, unevaluatedNote } from "./notes";
import {
  IDENT,
  UNIT_NAME,
  containsToken,
  formatComplexDecimal,
  formatDecimal,
  matchCall,
  parseAssignment,
  splitLines,
  splitTopLevel,
  toRustSyntax,
} from "./parse";

/* eslint-disable @typescript-eslint/no-explicit-any */
const N: any = nerdamer;

/** What the runner needs from Rust (same signatures as the wrappers in src/lib/api.ts). */
export interface RustBackend {
  sampleFunction(args: {
    expr: string;
    var: string;
    xMin: number;
    xMax: number;
    samples: number;
    vars: Record<string, number>;
  }): Promise<SampleResult>;
  sampleSurface(args: {
    expr: string;
    xVar: string;
    yVar: string;
    xMin: number;
    xMax: number;
    yMin: number;
    yMax: number;
    nx: number;
    ny: number;
    vars: Record<string, number>;
  }): Promise<SurfaceResult>;
  integrateNumeric(args: {
    expr: string;
    var: string;
    a: Bound;
    b: Bound;
    vars: Record<string, number>;
  }): Promise<IntegrateResult>;
}

export type { RunOptions };

export interface Runner {
  reset(): void;
  /** `opts.isolated`: run in a blank context that leaves the shared one untouched (see runCell). */
  runCell(source: string, settings: Settings, opts?: RunOptions): Promise<CellOutput>;
  completions(): Completion[];
}

/** Grid points per axis for plot3d surfaces. */
const SURFACE_GRID = 80;

// The imaginary unit lives in nerdamer's (global) parser, so track it at module level too.
let currentUnit = "i";

function setUnit(unit: string) {
  N.classes.instance.Parser.setImaginary(unit);
  currentUnit = unit;
}

/** Jaiden's own commands and names that are not nerdamer functions but must not be reassigned. */
const JAIDEN_NAMES = ["plot", "plot3d", "nintegrate", "inf", "infinity", "Infinity"];
registerFunctionNames(...LINALG_NAMES);
const NON_UNIT_NAMES = new Set(["e", "pi", ...JAIDEN_NAMES.map((n) => n.toLowerCase())]);

let builtinFunctions: Set<string> | null = null;

/** Nerdamer's builtin function names, read from the library at runtime (`nerdamer.functions().system`). */
export function nerdamerFunctions(): Set<string> {
  if (!builtinFunctions) {
    const sys = (N.functions?.().system ?? []) as string[];
    builtinFunctions = new Set(sys);
  }
  return builtinFunctions;
}

/** The settings that decide which names are protected. */
export type ProtectSettings = Pick<Settings, "protectBuiltins" | "protectShortNames" | "protectedNames">;

/**
 * Why `name` cannot be assigned (`name = ...` or `name(x) = ...`), or null if it is free.
 * The unit, the constants and the Jaiden commands are always protected. Nerdamer builtins are
 * protected when `protectBuiltins` is on; single-letter builtins (Fresnel's `C` and `S`) are then
 * allowed as variables unless `protectShortNames` is on. `protectedNames` is the user's own list.
 */
export function protectedNameProblem(name: string, kind: "var" | "func", s: ProtectSettings): string | null {
  if (name === currentUnit) {
    return `No puedes usar '${name}' como nombre: es una constante reservada de Nerdamer (la unidad imaginaria).`;
  }
  if (N.isReserved(name) || name === "e" || name === "pi") {
    return `No puedes usar '${name}' como nombre: es una constante reservada de Nerdamer.`;
  }
  if (JAIDEN_NAMES.includes(name)) {
    return `No puedes usar '${name}' como nombre: es un comando de Jaiden.`;
  }
  if (s.protectBuiltins && nerdamerFunctions().has(name)) {
    const shortVariable = kind === "var" && name.length === 1 && !s.protectShortNames;
    if (!shortVariable) return `No puedes usar '${name}' como nombre: es una función de Nerdamer.`;
  }
  if (s.protectedNames.includes(name)) {
    return `No puedes usar '${name}' como nombre: está en tu lista de nombres protegidos (Ajustes → Nombres protegidos).`;
  }
  return null;
}

// ---------- nerdamer helpers ----------

/** TeX of a nerdamer result. Matrices/sets lack toTeX(), so fall back to the text converter. */
function texOf(r: any): string {
  const text: string = r.text();
  // Empty sets/vectors (solve without solutions) make nerdamer's TeX converter throw.
  if (/^\{\s*\}$/.test(text)) return "\\left\\{\\right\\}";
  if (/^\[\s*\]$/.test(text)) return "\\left[\\right]";
  try {
    if (typeof r.toTeX === "function") return r.toTeX();
    return N.convertToLaTeX(text);
  } catch {
    // Show the plain text rather than losing a result that was computed.
    return `\\texttt{${text.replace(/[\\{}$&#^_%~]/g, (c) => `\\${c}`)}}`;
  }
}

/** TeX of source text as typed (not evaluated). */
function texOfSource(src: string): string {
  try {
    return N.convertToLaTeX(src);
  } catch {
    return texOf(N(src));
  }
}

function userVars(): Record<string, string> {
  return N.getVars("object") as Record<string, string>;
}

function numericValue(src: string): number | null {
  try {
    const r = N(src).evaluate();
    if (r.variables().length > 0) return null;
    // numeric() also turns rationals (1/3) into decimals; text("decimals") keeps them.
    const v = Number(r.numeric().toString());
    return Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

const NINTEGRATE_HINT =
  "Nerdamer no pudo resolver esta integral de forma simbólica. Prueba con nintegrate(expr, x, a, b) para obtener un valor numérico.";

/** Rust errors already come in Spanish: pass them through untranslated. */
async function rust<T>(p: Promise<T>): Promise<T> {
  try {
    return await p;
  } catch (e) {
    throw new UserError(e instanceof Error ? e.message : String(e));
  }
}

/**
 * Adjustable constants of one plot-cell run (RunOptions.params): the values to bind and the names
 * bound so far. Bound names stay symbolic through nerdamer (they are never set as nerdamer
 * variables) and only get their value in the `vars` passed to Rust, so the chart can be sampled
 * again with other values without running the cell.
 */
interface ParamBinding {
  values: Record<string, number>;
  fallback: number;
  found: Set<string>;
}

/** `name` is written as a call in `src` (`g(x)`): an undefined function, not a constant. */
const calledIn = (src: string, name: string) => new RegExp(`(?<![A-Za-z0-9_])${name}\\s*\\(`).test(src);

/**
 * Value of a free symbol for a plot-cell run, or null when it cannot be a constant (no binding,
 * or it is used as a function name). Records the name as found.
 */
function bindParam(pb: ParamBinding | undefined, sym: string, src: string): number | null {
  if (!pb || calledIn(src, sym)) return null;
  const v = pb.values[sym];
  pb.found.add(sym);
  return typeof v === "number" && Number.isFinite(v) ? v : pb.fallback;
}

/**
 * Parse `src` with user vars/functions substituted (except `keep` variables, which are
 * temporarily unbound so that e.g. a user-assigned `x = 3` does not collapse `plot(x^2, x)`).
 * Returns the nerdamer expression, its Rust-ready text, and the numeric values of
 * the other free symbols (plot cells: free symbols without a value are bound from `pb`).
 */
function prepareExpr(src: string, keep: string[], action: string, pb?: ParamBinding) {
  const saved = userVars();
  const hidden = keep.filter((n) => n in saved);
  for (const n of hidden) N.setVar(n, "delete");
  try {
    const r = N(src);
    const text: string = r.text();
    if (/^[[{]/.test(text) || text.startsWith("matrix(")) {
      throw new UserError(`'${src}' no es una expresión escalar y no se puede graficar/integrar.`);
    }
    if (hasUnevaluated(text)) throw new UserError(unevaluatedNote(src, text) ?? NINTEGRATE_HINT);
    if (containsToken(text, currentUnit)) {
      throw new UserError(
        `La expresión tiene valores complejos (contiene ${currentUnit}); no se puede ${action}.`,
      );
    }
    const vars: Record<string, number> = {};
    const known = userVars();
    for (const sym of r.variables() as string[]) {
      if (keep.includes(sym)) continue;
      const v = sym in known ? numericValue(known[sym]) : bindParam(pb, sym, src);
      if (v === null) throw new UserError(`La variable '${sym}' no tiene valor numérico`);
      vars[sym] = v;
    }
    return { r, expr: toRustSyntax(r.toString() as string), latex: texOf(r), vars };
  } finally {
    for (const n of hidden) N.setVar(n, saved[n]);
  }
}

/**
 * A range bound of a plot-cell command: a number, or (`pb`) an expression whose free symbols are
 * bound as constants. Bare names are never bound: a plot cell writes a name bound as `(L)`, so a
 * bare name in a bound position is the variable of the short form (see plotSpec's boundArg).
 * Returns the value and the names it would bind (recorded only once the bound form is chosen).
 */
function boundValue(arg: string, pb: ParamBinding | undefined): { v: number; names: string[] } | null {
  const v = numericValue(arg);
  if (v !== null) return { v, names: [] };
  const s = arg.trim();
  if (!pb || IDENT.test(s)) return null;
  try {
    const free = (N(s).variables() as string[]).filter((n) => !calledIn(s, n));
    const subs: Record<string, string> = {};
    for (const n of free) {
      const val = pb.values[n];
      subs[n] = String(typeof val === "number" && Number.isFinite(val) ? val : pb.fallback);
    }
    const r = N(s, subs).evaluate();
    if (r.variables().length > 0) return null;
    const x = Number(r.text("decimals"));
    return Number.isFinite(x) ? { v: x, names: free } : null;
  } catch {
    return null;
  }
}

/** Free symbols of `text` in order of first appearance (names only seen after expansion go last, sorted). */
export function orderOfAppearance(names: Iterable<string>, text: string): string[] {
  const pos = (n: string) => {
    const m = new RegExp(`(?<![A-Za-z0-9_])${n}(?![A-Za-z0-9_])`).exec(text);
    return m ? m.index : Infinity;
  };
  return [...names].sort((a, b) => pos(a) - pos(b) || (a < b ? -1 : a > b ? 1 : 0));
}

function parseBound(arg: string): { bound: Bound; tex: string } {
  const s = arg.trim();
  const inf = /^([+-]?)\s*(inf|infinity)$/i.exec(s);
  if (inf) {
    const neg = inf[1] === "-";
    return { bound: neg ? "-inf" : "inf", tex: neg ? "-\\infty" : "\\infty" };
  }
  const v = numericValue(s);
  if (v === null) throw new UserError(`El límite '${s}' no es un número.`);
  return { bound: v, tex: texOfSource(s) };
}

// ---------- runner ----------

export function createRunner(backend: RustBackend): Runner {
  // Nerdamer cannot list the definitions of user functions, so keep them to be able to restore them.
  const userFunctions = new Map<string, { params: string[]; rhs: string }>();
  const userVarNames = new Set<string>();

  function reset() {
    N.clearVars();
    N.clearFunctions();
    userFunctions.clear();
    userVarNames.clear();
    if (currentUnit !== "i") setUnit("i");
  }

  /** Why `unit` cannot be the imaginary unit, or null if it is fine. */
  function unitProblem(unit: string): string | null {
    if (typeof unit !== "string" || !UNIT_NAME.test(unit)) {
      return "debe empezar con una letra y contener solo letras, números o guion bajo";
    }
    if (
      NON_UNIT_NAMES.has(unit.toLowerCase()) ||
      nerdamerFunctions().has(unit) ||
      userFunctions.has(unit) ||
      BUILTIN_COMPLETIONS.some((c) => c.label === unit)
    ) {
      return "es un nombre reservado (constante o función)";
    }
    return null;
  }

  /** Apply settings.imaginaryUnit if it changed. Returns notices to show at line 0. */
  function applyUnit(unit: string): OutputItem[] {
    if (unit === currentUnit) return [];
    const problem = unitProblem(unit);
    if (problem) {
      return [
        {
          kind: "error",
          line: 0,
          message: `La unidad imaginaria '${unit}' no es válida: ${problem}. Se sigue usando '${currentUnit}'.`,
        },
      ];
    }
    const notices: OutputItem[] = [];
    // A user variable with the new unit's name would shadow it (nerdamer substitutes it first).
    if (unit in userVars()) {
      N.setVar(unit, "delete");
      userVarNames.delete(unit);
      notices.push({
        kind: "error",
        line: 0,
        message: `La variable '${unit}' se eliminó porque ahora es la unidad imaginaria.`,
      });
    }
    setUnit(unit);
    return notices;
  }

  function runAssign(
    line: number,
    a: NonNullable<ReturnType<typeof parseAssignment>>,
    settings: Settings,
  ): OutputItem {
    const problem = protectedNameProblem(a.name, a.type, settings);
    if (problem) throw new UserError(problem);
    if (a.type === "var") {
      const r = N(a.rhs);
      const text: string = r.text();
      if (/(?<![A-Za-z0-9_])integrate\s*\(/.test(text)) throw new UserError(NINTEGRATE_HINT);
      N.setVar(a.name, r.toString());
      userVarNames.add(a.name);
      return { kind: "assign", line, latex: `${texOfSource(a.name)} = ${texOf(r)}` };
    }
    for (const p of a.params) {
      if (!IDENT.test(p)) throw new UserError(`Parámetro inválido '${p}' en la definición de ${a.name}.`);
    }
    N(a.rhs); // validate syntax early
    N.setFunction(a.name, a.params, a.rhs);
    userFunctions.set(a.name, { params: [...a.params], rhs: a.rhs });
    const head = `${a.name}\\left(${a.params.join(", ")}\\right)`;
    return { kind: "assign", line, latex: `${head} = ${texOfSource(a.rhs)}` };
  }

  /** Bounds `lo, hi` of a range (null if they are not numbers or depend on one of `vars`). */
  function boundsOf(list: string[], vars: string[], pb: ParamBinding | undefined) {
    if (list.some((a) => vars.some((v) => containsToken(a, v)))) return null;
    const out = list.map((a) => boundValue(a, pb));
    return out.every((b) => b !== null) ? (out as { v: number; names: string[] }[]) : null;
  }

  async function runPlot(line: number, inner: string, settings: Settings, pb?: ParamBinding): Promise<OutputItem> {
    const args = splitTopLevel(inner);
    if (args.length === 0 || args[0] === "") throw new UserError("plot necesita al menos una expresión.");
    let variable = "x";
    let xMin = settings.plotXMin;
    let xMax = settings.plotXMax;
    let exprArgs = args;
    const n = args.length;
    const b = n >= 4 && IDENT.test(args[n - 3]) ? boundsOf([args[n - 2], args[n - 1]], [args[n - 3]], pb) : null;
    if (b) {
      variable = args[n - 3];
      [xMin, xMax] = [b[0].v, b[1].v];
      for (const name of b.flatMap((x) => x.names)) pb?.found.add(name);
      exprArgs = args.slice(0, n - 3);
    } else if (n >= 2 && IDENT.test(args[n - 1])) {
      variable = args[n - 1];
      exprArgs = args.slice(0, n - 1);
    }
    if (!(xMin < xMax)) throw new UserError("El rango del gráfico es inválido: el mínimo debe ser menor que el máximo.");

    const prepared = exprArgs.map((arg) => ({ arg, ...prepareExpr(arg, [variable], "graficar", pb) }));
    const vars: Record<string, number> = {};
    for (const p of prepared) Object.assign(vars, p.vars);

    const sampled = await rust(
      Promise.all(
        prepared.map((p) =>
          backend.sampleFunction({
            expr: p.expr,
            var: variable,
            xMin,
            xMax,
            samples: settings.plotSamples,
            vars: p.vars,
          }),
        ),
      ),
    );
    const series: PlotSeries[] = prepared.map((p, i) => ({
      label: p.arg,
      latex: p.latex,
      expr: p.expr,
      xs: sampled[i].xs,
      ys: sampled[i].ys,
    }));
    const item: OutputItem = { kind: "plot", line, variable, xMin, xMax, vars, series };
    if (pb?.found.size) item.params = orderOfAppearance(pb.found, inner);
    return item;
  }

  async function runPlot3D(line: number, inner: string, settings: Settings, pb?: ParamBinding): Promise<OutputItem> {
    const args = splitTopLevel(inner);
    if (args.length === 0 || args[0] === "") throw new UserError("plot3d necesita al menos una expresión.");
    const n = args.length;
    let xVar = "x";
    let yVar = "y";
    let [xMin, xMax, yMin, yMax] = [settings.plotXMin, settings.plotXMax, settings.plotXMin, settings.plotXMax];
    let exprArgs = args;
    const vs = n >= 7 && IDENT.test(args[n - 6]) && IDENT.test(args[n - 3]) ? [args[n - 6], args[n - 3]] : null;
    const bx = vs ? boundsOf([args[n - 5], args[n - 4]], vs, pb) : null;
    const by = vs && bx ? boundsOf([args[n - 2], args[n - 1]], vs, pb) : null;
    if (bx && by) {
      xVar = args[n - 6];
      yVar = args[n - 3];
      [xMin, xMax, yMin, yMax] = [bx[0].v, bx[1].v, by[0].v, by[1].v];
      for (const name of [...bx, ...by].flatMap((x) => x.names)) pb?.found.add(name);
      exprArgs = args.slice(0, n - 6);
    } else if (n >= 3 && IDENT.test(args[n - 1]) && IDENT.test(args[n - 2])) {
      xVar = args[n - 2];
      yVar = args[n - 1];
      exprArgs = args.slice(0, n - 2);
    } else {
      throw new UserError("Uso: plot3d(expr, x, xmin, xmax, y, ymin, ymax) o plot3d(expr, x, y).");
    }
    if (xVar === yVar) throw new UserError("Las dos variables de plot3d deben ser distintas.");
    if (!(xMin < xMax) || !(yMin < yMax)) {
      throw new UserError("El rango del gráfico es inválido: el mínimo debe ser menor que el máximo.");
    }

    const prepared = exprArgs.map((arg) => ({ arg, ...prepareExpr(arg, [xVar, yVar], "graficar", pb) }));
    const vars: Record<string, number> = {};
    for (const p of prepared) Object.assign(vars, p.vars);
    const nx = SURFACE_GRID;
    const ny = SURFACE_GRID;
    const sampled = await rust(
      Promise.all(
        prepared.map((p) =>
          backend.sampleSurface({ expr: p.expr, xVar, yVar, xMin, xMax, yMin, yMax, nx, ny, vars: p.vars }),
        ),
      ),
    );
    const series: SurfaceSeries[] = prepared.map((p, i) => ({
      label: p.arg,
      latex: p.latex,
      expr: p.expr,
      nx,
      ny,
      xs: sampled[i].xs,
      ys: sampled[i].ys,
      zs: sampled[i].zs,
    }));
    const item: OutputItem = { kind: "plot3d", line, xVar, yVar, xMin, xMax, yMin, yMax, vars, series };
    if (pb?.found.size) item.params = orderOfAppearance(pb.found, inner);
    return item;
  }

  async function runNIntegrate(line: number, inner: string): Promise<OutputItem> {
    const args = splitTopLevel(inner);
    if (args.length !== 4) throw new UserError("Uso: nintegrate(expresión, variable, a, b)");
    const [src, variable, aSrc, bSrc] = args;
    if (!IDENT.test(variable)) throw new UserError(`'${variable}' no es un nombre de variable válido.`);
    const a = parseBound(aSrc);
    const b = parseBound(bSrc);
    const { expr, latex, vars } = prepareExpr(src, [variable], "integrar numéricamente");
    const res = await rust(backend.integrateNumeric({ expr, var: variable, a: a.bound, b: b.bound, vars }));
    return {
      kind: "numeric",
      line,
      latex: `\\int_{${a.tex}}^{${b.tex}} ${latex}\\,d ${texOfSource(variable)} \\approx`,
      value: res.value,
      errorEstimate: res.errorEstimate,
    };
  }

  function runExpression(line: number, text: string, settings: Settings): OutputItem[] {
    const r = N(text);
    const exact: string = r.text();
    const item: Extract<OutputItem, { kind: "result" }> = {
      kind: "result",
      line,
      inputLatex: texOfSource(text),
      latex: texOf(r),
      text: r.toString(),
    };
    const note = unevaluatedNote(text, exact);
    if (note) {
      item.note = note;
      return [item];
    }
    if (settings.showDecimal && typeof r.variables === "function" && r.variables().length === 0) {
      try {
        // r.numeric() handles rationals (1/3), radicals and constants (pi) alike.
        const NUM = /^-?\d+(\.\d+)?(e[+-]?\d+)?$/i;
        const dec: string = r.numeric().toString();
        if (!NUM.test(exact) && NUM.test(dec)) item.decimal = formatDecimal(dec, settings.precision);
        else if (containsToken(dec, currentUnit)) {
          const c = formatComplexDecimal(dec, currentUnit, settings.precision);
          if (c !== null && c !== exact.replace(/\s+/g, "")) item.decimal = c;
        }
      } catch {
        /* no decimal form */
      }
    }
    return [item];
  }

  /** Full user state: nerdamer variables and functions plus the runner's own bookkeeping. */
  function snapshotState() {
    return {
      vars: { ...userVars() },
      functions: new Map(userFunctions),
      varNames: new Set(userVarNames),
    };
  }

  function restoreState(s: ReturnType<typeof snapshotState>) {
    N.clearVars();
    N.clearFunctions();
    userFunctions.clear();
    userVarNames.clear();
    for (const [name, value] of Object.entries(s.vars)) N.setVar(name, value);
    for (const [name, def] of s.functions) {
      N.setFunction(name, def.params, def.rhs);
      userFunctions.set(name, def);
    }
    for (const name of s.varNames) userVarNames.add(name);
  }

  async function runCell(source: string, settings: Settings, opts: RunOptions = {}): Promise<CellOutput> {
    const t0 = performance.now();
    const notices = applyUnit(settings.imaginaryUnit);
    if (!opts.isolated) return runLines(source, settings, notices, t0, opts.params);
    // Isolated: run in a blank context and put the shared one back exactly as it was.
    const saved = snapshotState();
    N.clearVars();
    N.clearFunctions();
    userFunctions.clear();
    userVarNames.clear();
    try {
      return await runLines(source, settings, notices, t0, opts.params);
    } finally {
      restoreState(saved);
    }
  }

  /** Shared names: a user function or variable shadows an alias of the same name. */
  const shadowed = (name: string) => userFunctions.has(name) || name in userVars();

  /**
   * Rewrite aliases (`re(z)` → `realpart(z)`) and reject calls to functions that do not exist
   * (see calls.ts). Definitions `f(x) = ...` are checked when f is used, not when defined.
   */
  function prepareLine(raw: string): string {
    const pre = parseAssignment(raw);
    const own = (name: string) => shadowed(name) || (pre?.type === "func" && pre.name === name);
    const text = rewriteAliases(raw, own);
    const a = parseAssignment(text);
    if (a?.type === "func") return text;
    const bad = findUnknownCall(a ? a.rhs : text, callContext);
    if (bad) throw new UserError(unknownFunctionMessage(bad, callContext.knownNames()));
    return text;
  }

  const callContext = {
    isBuiltin: (name: string) => nerdamerFunctions().has(name) || JAIDEN_NAMES.includes(name),
    isVariable: (name: string) => name in userVars() || name === currentUnit || N.isReserved(name),
    userFunction: (name: string) => userFunctions.get(name),
    knownNames: () => [...nerdamerFunctions(), ...userFunctions.keys(), ...BUILTIN_COMPLETIONS.filter((c) => c.type !== "constant").map((c) => c.label)],
  };

  function withUnbound<T>(name: string, fn: () => T): T {
    const saved = userVars();
    if (!(name in saved)) return fn();
    N.setVar(name, "delete");
    const restore = () => N.setVar(name, saved[name]);
    try {
      const r = fn();
      if (r instanceof Promise) return r.finally(restore) as T;
      restore();
      return r;
    } catch (e) {
      restore();
      throw e;
    }
  }

  function fallbackContext(settings: Settings): FallbackContext {
    return {
      integrateNumeric: (args) => backend.integrateNumeric(args),
      unit: currentUnit,
      settings,
      tex: texOf,
      texOfSource,
      withUnbound,
    };
  }

  function runInequality(line: number, q: Inequality, settings: Settings): OutputItem {
    const r = solveInequality(q, currentUnit, { tex: texOfSource, precision: settings.precision });
    const item: OutputItem = { kind: "result", line, inputLatex: "", latex: r.latex, text: r.text };
    if (r.approximate) item.note = "Los extremos con decimales son aproximados: son raíces calculadas numéricamente.";
    return item;
  }

  async function runLines(
    source: string,
    settings: Settings,
    notices: OutputItem[],
    t0: number,
    params?: RunOptions["params"],
  ): Promise<CellOutput> {
    const items: OutputItem[] = notices;
    for (const { line, text: raw } of splitLines(source)) {
      try {
        const text = prepareLine(raw);
        const plotArgs = matchCall(text, "plot");
        const plot3Args = matchCall(text, "plot3d");
        const nintArgs = matchCall(text, "nintegrate");
        const linalg = matchLinalg(text);
        const nested = linalg === null ? mentionsLinalg(text) : null;
        if (nested) {
          throw new UserError(
            `${nested} solo se puede usar como instrucción independiente (una línea con ${nested}(M)), no dentro de otra expresión ni en una asignación.`,
          );
        }
        const assign =
          plotArgs === null && plot3Args === null && nintArgs === null && linalg === null ? parseAssignment(text) : null;
        const pb = params && { values: params.values, fallback: params.fallback, found: new Set<string>() };
        if (plotArgs !== null) items.push(await runPlot(line, plotArgs, settings, pb));
        else if (plot3Args !== null) items.push(await runPlot3D(line, plot3Args, settings, pb));
        else if (nintArgs !== null) items.push(await runNIntegrate(line, nintArgs));
        else if (linalg) items.push(runLinalg(line, linalg.name, linalg.args, settings, currentUnit));
        else if (assign) items.push(runAssign(line, assign, settings));
        else {
          const ineq = matchInequality(text);
          if (ineq) {
            items.push(runInequality(line, ineq, settings));
            continue;
          }
          const fb = await runFallback(line, text, fallbackContext(settings));
          if (fb) items.push(fb);
          else items.push(...runExpression(line, text, settings));
        }
      } catch (e) {
        items.push({ kind: "error", line, message: translateError(e) });
      }
    }
    return { items, durationMs: performance.now() - t0 };
  }

  function completions(): Completion[] {
    const out = [...BUILTIN_COMPLETIONS, { label: currentUnit, type: "constant" as const, detail: "Unidad imaginaria" }];
    for (const name of userFunctions.keys()) out.push({ label: name, type: "function", detail: "Función definida por el usuario" });
    for (const name of userVarNames) out.push({ label: name, type: "variable", detail: "Variable definida por el usuario" });
    return out;
  }

  return { reset, runCell, completions };
}
