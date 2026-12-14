// Notes for results Nerdamer could not compute (pure: no nerdamer import).
//
// When Nerdamer cannot evaluate e.g. a limit it does not fail: it returns the call itself
// (`limit(x^-1, x, 0, both)`). That is a valid result, not an error, so the engine shows it
// with an informative note instead of an error box.

/** Operations that Nerdamer leaves unevaluated, in priority order, with their note. */
const UNEVALUATED: { op: string; note: string }[] = [
  {
    op: "defint",
    note: "Nerdamer no pudo calcular esta integral definida de forma exacta. Para obtener un valor numérico usa nintegrate(expr, x, a, b).",
  },
  {
    op: "integrate",
    note: "Nerdamer no pudo calcular esta integral de forma simbólica; puede que no tenga primitiva elemental. Si te sirve un valor numérico, usa nintegrate(expr, x, a, b).",
  },
  {
    op: "limit",
    note: "Nerdamer no pudo calcular este límite de forma exacta. Puede que no exista (por ejemplo, si los límites laterales son distintos) o que esté fuera de su alcance.",
  },
  {
    op: "sum",
    note: "Nerdamer no pudo calcular esta suma de forma exacta. Para aproximarla, suma muchos términos con un límite finito, p. ej. sum(f, k, 1, 1000).",
  },
  {
    op: "product",
    note: "Nerdamer no pudo calcular este producto de forma exacta. Para aproximarlo, usa un límite finito, p. ej. product(f, k, 1, 1000).",
  },
  { op: "laplace", note: "Nerdamer no pudo calcular esta transformada de Laplace." },
  { op: "ilt", note: "Nerdamer no pudo calcular esta transformada inversa de Laplace." },
];

const SOLVE_EMPTY =
  "Nerdamer no encontró soluciones: puede que la ecuación no tenga solución o que no sepa resolverla de forma simbólica.";
const SYSTEM_EMPTY =
  "Nerdamer no encontró solución para este sistema: las ecuaciones pueden ser incompatibles (se contradicen) o no lineales y fuera de su alcance.";

function callsOp(text: string, op: string): boolean {
  return new RegExp(`(?<![A-Za-z0-9_])${op}\\s*\\(`).test(text);
}

/** Name of the top-level call of `input` (`solve(x^2, x)` → "solve"), or null. */
function topLevelCall(input: string): string | null {
  const m = /^([A-Za-z_]\w*)\s*\(/.exec(input.trim());
  if (!m || !input.trim().endsWith(")")) return null;
  // The opening paren must close at the very end.
  let depth = 0;
  const s = input.trim();
  for (let i = m[0].length - 1; i < s.length; i++) {
    if (s[i] === "(") depth++;
    else if (s[i] === ")" && --depth === 0 && i !== s.length - 1) return null;
  }
  return m[1];
}

/**
 * Note for a result that still contains the operation the user asked for, or an empty
 * solution set from solve/solveEquations. `input` is the line as typed, `result` is
 * nerdamer's `text()` of the result. Returns undefined when the result looks computed.
 */
export function unevaluatedNote(input: string, result: string): string | undefined {
  const top = topLevelCall(input);
  const r = result.replace(/\s+/g, "");
  if (top === "solve" || top === "roots") {
    if (r === "{}" || r === "[]") return SOLVE_EMPTY;
  }
  if (top === "solveEquations" || top === "solveeqs" || top === "solveSystem") {
    if (r === "{}" || r === "[]") return SYSTEM_EMPTY;
  }
  const own = UNEVALUATED.find((u) => u.op === top);
  if (own && callsOp(result, own.op)) return own.note;
  return UNEVALUATED.find((u) => callsOp(result, u.op))?.note;
}

/** True if `text` still contains an operation Nerdamer could not evaluate (cannot be plotted/integrated). */
export function hasUnevaluated(text: string): boolean {
  return UNEVALUATED.some((u) => callsOp(text, u.op));
}
