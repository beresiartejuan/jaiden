// Calls to functions that do not exist (pure: no nerdamer import).
//
// Nerdamer reads `name(...)` with an unknown `name` as a product: `re(3+4*i)` becomes
// `re*(3+4*i)` and `normpdf(0)` becomes 0, silently. Jaiden checks the typed text first:
//
//   A call `name(` is accepted when `name` is
//     - a Nerdamer function, a Jaiden command or extra function (registerFunctionNames), or a
//       function the user defined in the sheet (their bodies are checked when they are called);
//     - an alias (ALIASES), which is rewritten to the real function before Nerdamer sees it;
//     - something that reads as a variable, so `name(...)` stays an implicit product:
//       a single letter with optional digits or `_suffix` (`a(b+c)`, `x(x+1)`, `R1(...)`, `x_0(...)`),
//       a Greek letter name (`alpha(...)`), a constant (`pi`, `e`, the imaginary unit), or a
//       variable that has a value in the sheet.
//   Anything else is an error in Spanish, with a suggestion when a known name is close.

/** Names Jaiden handles itself (commands and functions outside Nerdamer). Other modules add theirs. */
const extraFunctions = new Set<string>(["plot", "plot3d", "nintegrate"]);

/** Register function names that Jaiden implements outside Nerdamer (e.g. linear algebra extras). */
export function registerFunctionNames(...names: string[]): void {
  for (const n of names) extraFunctions.add(n);
}

/** True if `name` is a function Jaiden implements outside Nerdamer. */
export function isExtraFunction(name: string): boolean {
  return extraFunctions.has(name);
}

/**
 * Aliases: common names that Nerdamer lacks, rewritten to the real function. Each maps the raw
 * argument list (already split at top-level commas) to the replacement call.
 */
export const ALIASES: Record<string, { to: string; rewrite: (args: string[]) => string }> = {
  re: { to: "realpart", rewrite: (a) => `realpart(${a.join(", ")})` },
  im: { to: "imagpart", rewrite: (a) => `imagpart(${a.join(", ")})` },
  conj: { to: "conjugate", rewrite: (a) => `conjugate(${a.join(", ")})` },
  ln: { to: "log", rewrite: (a) => `log(${a.join(", ")})` },
  log2: { to: "log(x, 2)", rewrite: (a) => (a.length === 1 ? `log(${a[0]}, 2)` : `log2(${a.join(", ")})`) },
  sen: { to: "sin", rewrite: (a) => `sin(${a.join(", ")})` },
  deg2rad: { to: "radians", rewrite: (a) => `radians(${a.join(", ")})` },
  rad2deg: { to: "degrees", rewrite: (a) => `degrees(${a.join(", ")})` },
};

/** Hints for well-known names that have no equivalent (shown instead of a spelling suggestion). */
const HINTS: Record<string, string> = {
  normpdf: "Puedes definirla: normpdf(x) = e^(-x^2/2)/sqrt(2*pi).",
  normcdf: "Puedes definirla: normcdf(x) = (1 + erf(x/sqrt(2)))/2.",
  primes: "Para trabajar con primos usa isprime(n) o nextprime(n).",
  totient: "No hay función de Euler; puedes factorizar con pfactor(n).",
  tg: "¿Quisiste decir tan?",
  arcsen: "¿Quisiste decir asin?",
  asen: "¿Quisiste decir asin?",
  desolve: "Jaiden aún no resuelve ecuaciones diferenciales.",
  dsolve: "Jaiden aún no resuelve ecuaciones diferenciales.",
};

const GREEK = new Set(
  "alpha beta gamma delta epsilon varepsilon zeta eta theta vartheta iota kappa lambda mu nu xi omicron pi rho sigma tau upsilon phi varphi chi psi omega"
    .split(" ")
    .flatMap((g) => [g, g[0].toUpperCase() + g.slice(1)]),
);

/** Names that read as a variable when followed by `(`: implicit multiplication. */
export function looksLikeVariable(name: string): boolean {
  if (/^[A-Za-z](?:\d*)(?:_[A-Za-z0-9_]*)?$/.test(name)) return true;
  const base = name.replace(/(?:\d+|_[A-Za-z0-9_]*)$/, "");
  return GREEK.has(base);
}

export interface CallContext {
  /** Nerdamer function or reserved constant. */
  isBuiltin(name: string): boolean;
  /** A variable with a value in the sheet, or a constant. */
  isVariable(name: string): boolean;
  /** Definition of a user function, if `name` is one. */
  userFunction(name: string): { params: string[]; rhs: string } | undefined;
  /** Every known function name, for suggestions. */
  knownNames(): Iterable<string>;
}

const CALL = /(?<![A-Za-z0-9_.])([A-Za-z_][A-Za-z0-9_]*)\s*\(/g;

/** Index of the paren that closes the one at `open`, or -1. */
function closingParen(s: string, open: number): number {
  let depth = 0;
  for (let i = open; i < s.length; i++) {
    if (s[i] === "(") depth++;
    else if (s[i] === ")" && --depth === 0) return i;
  }
  return -1;
}

function splitArgs(s: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of s) {
    if ("([{".includes(ch)) depth++;
    else if (")]}".includes(ch)) depth--;
    if (ch === "," && depth === 0) {
      parts.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  parts.push(cur.trim());
  return parts;
}

/**
 * Rewrite alias calls (`re(z)` → `realpart(z)`), unless the user gave the alias name a meaning
 * of their own (`shadowed`: a function or variable defined in the sheet).
 */
export function rewriteAliases(text: string, shadowed: (name: string) => boolean = () => false): string {
  let out = "";
  let i = 0;
  CALL.lastIndex = 0;
  for (;;) {
    CALL.lastIndex = i;
    const m = CALL.exec(text);
    if (!m) break;
    const name = m[1];
    const alias = Object.hasOwn(ALIASES, name) && !shadowed(name) ? ALIASES[name] : undefined;
    const open = m.index + m[0].length - 1;
    const close = alias ? closingParen(text, open) : -1;
    if (!alias || close < 0) {
      out += text.slice(i, m.index + m[0].length);
      i = m.index + m[0].length;
      continue;
    }
    const inner = rewriteAliases(text.slice(open + 1, close), shadowed);
    out += text.slice(i, m.index) + alias.rewrite(splitArgs(inner));
    i = close + 1;
  }
  return out + text.slice(i);
}

/** Edit distance (Levenshtein), small strings only. */
function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return d[a.length][b.length];
}

/** Closest known function name to `name`, or null if none is close enough. */
export function suggestName(name: string, known: Iterable<string>): string | null {
  const lower = name.toLowerCase();
  let best: string | null = null;
  let bestD = Infinity;
  const max = name.length <= 4 ? 1 : 2;
  for (const k of known) {
    if (k.length < 2) continue;
    const kl = k.toLowerCase();
    let d = kl === lower ? 0 : distance(lower, kl);
    // `eigenval` → `eigenvalues`: a prefix of a longer name also counts as close.
    if (d > max && lower.length >= 4 && kl.startsWith(lower)) d = max;
    if (d <= max && d < bestD) {
      best = k;
      bestD = d;
    }
  }
  return best;
}

/** Spanish message for a call to the unknown function `name`. */
export function unknownFunctionMessage(name: string, known: Iterable<string>): string {
  const head = `La función '${name}' no existe en Nerdamer ni en Jaiden, ni está definida en la hoja.`;
  const hint = HINTS[name];
  if (hint) return `${head} ${hint}`;
  const s = suggestName(name, known);
  const tail = ` Si querías multiplicar, escribe ${name}*(…); para definirla, ${name}(x) = …`;
  return s ? `${head} ¿Quisiste decir ${s}?${tail}` : `${head}${tail}`;
}

/**
 * The first unknown function called in `text` (after alias rewriting), or null. User functions
 * are followed into their bodies, where their parameters count as variables.
 */
export function findUnknownCall(text: string, ctx: CallContext, locals: Set<string> = new Set(), seen = new Set<string>()): string | null {
  for (const m of text.matchAll(CALL)) {
    const name = m[1];
    if (ctx.isBuiltin(name) || extraFunctions.has(name)) continue;
    if (Object.hasOwn(ALIASES, name)) continue;
    const def = locals.has(name) ? undefined : ctx.userFunction(name);
    if (def) {
      if (!seen.has(name)) {
        seen.add(name);
        const bad = findUnknownCall(def.rhs, ctx, new Set(def.params), seen);
        if (bad) return bad;
      }
      continue;
    }
    if (locals.has(name) || looksLikeVariable(name) || ctx.isVariable(name)) continue;
    return name;
  }
  return null;
}
