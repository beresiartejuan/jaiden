// Complementos de Nerdamer (0.9.1) en la app real: álgebra lineal, inecuaciones, defint con el
// integrador de Rust, límites comprobados y funciones desconocidas.
import { expect } from "@wdio/globals";
import * as h from "../helpers.js";

async function run(src) {
  const cell = await h.insertCell("math");
  await h.typeMath(cell, src);
  await h.runFocused(cell);
  return { results: await h.resultTexts(cell), errors: await h.errorMessages(cell), text: await cell.getText() };
}

describe("Complementos de Nerdamer", () => {
  before(async () => {
    await h.waitForStartup();
    await h.newSheet();
  });

  it("calcula autovalores exactos", async () => {
    const r = await run("eigenvalues(matrix([2,1],[1,2]))");
    expect(r.errors).toEqual([]);
    const out = r.results.join(" ");
    expect(out).toContain("1");
    expect(out).toContain("3");
  });

  it("resuelve una inecuación", async () => {
    const r = await run("solve(x^2 - 4 > 0, x)");
    expect(r.errors).toEqual([]);
    expect(r.results.join(" ")).toMatch(/∨/);
  });

  it("da la forma exacta de una integral impropia", async () => {
    const r = await run("defint(e^(-x), x, 0, Infinity)");
    expect(r.errors).toEqual([]);
    expect(r.results.at(-1)).toMatch(/1$/);
  });

  it("avisa de que 1/x no converge en [-1, 1] (integrador de Rust)", async () => {
    const r = await run("defint(1/x, x, -1, 1)");
    expect(r.errors.join(" ")).toMatch(/converge/);
  });

  it("estima numéricamente una integral sin primitiva elemental", async () => {
    const r = await run("defint(sin(x)/x, x, 0, 1)");
    expect(r.errors).toEqual([]);
    expect(r.text).toMatch(/0[.,]946/);
  });

  it("corrige un límite incorrecto con la estimación numérica", async () => {
    const r = await run("limit(x - log(cosh(x)), x, Infinity)");
    expect(r.text).toMatch(/0[.,]693/);
  });

  it("una función desconocida da error con sugerencia", async () => {
    const r = await run("simplfy(x+x)");
    expect(r.errors.join(" ")).toMatch(/simplify/);
  });
});
