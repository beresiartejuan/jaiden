import { describe, expect, it } from "vitest";
import nerdamer from "nerdamer";
import { GENERIC_PREFIX, UserError, translateError } from "./errors";

/* eslint-disable @typescript-eslint/no-explicit-any */
const N: any = nerdamer;

/** The message nerdamer actually throws for `src`. */
function thrown(src: string): unknown {
  try {
    N(src);
  } catch (e) {
    return e;
  }
  throw new Error(`'${src}' did not throw`);
}

describe("translateError (real nerdamer errors)", () => {
  const cases: [string, RegExp][] = [
    ["1/0", /División por cero/],
    ["sin(", /Falta cerrar el '\(' de la posición 4/],
    ["1+2)", /Sobra el '\)' de la posición 4/],
    ["1 +", /Falta un operando después de '\+'/],
    ["2 +* 3", /operador '\*' está fuera de lugar/],
    ["x$", /Carácter no válido '\$' en la posición 1/],
    ["solveEquations(['x+y=1'])", /no usa comillas/],
    ["1..2", /número '1\.\.2' está mal escrito/],
    ["integrate()", /'integrate' necesita al menos 1 argumento y recibió 0\. Uso: Integral indefinida: integrate\(f, x\)/],
    ["defint(x, x, 0)", /'defint' necesita al menos 4 argumentos y recibió 3/],
    ["limit(x)", /'limit' necesita al menos 3 argumentos/],
    ["diff(x, x, 1, 2, 3)", /'diff' admite como máximo 3 argumentos y recibió 5/],
    ["sqrt(2, 3)", /'sqrt' admite como máximo 1 argumento y recibió 2/],
    ["invert(matrix([1,2],[2,4]))", /matriz es singular/],
    ["determinant(1)", /'determinant' necesita una matriz/],
    ["matrix([1,2],[3])", /filas tienen distinta cantidad/],
    ["cross([1,2],[3,4])", /3 componentes/],
    ["[1,2]+[1,2,3]", /dimensiones no son compatibles/],
    ["integrate(x, 1)", /Se esperaba una variable simple/],
    ["diff(x^2, 2)", /no admite esta operación/],
    ["0^0", /indeterminación/],
    ["tan(pi/2)", /tan no está definida/],
    ["gamma(0)", /gamma no está definida/],
    ["atan2(0, 0)", /atan2\(0, 0\) no está definido/],
    ["factorial(-1)", /factorial no está definido para enteros negativos/],
    ["solve(x>2, x)", /no resuelve desigualdades \('>'\)/],
  ];
  for (const [src, re] of cases) {
    it(src, () => {
      const msg = translateError(thrown(src));
      expect(msg).toMatch(re);
      expect(msg).not.toContain(GENERIC_PREFIX);
    });
  }
});

describe("translateError (catalog messages)", () => {
  const cases: [string, RegExp][] = [
    ["Unsupported function foo", /La función 'foo' no existe/],
    ["Unable to convert source expression to TeX", /no se pudo mostrar en LaTeX/],
    ["This system does not have a finite isolated solution set!", /infinitas soluciones/],
    ["Too many unknowns!", /más incógnitas que ecuaciones/],
    ["More than one variable in x+y! Specify which one.", /indica cuál despejar/],
    ["Unexpected token", /mal formada/],
    ["Maximum call stack size exceeded", /demasiado compleja/],
    ['Cannot assign the requested value to the reserved name "e"!', /No puedes usar 'e'/],
    ["Failed to converge! 500 iterations were tried.", /no convergió/],
  ];
  for (const [msg, re] of cases) {
    it(msg, () => expect(translateError(new Error(msg))).toMatch(re));
  }
});

describe("translateError fallbacks", () => {
  it("unknown messages keep the original text after a Spanish prefix", () => {
    expect(translateError(new Error("Something odd happened"))).toBe(`${GENERIC_PREFIX}: Something odd happened`);
    expect(translateError("raw string")).toBe(`${GENERIC_PREFIX}: raw string`);
  });
  it("UserError messages pass through untouched", () => {
    expect(translateError(new UserError("División por cero (mío)"))).toBe("División por cero (mío)");
  });
});
