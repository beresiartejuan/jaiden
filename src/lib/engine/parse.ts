// Pure text helpers for the cell syntax (no nerdamer dependency).

export interface SourceLine {
  /** 1-based line number in the cell source. */
  line: number;
  text: string;
}

/** Non-blank, non-comment lines with their 1-based numbers. */
export function splitLines(source: string): SourceLine[] {
  const out: SourceLine[] = [];
  source.split(/\r?\n/).forEach((raw, i) => {
    const text = raw.trim();
    if (text === "" || text.startsWith("#")) return;
    out.push({ line: i + 1, text });
  });
  return out;
}

/** Split `a, f(b, c), [1,2]` at top-level commas. */
export function splitTopLevel(s: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of s) {
    if (ch === "(" || ch === "[" || ch === "{") depth++;
    else if (ch === ")" || ch === "]" || ch === "}") depth--;
    if (ch === "," && depth === 0) {
      parts.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  if (cur.trim() !== "" || parts.length > 0) parts.push(cur.trim());
  return parts;
}

/** `name(args...)` with balanced parens spanning the whole line → raw args string. */
export function matchCall(text: string, name: string): string | null {
  const m = new RegExp(`^${name}\\s*\\(`).exec(text);
  if (!m || !text.endsWith(")")) return null;
  const inner = text.slice(m[0].length, -1);
  let depth = 0;
  for (const ch of inner) {
    if (ch === "(") depth++;
    else if (ch === ")" && --depth < 0) return null;
  }
  return depth === 0 ? inner : null;
}

export const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;

const FUNC_DEF = /^([A-Za-z_][A-Za-z0-9_]*)\s*\(\s*([^()=]*)\)\s*=(?!=)\s*(.+)$/;
const VAR_DEF = /^([A-Za-z_][A-Za-z0-9_]*)\s*=(?!=)\s*(.+)$/;

export type Assignment =
  | { type: "var"; name: string; rhs: string }
  | { type: "func"; name: string; params: string[]; rhs: string };

export function parseAssignment(text: string): Assignment | null {
  let m = FUNC_DEF.exec(text);
  if (m) {
    const params = m[2].trim() === "" ? [] : m[2].split(",").map((p) => p.trim());
    return { type: "func", name: m[1], params, rhs: m[3].trim() };
  }
  m = VAR_DEF.exec(text);
  if (m) return { type: "var", name: m[1], rhs: m[2].trim() };
  return null;
}

/** Round a decimal string (as printed by nerdamer) to `precision` significant digits. */
export function formatDecimal(dec: string, precision: number): string {
  const p = Math.max(1, Math.floor(precision));
  if (p <= 15) {
    const s = Number(dec).toPrecision(p);
    return s.includes("e")
      ? s.replace(/\.?0+e/, "e")
      : s.includes(".")
        ? s.replace(/\.?0+$/, "")
        : s;
  }
  // Beyond double precision: truncate the string itself.
  const neg = dec.startsWith("-");
  const body = neg ? dec.slice(1) : dec;
  let digits = 0;
  let end = body.length;
  let started = false;
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (c === ".") continue;
    if (!started && c === "0") continue;
    started = true;
    if (++digits === p) {
      end = i + 1;
      break;
    }
  }
  return (neg ? "-" : "") + body.slice(0, end);
}

/** Make nerdamer's toString() friendlier to the Rust evaluator. */
export function toRustSyntax(s: string): string {
  return s
    .replace(/\bfact\(/g, "factorial(")
    // `x^-2` → `x^(-2)`
    .replace(/\^-(\d+(?:\.\d+)?|[A-Za-z_]\w*)/g, "^(-$1)");
}

/** Valid name for the imaginary unit (syntax only; reserved names are checked by the engine). */
export const UNIT_NAME = /^[A-Za-z][A-Za-z0-9_]*$/;

/** True if `src` contains `unit` as a whole identifier token (not inside `sin`, `x1`, `1.5e3`...). */
export function containsToken(src: string, unit: string): boolean {
  const esc = unit.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![A-Za-z0-9_.])${esc}(?![A-Za-z0-9_])`).test(src);
}

/**
 * Format a nerdamer `numeric()` string that may be complex (`0.1+0.7*j`): every number is
 * rounded to `precision` significant digits and a unit coefficient of 1 is dropped.
 * Returns null if the text is not a plain real/complex number.
 */
export function formatComplexDecimal(dec: string, unit: string, precision: number): string | null {
  const esc = unit.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const num = "\\d+(?:\\.\\d+)?(?:e[+-]?\\d+)?";
  const s = dec.replace(/\s+/g, "");
  // Only numbers, the unit and + - * (no variables, functions or parentheses).
  const rest = s.replace(new RegExp(num, "gi"), "").replace(new RegExp(esc, "g"), "");
  if (s === "" || !/^[+\-*]*$/.test(rest)) return null;
  const out = s.replace(new RegExp(num, "gi"), (n) => formatDecimal(n, precision));
  return out.replace(new RegExp(`(^|[+-])1\\*${esc}(?![A-Za-z0-9_])`, "g"), (_m, a) => `${a}${unit}`);
}
