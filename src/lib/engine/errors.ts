// Spanish translation of Nerdamer errors (pure: no nerdamer import).
//
// Nerdamer 2.1 builds every error message from the English catalog in
// node_modules/nerdamer/output/core/errors.js (`EnglishErrorMessages`). The rules below match
// the most common of those templates and explain in Spanish *why* the line failed. Anything not
// matched keeps the original text behind a generic Spanish prefix.
import { BUILTIN_COMPLETIONS } from "./completions";

/** An error whose message is already final Spanish text for the user (not translated). */
export class UserError extends Error {}

/** Prefix for Nerdamer messages that have no specific translation. */
export const GENERIC_PREFIX = "Nerdamer no pudo evaluar esta línea";

/** `Uso: ...` hint from the completion catalog, e.g. for `integrate` → "Integral indefinida: integrate(f, x)". */
function usage(fn: string): string {
  const c = BUILTIN_COMPLETIONS.find((x) => x.label === fn);
  return c?.detail && c.detail.includes("(") ? ` Uso: ${c.detail}.` : "";
}

function plural(n: string, one: string, many: string): string {
  return n === "1" ? one : many;
}

export type ErrorRule = [RegExp, (m: RegExpExecArray) => string];

export const ERROR_RULES: ErrorRule[] = [
  // ---- parser / syntax ----
  [/Missing closing bracket for "(.)":(\d+)/i, (m) => `Falta cerrar el '${m[1]}' de la posición ${m[2]}: revisa que cada paréntesis abierto tenga su cierre.`],
  [/Missing opening bracket for "(.)":(\d+)/i, (m) => `Sobra el '${m[1]}' de la posición ${m[2]}: no hay un paréntesis abierto que le corresponda.`],
  [/Missing closing bracket/i, () => "Falta cerrar un paréntesis."],
  [/Missing opening bracket|Unmatched/i, () => "Paréntesis sin pareja."],
  [/Missing operand after (.+?)\.?$/i, (m) => `Falta un operando después de '${m[1]}': la expresión termina o continúa con algo que no es un valor.`],
  [/Prefix operator expected but (.+?) encountered/i, (m) => `El operador '${m[1]}' está fuera de lugar: falta un valor antes de él.`],
  [/Unsupported character "(["'`])" at position (\d+)/i, (m) => `Carácter no válido ${m[1]} en la posición ${m[2]}. Nerdamer no usa comillas: escribe las expresiones directamente, p. ej. solveEquations([x+y=1, x-y=3]).`],
  [/Unsupported character "(.+)" at position (\d+)/i, (m) => `Carácter no válido '${m[1]}' en la posición ${m[2]}: Nerdamer no lo reconoce.`],
  [/Malformed numeric literal "(.+?)"/i, (m) => `El número '${m[1]}' está mal escrito (¿un punto de más?).`],
  [/Unable to parse malformed expression/i, () => "Expresión mal formada: revisa operadores y paréntesis."],
  [/Expected operator or function name but "(.+?)" found/i, (m) => `Se esperaba un operador o una función, pero se encontró '${m[1]}'.`],
  [/Invalid function declaration (.+?)\.?$/i, (m) => `Declaración de función no válida: ${m[1]}. Usa la forma f(x) = expresión.`],
  [/^Unexpected token|Unexpected token/i, () => "Expresión mal formada: hay un símbolo inesperado."],
  [/^Unexpected (.+)/i, (m) => `Expresión mal formada (inesperado: ${m[1]}).`],
  [/Unable to convert .*to TeX/i, () => "El resultado se calculó pero no se pudo mostrar en LaTeX. Prueba a simplificar la expresión."],

  // ---- functions and arguments ----
  [/Unsupported function (\w+)/i, (m) => `La función '${m[1]}' no existe en Nerdamer ni está definida en la hoja. Revisa el nombre o defínela con ${m[1]}(x) = ...`],
  [/(\w+) requires a minimum of (\d+) arguments? but (\d+) provided/i, (m) =>
    `'${m[1]}' necesita al menos ${m[2]} ${plural(m[2], "argumento", "argumentos")} y recibió ${m[3]}.${usage(m[1])}`],
  [/(\w+) (?:requires|allows) a maximum of (\d+) arguments?(?: but (\d+) provided)?/i, (m) =>
    `'${m[1]}' admite como máximo ${m[2]} ${plural(m[2], "argumento", "argumentos")}${m[3] ? ` y recibió ${m[3]}` : ""}.${usage(m[1])}`],
  [/Expected plain variable! Received (.+?)\.?$/i, (m) => `Se esperaba una variable simple (como x) pero se recibió '${m[1]}'. Revisa el orden de los argumentos.`],
  [/(\w+) requires integer arguments/i, (m) => `'${m[1]}' solo admite argumentos enteros.`],
  [/This operation is currently not supported/i, () => "Nerdamer no admite esta operación con estos argumentos. Revisa la forma de uso: p. ej. diff(f, x) recibe la variable como segundo argumento."],
  [/The provided type \((.+?)\) is not supported/i, (m) => `Esta función no admite valores de tipo ${m[1]}.`],
  [/Cannot assign the requested value to the reserved name "(.+?)"/i, (m) => `No puedes usar '${m[1]}' como nombre: está reservado por Nerdamer.`],

  // ---- arithmetic / undefined values ----
  [/Division by zero/i, () => "División por cero: la expresión divide por algo que vale 0."],
  [/^0\^0 is undefined/i, () => "0^0 es una indeterminación: no tiene un valor definido."],
  [/^tan is undefined/i, () => "tan no está definida en π/2 ni en sus múltiplos impares (el coseno vale 0)."],
  [/^sec is undefined/i, () => "sec no está definida en π/2 ni en sus múltiplos impares (el coseno vale 0)."],
  [/^(csc|cot) is undefined/i, (m) => `${m[1]} no está definida en los múltiplos de π (el seno vale 0).`],
  [/^gamma is undefined/i, () => "gamma no está definida en 0 ni en los enteros negativos."],
  [/^atan2 is undefined for 0, 0/i, () => "atan2(0, 0) no está definido: el ángulo del origen no existe."],
  [/Factorial is undefined for negative integers/i, () => "El factorial no está definido para enteros negativos."],
  [/The requested value is undefined/i, () => "El valor pedido no está definido."],
  [/^(.+?) is undefined\b/i, (m) => `${m[1]} no está definido para esos valores.`],
  [/result is outside the representable numeric range/i, () => "El resultado es demasiado grande (o pequeño) para representarlo como número."],

  // ---- matrices and vectors ----
  [/matrix is singular/i, () => "La matriz es singular (su determinante es 0): no tiene inversa y el sistema no tiene solución única."],
  [/Unable to calculate inverse/i, () => "No se pudo calcular la inversa."],
  [/(\w+) requires a matrix! Received (\w+)/i, (m) => `'${m[1]}' necesita una matriz y recibió otro tipo de valor. Escríbela como matrix([1,2],[3,4]).`],
  [/Unable to create Matrix\. Row dimensions do not match/i, () => "No se pudo crear la matriz: las filas tienen distinta cantidad de elementos."],
  [/The matrix must be square/i, () => "La matriz debe ser cuadrada (mismo número de filas que de columnas)."],
  [/The rows of the matrices must match/i, () => "Las matrices deben tener el mismo número de filas."],
  [/cross product is only defined for vectors of dimension 3/i, () => "El producto vectorial (cross) solo está definido para vectores de 3 componentes."],
  [/The dimensions must match for the function "(.+?)"/i, (m) => `Las dimensiones no son compatibles para '${m[1]}' (p. ej. vectores de distinto largo o matrices que no se pueden multiplicar).`],
  [/Index (.+?) out of bounds/i, (m) => `El índice ${m[1]} está fuera de rango.`],

  // ---- polynomials / solve ----
  [/Cannot solve the comparison (\S+) in (\w+)/i, (m) => `${m[2]} no resuelve desigualdades ('${m[1]}'): usa '=' para escribir una ecuación.`],
  [/More than one variable in (.+?)! Specify which one/i, (m) => `Hay más de una variable en ${m[1]}: indica cuál despejar, p. ej. solve(ecuación, x).`],
  [/No variable found in expression/i, () => "La expresión no tiene ninguna variable que despejar."],
  [/does not have a finite isolated solution set/i, () => "El sistema tiene infinitas soluciones: hay ecuaciones que dependen de otras."],
  [/Too many unknowns/i, () => "Hay más incógnitas que ecuaciones: el sistema no tiene solución única."],
  [/Nonlinear term detected in equation/i, () => "El sistema no es lineal y Nerdamer solo resuelve sistemas lineales con solveEquations. Prueba a despejar una variable y usar solve."],
  [/Groebner budget exceeded/i, () => "El sistema es demasiado complejo para resolverlo de forma simbólica."],
  [/not a valid polynomial/i, () => "La expresión no es un polinomio válido."],
  [/only supported for univariate polynomials|must be univariate/i, () => "Esta función solo admite polinomios de una variable."],
  [/Expression must be quadratic/i, () => "La expresión debe ser cuadrática."],
  [/Failed to converge|not converging/i, () => "El método numérico no convergió: no se encontró una solución aproximada."],

  // ---- limits of the engine ----
  [/Maximum call stack|too much recursion/i, () => "La expresión es demasiado compleja o recursiva (¿una función que se llama a sí misma?)."],
  [/Loop exceeded the maximum of (\d+) iterations/i, (m) => `Se superó el máximo de ${m[1]} iteraciones.`],
  [/(\w+) input exceeds the limit of (.+?)\.?$/i, (m) => `La entrada de '${m[1]}' supera el límite de ${m[2]}.`],
];

/** Translate any thrown value into a Spanish message for the user. */
export function translateError(e: unknown): string {
  if (e instanceof UserError) return e.message;
  const msg = (e instanceof Error ? e.message : String(e)).trim();
  for (const [re, f] of ERROR_RULES) {
    const m = re.exec(msg);
    if (m) return f(m);
  }
  return msg ? `${GENERIC_PREFIX}: ${msg}` : `${GENERIC_PREFIX}.`;
}
