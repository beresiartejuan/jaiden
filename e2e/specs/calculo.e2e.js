// Celdas de cálculo: resultados, decimal, errores, celdas aisladas y deshacer.
import { browser, $, expect } from "@wdio/globals";
import * as h from "../helpers.js";

describe("Celdas de cálculo", () => {
  before(async () => {
    await h.waitForStartup();
    await h.newSheet();
  });

  it("deriva una función definida en la celda (Ctrl+Enter)", async () => {
    const cell = await h.cellAt(0);
    await h.typeMath(cell, "f(x) = x^2\ndiff(f(x), x)");
    expect(await h.cellSource(cell)).toBe("f(x) = x^2\ndiff(f(x), x)");
    await h.runFocused(cell);
    const results = await h.resultTexts(cell);
    expect(results.at(-1)).toMatch(/=2·x$/);
    expect(await h.errorMessages(cell)).toEqual([]);
    // Orden de ejecución: la celda vacía de la hoja nueva no consume número, así que la primera ejecución es [1].
    await expect(cell.$(".count")).toHaveText("[1]");
  });

  it("muestra la aproximación decimal de un resultado exacto", async () => {
    const cell = await h.insertCell("math");
    await h.typeMath(cell, "sqrt(2)");
    await h.runFocused(cell);
    expect((await h.resultTexts(cell))[0]).toContain("2"); // √2 exacto
    const pills = await h.decimalPills(cell);
    expect(pills).toHaveLength(1);
    expect(pills[0]).toMatch(/^≈ 1\.41421/);
  });

  it("explica un error en español", async () => {
    const cell = await h.insertCell("math");
    await h.typeMath(cell, "defint(x)");
    await h.runFocused(cell);
    const errors = await h.errorMessages(cell);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/'defint' necesita al menos \d+ argumentos y recibió 1/);
  });

  it("una celda aislada no ve las variables de las demás", async () => {
    const def = await h.insertCell("math");
    await h.typeMath(def, "a = 1");
    await h.runFocused(def);

    const shared = await h.insertCell("math");
    await h.typeMath(shared, "a + 1");
    await h.runFocused(shared);
    expect((await h.resultTexts(shared)).at(-1)).toMatch(/=2$/);

    const iso = await h.insertCell("math");
    await h.typeMath(iso, "a + 1");
    await h.cellAction(iso, "Aislar celda");
    await expect(iso.$(".iso-badge")).toBeDisplayed();
    await iso.$('button[aria-label="Ejecutar"]').click();
    await h.waitForOutput(iso);
    const [res] = await h.resultTexts(iso);
    expect(res).toMatch(/a\+1$/); // sigue simbólico
    expect(res).not.toMatch(/=2$/);
  });

  it("deshace con Ctrl+Z la eliminación de una celda desde su menú ⋯", async () => {
    const before = await h.cells();
    const n = before.length;
    const target = before[1]; // la de sqrt(2)
    const id = await target.getAttribute("data-cell-id");
    await h.cellAction(target, "Eliminar");
    await browser.waitUntil(async () => (await h.cells()).length === n - 1, { timeoutMsg: "No se eliminó la celda" });
    await expect($("span.txt=Celda eliminada.")).toBeExisting();
    await expect($('button[aria-label="Deshacer"]')).toHaveAttribute("title", "Deshacer: eliminar celda (Ctrl+Z)");

    // El foco queda en el editor de la celda siguiente, que tiene su propio historial (se escribió
    // en ella): aun así, el primer Ctrl+Z tras eliminar deshace la eliminación, no su texto.
    await browser.keys(["Control", "z"]);
    await browser.waitUntil(async () => (await h.cells()).length === n, { timeoutMsg: "Ctrl+Z no restauró la celda" });
    const restored = (await h.cells())[1];
    expect(await restored.getAttribute("data-cell-id")).toBe(id);
    expect(await h.cellSource(restored)).toBe("sqrt(2)");
    expect(await h.cellSource((await h.cells())[2])).toBe("defint(x)"); // la vecina no cambió

    // Al escribir, el historial del editor vuelve a mandar: Ctrl+Z deshace lo escrito, no la hoja.
    await h.typeMath(restored, "1");
    expect(await h.cellSource(restored)).not.toBe("sqrt(2)");
    await browser.keys(["Control", "z"]);
    await browser.waitUntil(async () => (await h.cellSource(restored)) === "sqrt(2)", { timeoutMsg: "Ctrl+Z no deshizo el texto escrito" });
    expect((await h.cells()).length).toBe(n); // la celda sigue ahí
  });
});
