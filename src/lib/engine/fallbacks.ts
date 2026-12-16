// Numeric complements for definite integrals, limits and infinite sums.
//
// They act only where Nerdamer fails: when it leaves the call unevaluated, answers with a bare
// decimal, or gives a value that a numeric check contradicts. Every numeric value is shown with
// `≈` and a note that says it is approximate.
//
//   defint(f, x, a, b)  Nerdamer 2.1 integrates numerically and leaves infinite bounds
//                       unevaluated. Jaiden first tries the exact value F(b) - F(a) from
//                       integrate(f, x) (limits at ±∞ and at singular endpoints) and keeps it
//                       only if it matches a numeric value. Otherwise it shows the numeric value
//                       (Rust, the same integrator as nintegrate). A pole inside the interval
//                       where the integral diverges is an error (Nerdamer would answer e.g. 0
//                       for 1/x on [-1, 1]).
//   limit(f, x, a)      f is evaluated ever closer to a (or at growing |x|). If the values settle
//                       on a number that contradicts Nerdamer's answer, the numeric estimate
//                       replaces it; an unevaluated limit gets the estimate when it is stable.
//                       With other free symbols, the check uses sample values and only rejects
//                       a contradicted answer (no estimate).
//   sum(f, k, a, ∞)     Unevaluated infinite sums get an accelerated numeric estimate when the
//                       partial sums clearly converge.
import nerdamer from "nerdamer";
import type { Bound, IntegrateResult } from "../api";
import type { OutputItem, Settings } from "../types";
import { UserError } from "./errors";
import { estimateLimit, estimateSeries, pointsToInfinity, pointsToward, type Trend } from "./numeric";
import { IDENT, containsToken, formatDecimal, matchCall, splitTopLevel, toRustSyntax } from "./parse";

/* eslint-disable @typescript-eslint/no-explicit-any */
const N: any = nerdamer;

export interface FallbackContext {
  integrateNumeric(args: { expr: string; var: string; a: Bound; b: Bound; vars: Record<string, number> }): Promise<IntegrateResult>;
  unit: string;
  settings: Settings;
  tex(r: any): string;
  texOfSource(src: string): string;
  /** Evaluate `src` with `name` temporarily unbound (a user variable must not collapse the bound variable). */
  withUnbound<T>(name: string, fn: () => T): T;
}

type ResultItem = Extract<OutputItem, { kind: "result" }>;

const INF = /^([+-]?)\s*(inf|infinity)$/i;

/** ±Infinity or the numeric value of a constant expression, or null. */
function pointValue(src: string, unit: string): number | null {
  const m = INF.exec(src.trim());
  if (m) return m[1] === "-" ? -Infinity : Infinity;
  return realValue(src, unit);
}

function realValue(src: string, unit: string): number | null {
  try {
    const t = src.replace(/\s+/g, "");
    if (t === "Inf" || t === "Infinity") return Infinity;
    if (t === "-Inf" || t === "-Infinity") return -Infinity;
    const r = N(src);
    if (r.variables().length > 0) return null;
    // numeric() turns rationals into decimals too (text("decimals") keeps 1/3 as is).
    const s: string = r.numeric().toString();
    if (containsToken(s, unit)) return null;
    const v = Number(s);
    return Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

const isDecimalText = (s: string) => /^-?\d+\.\d+(e[+-]?\d+)?$/i.test(s.trim());
const close = (a: number, b: number, tol: number) =>
  a === b || (Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tol * (1 + Math.abs(b)));

function fmtValue(v: number, settings: Settings, spread = 0): string {
  if (v === Infinity) return "\\infty";
  if (v === -Infinity) return "-\\infty";
  // A value below the estimate's resolution is 0.
  if (spread > 0 && Math.abs(v) <= 10 * spread) return "0";
  // Show only the digits the estimate supports.
  const digits = spread > 0 ? Math.max(3, Math.min(settings.precision, Math.floor(-Math.log10(spread)) - 1)) : settings.precision;
  return formatDecimal(String(v), digits);
}

function approxItem(line: number, lhsTex: string, value: number, settings: Settings, note: string, spread = 0): ResultItem {
  const shown = fmtValue(value, settings, spread);
  const text = shown === "\\infty" ? "Infinity" : shown === "-\\infty" ? "-Infinity" : shown;
  return { kind: "result", line, inputLatex: "", latex: `${lhsTex} \\approx ${shown}`, text, note };
}

function freeSymbols(expr: any, except: string): string[] {
  return (expr.variables() as string[]).filter((s) => s !== except);
}

// ---------- defint ----------

type RustOutcome = { ok: IntegrateResult } | { diverges: string } | { unsupported: true };

const NON_FINITE_AT = /no es finita en x = (-?[\d.e+-]+)/i;

async function rustIntegral(ctx: FallbackContext, expr: string, v: string, a: Bound, b: Bound): Promise<RustOutcome> {
  const call = async (lo: Bound, hi: Bound): Promise<{ ok?: IntegrateResult; error: string }> => {
    try {
      return { ok: await ctx.integrateNumeric({ expr, var: v, a: lo, b: hi, vars: {} }), error: "" };
    } catch (e) {
      return { error: e instanceof Error ? e.message : String(e) };
    }
  };
  const r = await call(a, b);
  if (r.ok) return { ok: r.ok };
  // With an infinite bound Rust integrates a transformed variable, and a slowly converging
  // oscillatory integral (sin(x)/x) also fails: no verdict there.
  if (typeof a !== "number" || typeof b !== "number") return { unsupported: true };
  if (!/no converge|no es finita|no está definida/i.test(r.error)) return { unsupported: true };
  // A non-finite value at an interior point may be removable (sin(x)/x at 0): split there.
  const m = NON_FINITE_AT.exec(r.error);
  const c = m ? Number(m[1]) : NaN;
  const lo = typeof a === "number" ? a : a === "inf" ? Infinity : -Infinity;
  const hi = typeof b === "number" ? b : b === "inf" ? Infinity : -Infinity;
  if (Number.isFinite(c) && c > Math.min(lo, hi) && c < Math.max(lo, hi)) {
    const [r1, r2] = [await call(a, c), await call(c, b)];
    if (r1.ok && r2.ok) {
      return { ok: { value: r1.ok.value + r2.ok.value, errorEstimate: r1.ok.errorEstimate + r2.ok.errorEstimate } };
    }
    return { diverges: `el integrando no es finito en x = ${Number(c.toPrecision(10))}, dentro del intervalo` };
  }
  return { diverges: "" };
}

/** F(bound) for an antiderivative F, with a one-sided limit if F is not defined there. */
function antiderivativeAt(F: string, v: string, src: string, value: number, side: "left" | "right", unit: string): string | null {
  if (!Number.isFinite(value)) {
    const r = N(`limit(${F}, ${v}, ${value > 0 ? "Infinity" : "-Infinity"})`).toString();
    return /limit\(/.test(r) ? null : r;
  }
  try {
    const r = N(F, { [v]: `(${src})` }).toString();
    if (realValue(r, unit) !== null) return r;
  } catch {
    /* try the limit */
  }
  try {
    const r = N(`limit(${F}, ${v}, ${src}, ${side})`).toString();
    return /limit\(/.test(r) ? null : r;
  } catch {
    return null;
  }
}

/** Exact value of the definite integral via an antiderivative, or null. */
function exactDefint(f: string, v: string, a: { src: string; v: number }, b: { src: string; v: number }, unit: string): any | null {
  try {
    const F: string = N(`integrate(${f}, ${v})`).toString();
    if (/integrate\(/.test(F)) return null;
    const Fb = antiderivativeAt(F, v, b.src, b.v, "left", unit);
    const Fa = antiderivativeAt(F, v, a.src, a.v, "right", unit);
    if (Fa === null || Fb === null) return null;
    const diff = N(`(${Fb})-(${Fa})`);
    let best = diff;
    try {
      const s = N(`simplify(${diff.toString()})`);
      if (s.toString().length < diff.toString().length) best = s;
    } catch {
      /* keep diff */
    }
    const t: string = best.toString();
    // Decimals mean Nerdamer fell back to numbers somewhere: not an exact form.
    return containsToken(t, unit) || /\d\.\d/.test(t) ? null : best;
  } catch {
    return null;
  }
}

async function runDefint(line: number, text: string, inner: string, ctx: FallbackContext): Promise<ResultItem | null> {
  const args = splitTopLevel(inner);
  if (args.length !== 4 || !IDENT.test(args[1])) return null;
  const [fSrc, v, aSrc, bSrc] = args;
  const a = pointValue(aSrc, ctx.unit);
  const b = pointValue(bSrc, ctx.unit);
  if (a === null || b === null) return null;
  return ctx.withUnbound(v, async () => {
    const fx = N(fSrc);
    if (freeSymbols(fx, v).length > 0 || containsToken(fx.toString(), ctx.unit)) return null;
    const f: string = fx.toString();
    let nerd: any = null;
    try {
      nerd = N(text);
    } catch {
      /* numeric path below */
    }
    const nerdText: string | null = nerd ? nerd.toString() : null;
    const unevaluated = nerdText === null || /defint\(/.test(nerdText);
    const nerdValue = unevaluated ? null : realValue(nerdText!, ctx.unit);
    // Nerdamer's answer is exact only if it is not a bare decimal (it integrates numerically).
    if (!unevaluated && nerdText !== null && !isDecimalText(nerdText) && nerdValue === null) return null;

    const bound = (x: number): Bound => (x === Infinity ? "inf" : x === -Infinity ? "-inf" : x);
    const rust = await rustIntegral(ctx, toRustSyntax(f), v, bound(a), bound(b));
    const inputLatex = ctx.texOfSource(text);
    if ("diverges" in rust) {
      const why = rust.diverges ? `: ${rust.diverges}` : "";
      const nerdSays = nerdValue !== null ? ` Nerdamer da ${nerdText}, pero no es un valor válido (como mucho, un valor principal).` : "";
      throw new UserError(`La integral no converge${why}.${nerdSays}`);
    }
    const reference = nerdValue ?? ("ok" in rust ? rust.ok.value : null);

    const exact = exactDefint(f, v, { src: aSrc, v: a }, { src: bSrc, v: b }, ctx.unit);
    if (exact) {
      const ev = realValue(exact.toString(), ctx.unit);
      if (reference !== null && ev !== null && close(ev, reference, 1e-7)) {
        const item: ResultItem = { kind: "result", line, inputLatex, latex: ctx.tex(exact), text: exact.toString() };
        if (ctx.settings.showDecimal && !/^-?\d+$/.test(exact.toString())) {
          item.decimal = formatDecimal(String(ev), ctx.settings.precision);
        }
        return item;
      }
      const inf = exact.toString();
      if (reference === null && (inf === "Inf" || inf === "-Inf")) {
        throw new UserError(`La integral diverge: vale ${inf === "Inf" ? "+∞" : "−∞"}.`);
      }
    }
    if (nerdValue !== null) {
      return {
        kind: "result",
        line,
        inputLatex: "",
        latex: `${inputLatex} \\approx ${fmtValue(nerdValue, ctx.settings)}`,
        text: nerdText!,
        note: "Valor aproximado: Nerdamer calcula defint de forma numérica y no se encontró una forma exacta.",
      };
    }
    if ("ok" in rust) {
      return approxItem(
        line,
        inputLatex,
        rust.ok.value,
        ctx.settings,
        `Valor aproximado (integración numérica, error estimado ± ${rust.ok.errorEstimate.toExponential(1)}): Nerdamer no pudo calcular esta integral de forma exacta.`,
      );
    }
    return null;
  });
}

// ---------- limit ----------

function trendOfSides(f: (x: number) => number, a: number, dir: string): { both: Trend; left?: Trend; right?: Trend } {
  if (!Number.isFinite(a)) return { both: estimateLimit(f, pointsToInfinity(a > 0 ? 1 : -1)) };
  const right = dir === "left" ? undefined : estimateLimit(f, pointsToward(a, 1));
  const left = dir === "right" ? undefined : estimateLimit(f, pointsToward(a, -1));
  if (!left) return { both: right!, right };
  if (!right) return { both: left, left };
  if (left.kind === "finite" && right.kind === "finite") {
    return close(left.value, right.value, 1e-5)
      ? { both: { kind: "finite", value: right.value, spread: Math.max(left.spread, right.spread, Math.abs(left.value - right.value)) }, left, right }
      : { both: { kind: "unclear" }, left, right };
  }
  if (left.kind === "inf" && right.kind === "inf" && left.sign === right.sign) return { both: left, left, right };
  return { both: { kind: "unclear" }, left, right };
}

function describe(t: Trend | undefined, settings: Settings): string | null {
  if (!t || t.kind === "unclear") return null;
  if (t.kind === "inf") return t.sign > 0 ? "+∞" : "−∞";
  return fmtValue(t.value, settings, t.spread);
}

/** Both one-sided limits are known and clearly different. */
function sidesDiffer(l?: Trend, r?: Trend): boolean {
  if (!l || !r || l.kind === "unclear" || r.kind === "unclear") return false;
  if (l.kind === "inf" && r.kind === "inf") return l.sign !== r.sign;
  if (l.kind === "finite" && r.kind === "finite") return !close(l.value, r.value, 1e-4);
  return true;
}

const value = (t: Trend): number | null => (t.kind === "finite" ? t.value : t.kind === "inf" ? t.sign * Infinity : null);

async function runLimit(line: number, text: string, inner: string, ctx: FallbackContext): Promise<ResultItem | null> {
  const args = splitTopLevel(inner);
  if (args.length < 3 || args.length > 4 || !IDENT.test(args[1])) return null;
  const [fSrc, v, pSrc] = args;
  const dir = (args[3] ?? "both").trim();
  if (!["both", "left", "right"].includes(dir)) return null;
  const a = pointValue(pSrc, ctx.unit);
  if (a === null) return null;
  return ctx.withUnbound(v, () => {
    const fx = N(fSrc);
    const params = freeSymbols(fx, v);
    let fn: (...xs: number[]) => number;
    try {
      fn = fx.buildFunction([v, ...params]);
    } catch {
      return null;
    }
    const r = N(text);
    const rText: string = r.toString();
    const unevaluated = /limit\(/.test(rText);
    const lhsTex = ctx.texOfSource(text);

    if (params.length > 0) {
      if (unevaluated) return null;
      // Check with sample values of the parameters; only reject a contradicted answer.
      const samples = [params.map((_, i) => 0.7 + 0.37 * i), params.map((_, i) => 1.3 + 0.21 * i)];
      const contradictions: string[] = [];
      for (const vals of samples) {
        const t = trendOfSides((x) => fn(x, ...vals), a, dir).both;
        const subs = Object.fromEntries(params.map((p, i) => [p, String(vals[i])]));
        let rv: number | null;
        try {
          rv = realValue(N(rText, subs).toString(), ctx.unit);
        } catch {
          rv = null;
        }
        if (t.kind !== "finite" || rv === null) return null;
        if (close(rv, t.value, 1e-4)) return null;
        contradictions.push(`${params.map((p, i) => `${p} = ${vals[i]}`).join(", ")}: ≈ ${fmtValue(t.value, ctx.settings, t.spread)}`);
      }
      throw new UserError(
        `Nerdamer da ${rText} para este límite, pero la comprobación numérica no concuerda (${contradictions.join("; ")}). Jaiden no puede calcularlo de forma exacta: prueba dando valores a ${params.join(", ")}.`,
      );
    }

    const sides = trendOfSides(fn, a, dir);
    const est = sides.both;
    if (unevaluated) {
      if (est.kind === "finite" || est.kind === "inf") {
        return approxItem(
          line,
          lhsTex,
          value(est)!,
          ctx.settings,
          "Valor aproximado (estimación numérica): Nerdamer no pudo calcular este límite de forma exacta; Jaiden evaluó la función cada vez más cerca del punto.",
          est.kind === "finite" ? est.spread : 0,
        );
      }
      const l = describe(sides.left, ctx.settings);
      const rr = describe(sides.right, ctx.settings);
      if (sidesDiffer(sides.left, sides.right)) {
        return {
          kind: "result",
          line,
          inputLatex: lhsTex,
          latex: ctx.tex(r),
          text: rText,
          note: `El límite no existe: los límites laterales son distintos (por la izquierda ${l}, por la derecha ${rr}, según una estimación numérica).`,
        };
      }
      return null;
    }
    const nv = realValue(rText, ctx.unit);
    const l = describe(sides.left, ctx.settings);
    const rr = describe(sides.right, ctx.settings);
    if (nv !== null && sidesDiffer(sides.left, sides.right)) {
      return {
        kind: "result",
        line,
        inputLatex: lhsTex,
        latex: "\\text{no existe}",
        text: "no existe",
        note: `Nerdamer da ${rText}, pero los límites laterales son distintos (por la izquierda ${l}, por la derecha ${rr}, según una estimación numérica): el límite no existe.`,
      };
    }
    if (nv === null || est.kind !== "finite") return null;
    if (close(nv, est.value, 1e-4)) return null;
    return approxItem(
      line,
      lhsTex,
      est.value,
      ctx.settings,
      `Valor aproximado (estimación numérica). Nerdamer da ${rText === "Inf" ? "∞" : rText === "-Inf" ? "−∞" : rText}, pero al evaluar la función cerca del punto los valores se acercan a ${fmtValue(est.value, ctx.settings, est.spread)}, así que ese resultado no es fiable.`,
      est.spread,
    );
  });
}

// ---------- sum ----------

async function runSum(line: number, text: string, inner: string, ctx: FallbackContext): Promise<ResultItem | null> {
  const args = splitTopLevel(inner);
  if (args.length !== 4 || !IDENT.test(args[1])) return null;
  const [fSrc, k, loSrc, hiSrc] = args;
  const lo = pointValue(loSrc, ctx.unit);
  const hi = pointValue(hiSrc, ctx.unit);
  if (lo === null || hi !== Infinity || !Number.isInteger(lo)) return null;
  return ctx.withUnbound(k, () => {
    const r = N(text);
    if (!/sum\(/.test(r.toString())) return null;
    const fx = N(fSrc);
    if (freeSymbols(fx, k).length > 0) return null;
    let fn: (k: number) => number;
    try {
      fn = fx.buildFunction([k]);
    } catch {
      return null;
    }
    const est = estimateSeries(fn, lo);
    if (!est) return null;
    return approxItem(
      line,
      ctx.texOfSource(text),
      est.value,
      ctx.settings,
      "Valor aproximado (estimación numérica): Nerdamer no pudo calcular esta suma de forma exacta; Jaiden sumó muchos términos y extrapoló.",
      Math.max(est.spread, 1e-12),
    );
  });
}

/**
 * Numeric complement for a whole-line `defint`, `limit` or `sum` call, or null to let the
 * normal path (Nerdamer plus its notes) handle the line.
 */
export async function runFallback(line: number, text: string, ctx: FallbackContext): Promise<ResultItem | null> {
  const d = matchCall(text, "defint");
  if (d !== null) return runDefint(line, text, d, ctx);
  const l = matchCall(text, "limit");
  if (l !== null) return runLimit(line, text, l, ctx);
  const s = matchCall(text, "sum");
  if (s !== null) return runSum(line, text, s, ctx);
  return null;
}
