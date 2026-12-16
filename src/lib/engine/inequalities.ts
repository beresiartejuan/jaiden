// One-variable inequalities: `solve(x^2-4 > 0, x)`, `(x-1)/(x+2) >= 0`, `abs(x) < 3`, `-1 < 2*x+1 <= 5`.
//
// Method (no numeric search over an unbounded line):
//   1. f = lhs - rhs must be a quotient of polynomials in x with numeric coefficients, possibly
//      with abs(...) of such quotients (not nested).
//   2. Critical points: real roots of every numerator and denominator (square-free part via
//      gcd(P, P'), numeric roots by Aberth's method, exact labels from Nerdamer's solve when it
//      gives them). With abs, the roots of each abs argument split the line into pieces where
//      abs(g) = ±g, and the critical points of every piece are added.
//   3. Sign table: f is evaluated at a test point inside each open interval and at each critical
//      point (poles are always excluded; zeros satisfy only <= and >=).
//   4. Adjacent pieces that hold are merged into intervals and printed as
//      `x < -2 ∨ x > 2`, `-3 < x < 3`, `x ≠ 2`, `x ∈ ℝ` or `∅`.
import nerdamer from "nerdamer";
import { UserError } from "./errors";
import { realPolyRoots } from "./numeric";
import { containsToken, formatDecimal, matchCall, splitTopLevel } from "./parse";

/* eslint-disable @typescript-eslint/no-explicit-any */
const N: any = nerdamer;

export type Op = "<" | "<=" | ">" | ">=";

export interface Inequality {
  /** Sides and the operators between them (a chain `a < b <= c` has three sides). */
  sides: string[];
  ops: Op[];
  /** Variable given in `solve(..., x)`, if any. */
  variable?: string;
}

/** Most polynomial degree handled (number of roots to sort). */
const MAX_DEGREE = 40;

/** Split `text` at top-level comparison operators (<, <=, >, >=). Null if there is none or a lone `=`. */
function splitComparison(text: string): { sides: string[]; ops: Op[] } | null {
  const sides: string[] = [];
  const ops: Op[] = [];
  let depth = 0;
  let cur = "";
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if ("([{".includes(ch)) depth++;
    else if (")]}".includes(ch)) depth--;
    if (depth === 0 && (ch === "<" || ch === ">")) {
      const eq = text[i + 1] === "=";
      sides.push(cur.trim());
      ops.push((ch + (eq ? "=" : "")) as Op);
      cur = "";
      if (eq) i++;
      continue;
    }
    if (depth === 0 && ch === "=") return null; // equation or assignment, not an inequality
    cur += ch;
  }
  sides.push(cur.trim());
  if (ops.length === 0 || sides.some((s) => s === "")) return null;
  return { sides, ops };
}

/** The inequality written in `text` (bare or inside `solve(..., x)`), or null. */
export function matchInequality(text: string): Inequality | null {
  const inner = matchCall(text, "solve");
  if (inner !== null) {
    const args = splitTopLevel(inner);
    if (args.length !== 2 && args.length !== 1) return null;
    const c = splitComparison(args[0]);
    if (!c) return null;
    const variable = args[1]?.trim();
    return variable ? { ...c, variable } : c;
  }
  return splitComparison(text);
}

// ---------- critical points ----------

interface Point {
  x: number;
  /** Exact Nerdamer text, if known. */
  exact?: string;
  pole: boolean;
  zero: boolean;
}

function numericOf(text: string, unit: string): number | null {
  try {
    const r = N(text);
    if (r.variables().length > 0) return null;
    const s: string = r.numeric().toString();
    if (containsToken(s, unit)) return null;
    const v = Number(s);
    return Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

const NOT_RATIONAL =
  "Jaiden solo resuelve inecuaciones con polinomios, cocientes de polinomios y valores absolutos de ellos (una variable, coeficientes numéricos).";

/** Real roots of the polynomial `p` in `v`, with exact labels when Nerdamer's solve gives them. */
function polyRoots(p: string, v: string, unit: string): { x: number; exact?: string }[] {
  let sq = p;
  try {
    sq = N(`simplify((${p})/gcd(${p}, diff(${p}, ${v})))`).toString();
  } catch {
    /* keep p */
  }
  let coeffs: number[];
  try {
    const list: string = N(`coeffs(expand(${sq}), ${v})`).toString();
    const parts = splitTopLevel(list.replace(/^\[|\]$/g, ""));
    coeffs = parts.map((c) => {
      const n = numericOf(c, unit);
      if (n === null) throw new UserError(NOT_RATIONAL);
      return n;
    });
  } catch (e) {
    if (e instanceof UserError) throw e;
    throw new UserError(NOT_RATIONAL);
  }
  if (coeffs.length - 1 > MAX_DEGREE) {
    throw new UserError(`La inecuación tiene un polinomio de grado ${coeffs.length - 1}: demasiadas raíces para estudiar el signo (máximo ${MAX_DEGREE}).`);
  }
  const roots = realPolyRoots(coeffs);
  const exact: { x: number; text: string }[] = [];
  if (coeffs.length - 1 <= 4 && roots.length > 0) {
    try {
      const sol: string = N(`solve(${sq}, ${v})`).toString();
      for (const s of splitTopLevel(sol.replace(/^\{|\}$/g, ""))) {
        if (s === "" || /^-?\d+\.\d+/.test(s) || containsToken(s, unit)) continue;
        const n = numericOf(s, unit);
        if (n !== null) exact.push({ x: n, text: s });
      }
    } catch {
      /* numeric labels */
    }
  }
  return roots.map((x) => {
    const e = exact.find((q) => Math.abs(q.x - x) <= 1e-9 * (1 + Math.abs(x)));
    return e ? { x: e.x, exact: e.text } : { x };
  });
}

/** Denominators of `text` (each top-level term), as polynomial texts. */
function denominators(text: string): string[] {
  const out = new Set<string>();
  const add = (e: any) => {
    try {
      const d: string = e.getDenominator().toString();
      if (d !== "1") out.add(d);
    } catch {
      /* none */
    }
  };
  const r = N(text);
  add(r);
  for (const term of splitTopLevel(r.toString().replace(/([^\^*/(eE])([+-])/g, "$1,$2"))) {
    try {
      add(N(term));
    } catch {
      /* not a term on its own */
    }
  }
  return [...out];
}

/** Critical points of a quotient of polynomials `text` in `v`. */
function rationalPoints(text: string, v: string, unit: string): Point[] {
  if (/(?<![A-Za-z0-9_])[A-Za-z_]\w*\s*\(/.test(N(text).toString().replace(/\babs\(/g, ""))) {
    throw new UserError(NOT_RATIONAL);
  }
  const sim = N(`simplify(${text})`);
  const pts: Point[] = [];
  for (const r of polyRoots(sim.getNumerator().toString(), v, unit)) pts.push({ ...r, pole: false, zero: true });
  const dens = new Set([sim.getDenominator().toString(), ...denominators(text)]);
  for (const d of dens) {
    if (d === "1") continue;
    for (const r of polyRoots(d, v, unit)) pts.push({ ...r, pole: true, zero: false });
  }
  return pts;
}

/** Top-level `abs(...)` arguments of `text`. */
function absArgs(text: string): string[] {
  const out: string[] = [];
  const re = /(?<![A-Za-z0-9_])abs\s*\(/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const open = m.index + m[0].length - 1;
    let depth = 0;
    let close = -1;
    for (let i = open; i < text.length; i++) {
      if (text[i] === "(") depth++;
      else if (text[i] === ")" && --depth === 0) {
        close = i;
        break;
      }
    }
    if (close < 0) break;
    out.push(text.slice(open + 1, close));
    re.lastIndex = close + 1;
  }
  return out;
}

function mergePoints(pts: Point[]): Point[] {
  const sorted = [...pts].sort((a, b) => a.x - b.x);
  const out: Point[] = [];
  for (const p of sorted) {
    const q = out[out.length - 1];
    if (q && Math.abs(q.x - p.x) <= 1e-9 * (1 + Math.abs(p.x))) {
      q.pole ||= p.pole;
      q.zero ||= p.zero;
      q.exact ??= p.exact;
    } else out.push({ ...p });
  }
  return out;
}

/** All critical points of f (with abs pieces). */
function criticalPoints(f: string, v: string, unit: string): Point[] {
  const args = absArgs(f);
  if (args.length === 0) return mergePoints(rationalPoints(f, v, unit));
  if (args.some((a) => /(?<![A-Za-z0-9_])abs\s*\(/.test(a))) throw new UserError(NOT_RATIONAL);
  // Breakpoints where some abs argument changes sign.
  const breaks: Point[] = [];
  for (const a of args) {
    for (const p of rationalPoints(a, v, unit)) breaks.push({ ...p, zero: false });
  }
  const bs = mergePoints(breaks);
  const all: Point[] = [...bs];
  const edges = [-Infinity, ...bs.map((b) => b.x), Infinity];
  for (let i = 0; i + 1 < edges.length; i++) {
    const t = testPoint(edges[i], edges[i + 1]);
    let piece = f;
    for (const a of args) {
      const fa = N(a).buildFunction([v]);
      const s = Math.sign(fa(t)) || 1;
      piece = piece.split(`abs(${a})`).join(`(${s})*(${a})`);
    }
    for (const p of rationalPoints(piece, v, unit)) {
      if (p.x > edges[i] && p.x < edges[i + 1]) all.push(p);
    }
  }
  return mergePoints(all);
}

function testPoint(lo: number, hi: number): number {
  if (lo === -Infinity && hi === Infinity) return 0.5;
  if (lo === -Infinity) return hi - Math.max(1, Math.abs(hi));
  if (hi === Infinity) return lo + Math.max(1, Math.abs(lo));
  return (lo + hi) / 2;
}

// ---------- solving ----------

/** A solution set as a union of intervals. */
interface Interval {
  lo: Point | null; // null = -∞
  hi: Point | null; // null = +∞
  loClosed: boolean;
  hiClosed: boolean;
}

function holds(op: Op, s: number): boolean {
  if (op === "<") return s < 0;
  if (op === "<=") return s <= 0;
  if (op === ">") return s > 0;
  return s >= 0;
}

/** Solution set of `f op 0`. */
function solveOne(f: string, op: Op, v: string, unit: string): Interval[] {
  const pts = criticalPoints(f, v, unit);
  const fn = N(f).buildFunction([v]);
  const sgn = (x: number) => {
    const y = fn(x);
    return typeof y === "number" && Number.isFinite(y) ? Math.sign(y) : NaN;
  };
  // Segments: open interval, point, open interval, ..., open interval.
  const okInterval: boolean[] = [];
  const edges = [-Infinity, ...pts.map((p) => p.x), Infinity];
  for (let i = 0; i + 1 < edges.length; i++) {
    const s = sgn(testPoint(edges[i], edges[i + 1]));
    okInterval.push(!Number.isNaN(s) && holds(op, s));
  }
  const okPoint = pts.map((p) => {
    if (p.pole) return false;
    if (p.zero) return op === "<=" || op === ">=";
    const s = sgn(p.x);
    return !Number.isNaN(s) && holds(op, Math.abs(fn(p.x)) < 1e-12 ? 0 : s);
  });
  // Segments in order: interval 0, point 0, interval 1, ..., interval n. Runs of segments that
  // hold become intervals.
  const ok: boolean[] = [];
  for (let i = 0; i < okInterval.length; i++) {
    ok.push(okInterval[i]);
    if (i < okPoint.length) ok.push(okPoint[i]);
  }
  const out: Interval[] = [];
  for (let s = 0; s < ok.length; s++) {
    if (!ok[s]) continue;
    let e = s;
    while (e + 1 < ok.length && ok[e + 1]) e++;
    // Even index = interval i = s/2 (bounded by pts[i-1], pts[i]); odd = point (s-1)/2.
    const lo = s % 2 === 1 ? pts[(s - 1) / 2] : s === 0 ? null : pts[s / 2 - 1];
    const hi = e % 2 === 1 ? pts[(e - 1) / 2] : e / 2 < pts.length ? pts[e / 2] : null;
    out.push({ lo, hi, loClosed: s % 2 === 1, hiClosed: e % 2 === 1 });
    s = e;
  }
  return out;
}

const key = (p: Point | null, end: -1 | 1) => (p ? p.x : end * Infinity);

/** Intersection of two unions of intervals. */
function intersect(a: Interval[], b: Interval[]): Interval[] {
  const out: Interval[] = [];
  for (const p of a) {
    for (const q of b) {
      const lo = key(p.lo, -1) > key(q.lo, -1) ? p : key(p.lo, -1) < key(q.lo, -1) ? q : null;
      const hi = key(p.hi, 1) < key(q.hi, 1) ? p : key(p.hi, 1) > key(q.hi, 1) ? q : null;
      const loP = lo ? lo.lo : p.lo;
      const loC = lo ? lo.loClosed : p.loClosed && q.loClosed;
      const hiP = hi ? hi.hi : p.hi;
      const hiC = hi ? hi.hiClosed : p.hiClosed && q.hiClosed;
      const l = key(loP, -1);
      const h = key(hiP, 1);
      if (l < h || (l === h && loC && hiC)) out.push({ lo: loP, hi: hiP, loClosed: loC, hiClosed: hiC });
    }
  }
  return out;
}

// ---------- output ----------

export interface InequalityResult {
  latex: string;
  text: string;
  /** Some endpoint is a numeric (not exact) root. */
  approximate: boolean;
}

interface Fmt {
  tex: (src: string) => string;
  precision: number;
}

function label(p: Point, fmt: Fmt): { tex: string; text: string } {
  if (p.exact !== undefined) return { tex: fmt.tex(p.exact), text: p.exact };
  const d = formatDecimal(String(p.x), fmt.precision);
  return { tex: d, text: d };
}

function formatSet(set: Interval[], v: string, vTex: string, fmt: Fmt): { latex: string; text: string } {
  if (set.length === 0) return { latex: "\\varnothing", text: "∅" };
  if (set.length === 1 && !set[0].lo && !set[0].hi) return { latex: `${vTex} \\in \\mathbb{R}`, text: `${v} ∈ ℝ` };
  // ℝ minus some points: x ≠ a ∧ x ≠ b.
  const gaps = set.slice(1).every((s, i) => set[i].hi && s.lo && set[i].hi === s.lo && !set[i].hiClosed && !s.loClosed);
  if (!set[0].lo && !set[set.length - 1].hi && gaps) {
    const ls = set.slice(1).map((s) => label(s.lo!, fmt));
    return {
      latex: ls.map((l) => `${vTex} \\neq ${l.tex}`).join(" \\land "),
      text: ls.map((l) => `${v} ≠ ${l.text}`).join(" ∧ "),
    };
  }
  const parts = set.map((s) => {
    const lo = s.lo && label(s.lo, fmt);
    const hi = s.hi && label(s.hi, fmt);
    if (lo && hi && s.lo === s.hi) return { latex: `${vTex} = ${lo.tex}`, text: `${v} = ${lo.text}` };
    if (!lo && hi) return { latex: `${vTex} ${s.hiClosed ? "\\le" : "<"} ${hi.tex}`, text: `${v} ${s.hiClosed ? "≤" : "<"} ${hi.text}` };
    if (lo && !hi) return { latex: `${vTex} ${s.loClosed ? "\\ge" : ">"} ${lo.tex}`, text: `${v} ${s.loClosed ? "≥" : ">"} ${lo.text}` };
    const a = s.loClosed ? "\\le" : "<";
    const b = s.hiClosed ? "\\le" : "<";
    return {
      latex: `${lo!.tex} ${a} ${vTex} ${b} ${hi!.tex}`,
      text: `${lo!.text} ${s.loClosed ? "≤" : "<"} ${v} ${s.hiClosed ? "≤" : "<"} ${hi!.text}`,
    };
  });
  return { latex: parts.map((p) => p.latex).join(" \\lor "), text: parts.map((p) => p.text).join(" ∨ ") };
}

const OP_TEX: Record<Op, string> = { "<": "<", "<=": "\\le", ">": ">", ">=": "\\ge" };

/** A comparison without variables (`3 > 2`): true or false. */
function compareNumbers(q: Inequality, fs: any[], unit: string, fmt: Fmt): InequalityResult {
  const ok = fs.every((f, i) => {
    const d = numericOf(f.toString(), unit);
    if (d === null) throw new UserError("No se pudo comparar: alguno de los lados no es un número real.");
    return holds(q.ops[i], d);
  });
  const inputTex = q.sides.map((s, i) => fmt.tex(s) + (i < q.ops.length ? ` ${OP_TEX[q.ops[i]]} ` : "")).join("");
  return { latex: `${inputTex} \\text{ es ${ok ? "verdadero" : "falso"}}`, text: ok ? "verdadero" : "falso", approximate: false };
}

/** Solve the inequality. `tex` renders source text as LaTeX; `unit` is the imaginary unit. */
export function solveInequality(q: Inequality, unit: string, fmt: Fmt): InequalityResult {
  const fs = q.ops.map((_, i) => N(`(${q.sides[i]})-(${q.sides[i + 1]})`));
  const vars = new Set<string>();
  for (const f of fs) for (const s of f.variables() as string[]) vars.add(s);
  if (fs.some((f) => containsToken(f.toString(), unit))) {
    throw new UserError(`La inecuación tiene valores complejos (contiene ${unit}): solo se comparan números reales.`);
  }
  let v = q.variable;
  if (v !== undefined) {
    if (!/^[A-Za-z_]\w*$/.test(v)) throw new UserError(`'${v}' no es un nombre de variable válido.`);
    const extra = [...vars].filter((s) => s !== v);
    if (extra.length > 0) {
      throw new UserError(
        `La inecuación tiene otros símbolos además de ${v} (${extra.join(", ")}): Jaiden solo resuelve inecuaciones de una variable con coeficientes numéricos. Asígnales un valor antes.`,
      );
    }
  } else {
    if (vars.size > 1) {
      throw new UserError(`La inecuación tiene varias variables (${[...vars].join(", ")}): Jaiden solo resuelve inecuaciones de una variable.`);
    }
    if (vars.size === 0) return compareNumbers(q, fs, unit, fmt);
    v = [...vars][0];
  }
  let set: Interval[] | null = null;
  for (let i = 0; i < fs.length; i++) {
    const s = solveOne(fs[i].toString(), q.ops[i], v, unit);
    set = set === null ? s : intersect(set, s);
  }
  const vTex = fmt.tex(v);
  const sol = formatSet(set ?? [], v, vTex, fmt);
  const inputTex = q.sides.map((s, i) => fmt.tex(s) + (i < q.ops.length ? ` ${OP_TEX[q.ops[i]]} ` : "")).join("");
  const approximate = (set ?? []).some((s) => (s.lo && s.lo.exact === undefined) || (s.hi && s.hi.exact === undefined));
  return { latex: `${inputTex} \\iff ${sol.latex}`, text: sol.text, approximate };
}
