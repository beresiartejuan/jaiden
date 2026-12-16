// Linear algebra that Nerdamer lacks: charpoly, eigenvalues, eigenvectors.
//
// Exact route (always tried first, n <= EXACT_MAX): characteristic polynomial det(λI - M) with
// Nerdamer, roots with `solve`, multiplicities from derivatives, eigenvectors from an exact
// Gauss-Jordan elimination. Results are only used when they verify (roots are roots, the
// multiplicities add up to n, M·v = λ·v). Otherwise, if the matrix is numeric, the QR algorithm
// of ml-matrix gives approximate (possibly complex) eigenvalues and a complex null-space routine
// gives normalized approximate eigenvectors, always flagged with a note.
//
// nerdamer keeps its state in module globals, so this module shares the runner's instance.
import nerdamer from "nerdamer";
import { EigenvalueDecomposition, Matrix } from "ml-matrix";
import type { OutputItem, Settings } from "../types";
import { UserError } from "./errors";
import { IDENT, containsToken, formatDecimal, matchCall, splitTopLevel } from "./parse";

/* eslint-disable @typescript-eslint/no-explicit-any */
const N: any = nerdamer;

/** Function names added by this module (for the unknown-function detection and completions). */
export const LINALG_NAMES = ["charpoly", "eigenvalues", "eigenvectors"] as const;
type LinalgName = (typeof LINALG_NAMES)[number];

/** Largest dimension for which the exact route is attempted. */
const EXACT_MAX = 8;
/** Longest root (as text) still considered a readable exact result when a numeric fallback exists. */
const MAX_EXACT_ROOT_LEN = 90;
/** Longest eigenvector entry (as text) still shown exactly for a numeric matrix. */
const MAX_EXACT_VEC_LEN = 50;

/** Name and raw arguments if `text` is a whole-line call to one of the linalg functions. */
export function matchLinalg(text: string): { name: LinalgName; args: string } | null {
  for (const name of LINALG_NAMES) {
    const args = matchCall(text, name);
    if (args !== null) return { name, args };
  }
  return null;
}

/** True if `text` calls a linalg function anywhere (used to reject nested/assigned calls). */
export function mentionsLinalg(text: string): LinalgName | null {
  for (const name of LINALG_NAMES) {
    if (new RegExp(`(?<![A-Za-z0-9_])${name}\\s*\\(`).test(text)) return name;
  }
  return null;
}

// ---------- parsing the matrix argument ----------

interface Mat {
  /** Entries as nerdamer text. */
  rows: string[][];
  n: number;
  /** Free symbols of the matrix. */
  vars: string[];
}

function entryText(e: any): string {
  return typeof e === "object" && e !== null && typeof e.text === "function" ? e.text() : String(e);
}

function parseMatrix(arg: string, fname: string): Mat {
  const usage = `${fname}(matrix([2,1],[1,2]))`;
  if (arg.trim() === "") throw new UserError(`${fname} necesita una matriz cuadrada, p. ej. ${usage}.`);
  const r = N(arg);
  const els: any[] | undefined = r.elements;
  if (!Array.isArray(els) && typeof els !== "object") {
    throw new UserError(`${fname} necesita una matriz cuadrada, p. ej. ${usage}. '${arg}' no es una matriz.`);
  }
  const list: any[] = Array.isArray(els) ? els : Object.values(els as object);
  const rows: string[][] = list.map((row) => {
    const cells = row?.elements ?? row;
    if (typeof cells !== "object" || cells === null || !("length" in cells)) {
      throw new UserError(`${fname} necesita una matriz, no una lista: '${arg}' no tiene filas. Usa matrix([a,b],[c,d]).`);
    }
    return Array.from(cells as ArrayLike<any>, entryText);
  });
  const n = rows.length;
  if (n === 0 || rows.some((row) => row.length !== rows[0].length)) {
    throw new UserError(`${fname} necesita una matriz cuadrada: las filas de '${arg}' no tienen todas la misma longitud.`);
  }
  if (rows[0].length !== n) {
    throw new UserError(`${fname} necesita una matriz cuadrada, pero '${arg}' es de ${n}×${rows[0].length}.`);
  }
  const vars = new Set<string>();
  for (const row of rows) for (const c of row) for (const v of N(c).variables() as string[]) vars.add(v);
  return { rows, n, vars: [...vars] };
}

// ---------- nerdamer helpers ----------

const simp = (e: string): string => N(`expand(${e})`).text() as string;

/** Is the expression `e` zero? Symbolic when it has free symbols, numeric (abs < 1e-9) otherwise. */
function isZero(e: string): boolean {
  let t: string;
  try {
    t = simp(e);
  } catch {
    return false;
  }
  if (t === "0") return true;
  try {
    const r = N(t);
    if ((r.variables() as string[]).length > 0) return false;
    const m = Number(N(`abs(${t})`).evaluate().text("decimals"));
    return Number.isFinite(m) && m < 1e-9;
  } catch {
    return false;
  }
}

/** Value of a closed expression as [re, im], or null if it has symbols / cannot be evaluated. */
function complexValue(e: string, unit: string): [number, number] | null {
  try {
    const r = N(e).evaluate();
    if ((r.variables() as string[]).length > 0) return null;
    const t: string = r.text("decimals");
    if (!containsToken(t, unit)) {
      const v = Number(t);
      return Number.isFinite(v) ? [v, 0] : null;
    }
    const re = Number(N(`realpart(${e})`).evaluate().text("decimals"));
    const im = Number(N(`imagpart(${e})`).evaluate().text("decimals"));
    return Number.isFinite(re) && Number.isFinite(im) ? [re, im] : null;
  } catch {
    return null;
  }
}

function texOfText(s: string): string {
  try {
    return N(s).toTeX() as string;
  } catch {
    try {
      return N.convertToLaTeX(s) as string;
    } catch {
      return `\\texttt{${s}}`;
    }
  }
}

function matrixTex(rows: string[][], cell: (s: string) => string = texOfText): string {
  return `\\begin{pmatrix}${rows.map((r) => r.map(cell).join(" & ")).join(" \\\\ ")}\\end{pmatrix}`;
}

function inputTex(name: string, arg: string, m: Mat): string {
  const argTex = IDENT.test(arg.trim()) ? arg.trim() : matrixTex(m.rows);
  return `\\operatorname{${name}}\\left(${argTex}\\right)`;
}

/** A variable name for λ that clashes with neither the matrix nor the user's variables. */
function freshVar(avoid: string[]): string {
  const user = new Set(Object.keys(N.getVars("object") as object));
  for (const v of ["lambda", "x", "t", "s", "u", "lambda_"]) {
    if (!avoid.includes(v) && !user.has(v)) return v;
  }
  return "lambda__";
}

function charpolyText(m: Mat, v: string): string {
  const rows = m.rows.map((row, i) => row.map((c, j) => (i === j ? `${v}-(${c})` : `-(${c})`)));
  return simp(`determinant(matrix(${rows.map((r) => `[${r.join(",")}]`).join(",")}))`);
}

// ---------- charpoly ----------

function runCharpoly(line: number, args: string[], m: Mat, argRaw: string): OutputItem {
  if (args.length > 2) throw new UserError("Uso: charpoly(M) o charpoly(M, lambda)");
  let v: string;
  if (args.length === 2) {
    v = args[1];
    if (!IDENT.test(v)) throw new UserError(`'${v}' no es un nombre de variable válido para charpoly.`);
    if (m.vars.includes(v)) {
      throw new UserError(`La variable '${v}' ya aparece en la matriz; elige otro nombre para λ.`);
    }
  } else v = freshVar(m.vars);
  const text = charpolyText(m, v);
  return {
    kind: "result",
    line,
    inputLatex: inputTex("charpoly", argRaw, m),
    latex: texOfText(text),
    text,
  };
}

// ---------- eigenvalues ----------

interface Eig {
  /** Exact value (nerdamer text) or the numeric one printed as text. */
  text: string;
  /** Value as numbers when evaluable. */
  num: [number, number] | null;
  mult: number;
}

interface EigResult {
  eigs: Eig[];
  exact: boolean;
}

function cmpNum(a: Eig, b: Eig): number {
  if (!a.num || !b.num) return 0;
  return a.num[0] - b.num[0] || a.num[1] - b.num[1];
}

/** Split `{a, b, c}` / `[a, b]` into its elements; null if `t` is not a set/list. */
function setElements(t: string): string[] | null {
  const s = t.trim();
  if (!/^[{[]/.test(s) || !/[}\]]$/.test(s)) return null;
  const inner = s.slice(1, -1).trim();
  return inner === "" ? [] : splitTopLevel(inner);
}

function sameValue(a: Eig, b: Eig): boolean {
  if (a.text === b.text) return true;
  return !!a.num && !!b.num && Math.hypot(a.num[0] - b.num[0], a.num[1] - b.num[1]) < 1e-9 * (1 + Math.hypot(...a.num));
}

/** Exact eigenvalues with multiplicities, or null if Nerdamer cannot provide them all, correctly. */
function exactEigenvalues(m: Mat, unit: string, requireReadable: boolean): EigResult | null {
  if (m.n > EXACT_MAX) return null;
  const v = freshVar(m.vars);
  let cp: string;
  let sols: string[] | null;
  try {
    cp = charpolyText(m, v);
    sols = setElements(N(`solve(${cp},${v})`).text() as string);
  } catch {
    return null;
  }
  if (!sols || sols.length === 0) return null;
  const found: Eig[] = [];
  for (let s of sols) {
    // Trigonometric (casus irreducibilis) forms are exact but unreadable: prefer the numeric route.
    if (requireReadable && (/(?<![A-Za-z])a?(cos|sin)\(/.test(s) || s.length > MAX_EXACT_ROOT_LEN)) return null;
    try {
      const t = simp(s);
      if (t.length <= s.length) s = t;
    } catch {
      /* keep as is */
    }
    const e: Eig = { text: s, num: complexValue(s, unit), mult: 1 };
    if (found.some((f) => sameValue(f, e))) continue;
    found.push(e);
  }
  // Check each root and count its multiplicity: the first derivative that does not vanish there.
  for (const e of found) {
    try {
      const at = (poly: string) => N(poly, { [v]: e.text }).text() as string;
      if (!isZero(at(cp))) return null;
      let d = cp;
      while (e.mult < m.n) {
        d = N(`diff(${d},${v})`).text() as string;
        if (!isZero(at(d))) break;
        e.mult++;
      }
    } catch {
      return null;
    }
  }
  if (found.reduce((a, e) => a + e.mult, 0) !== m.n) return null;
  return { eigs: found.sort(cmpNum), exact: true };
}

/** Closed numeric matrix as numbers; error if it has symbols or complex entries. */
function numericRows(m: Mat, unit: string, fname: string): number[][] {
  if (m.vars.length > 0) {
    throw new UserError(
      `${fname}: no se pudieron obtener todos los autovalores de forma exacta y la matriz tiene símbolos (${m.vars.join(", ")}), así que no hay aproximación numérica. Prueba a darles un valor.`,
    );
  }
  return m.rows.map((row) =>
    row.map((c) => {
      const z = complexValue(c, unit);
      if (!z) throw new UserError(`${fname}: no se pudo evaluar numéricamente la entrada '${c}'.`);
      if (z[1] !== 0) {
        throw new UserError(`${fname}: la matriz tiene entradas complejas y no se pudo resolver de forma exacta; el cálculo numérico solo admite matrices reales.`);
      }
      return z[0];
    }),
  );
}

function numText(re: number, im: number, unit: string, prec = 12): string {
  const f = (x: number) => formatDecimal(String(x), prec);
  const r = f(re);
  if (im === 0) return r;
  const imag = Math.abs(im) === 1 ? unit : `${f(Math.abs(im))}*${unit}`;
  const sign = im < 0 ? "-" : "+";
  return re === 0 ? `${im < 0 ? "-" : ""}${imag}` : `${r}${sign}${imag}`;
}

function numericEigenvalues(rows: number[][], unit: string): EigResult {
  const n = rows.length;
  const evd = new EigenvalueDecomposition(new Matrix(rows));
  const re = evd.realEigenvalues;
  const im = evd.imaginaryEigenvalues;
  const scale = Math.max(1e-300, ...rows.flat().map(Math.abs));
  const vals: [number, number][] = re.map((x, k) => {
    let a = x;
    let b = im[k];
    if (Math.abs(b) < 1e-10 * scale) b = 0;
    if (Math.abs(a) < 1e-12 * scale) a = 0;
    return [a, b];
  });
  vals.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  // Group equal values (repeated eigenvalues come out as a cluster of nearby numbers).
  const eigs: Eig[] = [];
  const tol = 1e-6 * scale * Math.max(1, n / 2);
  for (const [a, b] of vals) {
    const last = eigs[eigs.length - 1];
    if (last?.num && Math.hypot(last.num[0] - a, last.num[1] - b) < tol * (1 + (last.mult > 1 ? last.mult : 0))) {
      const k = last.mult;
      last.num = [(last.num[0] * k + a) / (k + 1), (last.num[1] * k + b) / (k + 1)];
      last.mult++;
    } else eigs.push({ text: "", num: [a, b], mult: 1 });
  }
  for (const e of eigs) {
    const [a, b] = e.num!;
    e.num = [a, b];
    e.text = numText(a, b, unit);
  }
  return { eigs, exact: false };
}

function eigenvaluesOf(m: Mat, unit: string, fname: string): EigResult {
  const numeric = m.vars.length === 0;
  const ex = exactEigenvalues(m, unit, numeric);
  if (ex) return ex;
  return numericEigenvalues(numericRows(m, unit, fname), unit);
}

// ---------- output formatting ----------

/** Complex number as LaTeX (numeric values, already cleaned). */
function numTex(re: number, im: number, unit: string, prec: number): string {
  const f = (x: number) => {
    const s = formatDecimal(String(x), prec);
    return s.replace(/^(-?[\d.]+)e([+-]?)(\d+)$/, (_m, a, sg, ex) => `${a}\\times 10^{${sg === "-" ? "-" : ""}${Number(ex)}}`);
  };
  const u = unit.length === 1 ? unit : `\\mathrm{${unit}}`;
  if (im === 0) return f(re);
  const imag = Math.abs(im) === 1 ? u : `${f(Math.abs(im))}\\,${u}`;
  if (re === 0) return `${im < 0 ? "-" : ""}${imag}`;
  return `${f(re)} ${im < 0 ? "-" : "+"} ${imag}`;
}

const eigTex = (e: Eig, exact: boolean, unit: string, prec: number): string =>
  exact ? texOfText(e.text) : numTex(e.num![0], e.num![1], unit, prec);

const multTex = (e: Eig) => (e.mult > 1 ? `\\ (\\times ${e.mult})` : "");

const APPROX_NOTE =
  "Valores aproximados (cálculo numérico): Nerdamer no pudo dar una forma exacta legible. No los trates como exactos.";
const GENERIC_NOTE =
  "Resultado genérico: se supone que las expresiones con símbolos no se anulan (por ejemplo, b ≠ 0) y que los autovalores son distintos entre sí.";

function joinNotes(...n: (string | undefined | false)[]): string | undefined {
  const out = n.filter(Boolean) as string[];
  return out.length ? out.join(" ") : undefined;
}

/** Decimal approximation of exact eigenvalues, shown next to them when it adds information. */
function decimalList(eigs: Eig[], settings: Settings, unit: string): string | undefined {
  if (!settings.showDecimal || eigs.some((e) => !e.num)) return undefined;
  const parts = eigs.map((e) => numText(e.num![0], e.num![1], unit, settings.precision));
  const exactParts = eigs.map((e) => e.text.replace(/\s+/g, ""));
  if (parts.every((p, k) => p === exactParts[k])) return undefined;
  return `{${parts.join(", ")}}`;
}

function runEigenvalues(line: number, m: Mat, argRaw: string, settings: Settings, unit: string): OutputItem {
  const { eigs, exact } = eigenvaluesOf(m, unit, "eigenvalues");
  const prec = settings.precision;
  const items = eigs.map((e) => `${eigTex(e, exact, unit, prec)}${multTex(e)}`);
  const item: Extract<OutputItem, { kind: "result" }> = {
    kind: "result",
    line,
    inputLatex: inputTex("eigenvalues", argRaw, m),
    latex: `\\left\\{ ${items.join(",\\ ")} \\right\\}`,
    text: `{${eigs.map((e) => `${e.text}${e.mult > 1 ? ` (x${e.mult})` : ""}`).join(", ")}}`,
  };
  if (exact) {
    const dec = decimalList(eigs, settings, unit);
    if (dec) item.decimal = dec;
  }
  item.note = joinNotes(!exact && APPROX_NOTE, exact && m.vars.length > 0 && GENERIC_NOTE);
  if (!item.note) delete item.note;
  return item;
}

// ---------- eigenvectors ----------

/** Rational vector entries scaled to coprime integers (others untouched). */
function clearDenominators(v: string[]): string[] {
  const parts = v.map((t) => /^(-?\d+)(?:\/(\d+))?$/.exec(t.replace(/\s+/g, "")));
  if (parts.some((p) => !p)) return v;
  const gcd = (a: bigint, b: bigint): bigint => (b === 0n ? (a < 0n ? -a : a) : gcd(b, a % b));
  const nums = parts.map((p) => BigInt(p![1]));
  const dens = parts.map((p) => BigInt(p![2] ?? "1"));
  let lcm = 1n;
  for (const d of dens) lcm = (lcm * d) / gcd(lcm, d);
  const ints = nums.map((x, k) => (x * lcm) / dens[k]);
  let g = 0n;
  for (const x of ints) g = gcd(g, x);
  if (g === 0n) return v;
  return ints.map((x) => String(x / g));
}

/** Null-space basis of A by exact Gauss-Jordan; null if the elimination cannot be trusted. */
function exactNullspace(A: string[][]): string[][] | null {
  const n = A.length;
  const R = A.map((r) => [...r]);
  const pivCols: number[] = [];
  let row = 0;
  for (let col = 0; col < n && row < n; col++) {
    let p = -1;
    for (let r = row; r < n; r++) {
      if (!isZero(R[r][col])) {
        p = r;
        break;
      }
    }
    if (p < 0) continue;
    [R[row], R[p]] = [R[p], R[row]];
    const piv = R[row][col];
    R[row] = R[row].map((x, j) => (j === col ? "1" : simp(`(${x})/(${piv})`)));
    for (let r = 0; r < n; r++) {
      if (r === row) continue;
      const f = R[r][col];
      if (isZero(f)) continue;
      R[r] = R[r].map((x, j) => (j === col ? "0" : simp(`(${x})-(${f})*(${R[row][j]})`)));
    }
    pivCols.push(col);
    row++;
  }
  const free = [...Array(n).keys()].filter((c) => !pivCols.includes(c));
  return free.map((f) => {
    const v = Array<string>(n).fill("0");
    v[f] = "1";
    pivCols.forEach((pc, k) => {
      v[pc] = simp(`-(${R[k][f]})`);
    });
    return clearDenominators(v);
  });
}

/** Verified exact eigenspace basis of `e`, or null (not trustworthy / not readable enough). */
function exactBasis(m: Mat, e: Eig): string[][] | null {
  if (/(?<![A-Za-z])a?(cos|sin)\(/.test(e.text)) return null;
  try {
    const A = m.rows.map((r, i) => r.map((c, j) => simp(i === j ? `(${c})-(${e.text})` : c)));
    const basis = exactNullspace(A);
    if (!basis || basis.length === 0 || basis.length > e.mult) return null;
    for (const v of basis) {
      if (m.vars.length === 0 && v.some((x) => x.length > MAX_EXACT_VEC_LEN || x.includes("^-1"))) return null;
      // Verify M·v = λ·v.
      for (let i = 0; i < m.n; i++) {
        const lhs = m.rows[i].map((c, j) => `(${c})*(${v[j]})`).join("+");
        if (!isZero(`(${lhs})-(${e.text})*(${v[i]})`)) return null;
      }
    }
    return basis;
  } catch {
    return null;
  }
}

type C = [number, number];
const csub = (a: C, b: C): C => [a[0] - b[0], a[1] - b[1]];
const cmul = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const cabs = (a: C) => Math.hypot(a[0], a[1]);
const cdiv = (a: C, b: C): C => {
  const d = b[0] * b[0] + b[1] * b[1];
  return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d];
};

/**
 * Approximate null space of M - λI (λ complex) by Gauss-Jordan with full pivoting. Pivots below
 * the tolerance count as zero; at least one direction is returned (λ is only approximate,
 * so the matrix is never exactly singular). Returns unit-norm vectors.
 */
function numericNullspace(rows: number[][], lam: C): C[][] {
  const n = rows.length;
  const scale = Math.max(1e-300, ...rows.flat().map(Math.abs));
  const A: C[][] = rows.map((r, i) => r.map((x, j) => [x - (i === j ? lam[0] : 0), i === j ? -lam[1] : 0] as C));
  const colPerm = [...Array(n).keys()];
  const tol = 1e-6 * scale;
  let rank = 0;
  for (; rank < n; rank++) {
    let best = 0;
    let pr = -1;
    let pc = -1;
    for (let r = rank; r < n; r++) {
      for (let c = rank; c < n; c++) {
        const a = cabs(A[r][c]);
        if (a > best) {
          best = a;
          pr = r;
          pc = c;
        }
      }
    }
    if (pr < 0 || best < tol) break;
    [A[rank], A[pr]] = [A[pr], A[rank]];
    for (const row of A) [row[rank], row[pc]] = [row[pc], row[rank]];
    [colPerm[rank], colPerm[pc]] = [colPerm[pc], colPerm[rank]];
    const piv = A[rank][rank];
    for (let c = rank; c < n; c++) A[rank][c] = cdiv(A[rank][c], piv);
    for (let r = 0; r < n; r++) {
      if (r === rank) continue;
      const f = A[r][rank];
      if (cabs(f) === 0) continue;
      for (let c = rank; c < n; c++) A[r][c] = csub(A[r][c], cmul(f, A[rank][c]));
    }
  }
  // A real eigenvalue always has an eigenvector: force a null direction if all pivots look nonzero.
  rank = Math.min(rank, n - 1);
  const vecs: C[][] = [];
  for (let f = rank; f < n; f++) {
    const v: C[] = Array.from({ length: n }, () => [0, 0] as C);
    v[colPerm[f]] = [1, 0];
    for (let k = 0; k < rank; k++) v[colPerm[k]] = [-A[k][f][0], -A[k][f][1]];
    // Normalize: unit norm, first significant component real and positive.
    const norm = Math.sqrt(v.reduce((s, z) => s + z[0] * z[0] + z[1] * z[1], 0));
    let ph: C = [1, 0];
    for (const z of v) {
      if (cabs(z) > 1e-9 * norm) {
        ph = [z[0] / cabs(z), -z[1] / cabs(z)];
        break;
      }
    }
    vecs.push(v.map((z) => cmul(cdiv(z, [norm, 0]), ph)));
  }
  return vecs;
}

function cleanC(z: C): C {
  return [Math.abs(z[0]) < 1e-12 ? 0 : z[0], Math.abs(z[1]) < 1e-12 ? 0 : z[1]];
}

function runEigenvectors(line: number, m: Mat, argRaw: string, settings: Settings, unit: string): OutputItem {
  const prec = settings.precision;
  const { eigs, exact } = eigenvaluesOf(m, unit, "eigenvectors");
  const lines: string[] = [];
  const textParts: string[] = [];
  let approxVectors = false;
  let numRows: number[][] | null = null;
  for (const e of eigs) {
    const label = `\\lambda = ${eigTex(e, exact, unit, prec)}${multTex(e)}:\\quad `;
    const basis = exact ? exactBasis(m, e) : null;
    if (basis) {
      lines.push(label + basis.map((v) => matrixTex(v.map((x) => [x]))).join(",\\; "));
      textParts.push(`${e.text}: ${basis.map((v) => `[${v.join(", ")}]`).join(", ")}`);
      continue;
    }
    if (m.vars.length > 0) {
      throw new UserError("eigenvectors: no se pudo calcular de forma exacta el espacio propio de esta matriz con símbolos.");
    }
    approxVectors = true;
    numRows ??= numericRows(m, unit, "eigenvectors");
    const vs = numericNullspace(numRows, e.num!).slice(0, Math.max(1, e.mult));
    const tex = vs.map((v) => matrixTex(v.map((z) => [numTex(...cleanC(z), unit, 6)]), (x) => x));
    lines.push(label + tex.join(",\\; "));
    textParts.push(`${e.text}: ${vs.map((v) => `[${v.map((z) => numText(...cleanC(z), unit, 6)).join(", ")}]`).join(", ")}`);
  }
  const item: Extract<OutputItem, { kind: "result" }> = {
    kind: "result",
    line,
    inputLatex: inputTex("eigenvectors", argRaw, m),
    latex: `\\begin{array}{l}${lines.join(" \\\\ ")}\\end{array}`,
    text: textParts.join("; "),
  };
  const note = joinNotes(
    !exact &&
      "Valores aproximados (cálculo numérico): los autovalores y los vectores propios (de norma 1) son aproximados. No los trates como exactos.",
    exact &&
      approxVectors &&
      "Los autovalores son exactos; los vectores propios son aproximados (cálculo numérico, de norma 1) porque su forma exacta no es legible. No los trates como exactos.",
    exact && m.vars.length > 0 && GENERIC_NOTE,
  );
  if (note) item.note = note;
  return item;
}

// ---------- entry point ----------

/** Run one of the linalg calls (`name(args)` as a whole line). Throws UserError on bad input. */
export function runLinalg(
  line: number,
  name: LinalgName,
  rawArgs: string,
  settings: Settings,
  unit: string,
): OutputItem {
  const args = splitTopLevel(rawArgs);
  if (name !== "charpoly" && args.length !== 1) {
    throw new UserError(`Uso: ${name}(M), con M una matriz cuadrada.`);
  }
  const m = parseMatrix(args[0] ?? "", name);
  if (name === "charpoly") return runCharpoly(line, args, m, args[0]);
  if (name === "eigenvalues") return runEigenvalues(line, m, args[0], settings, unit);
  return runEigenvectors(line, m, args[0], settings, unit);
}
