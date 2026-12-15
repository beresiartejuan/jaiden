// Gráficos 2D: el comando plot(...) en una celda de cálculo y la celda «Gráfico» con su formulario.
import { browser, expect } from "@wdio/globals";
import * as h from "../helpers.js";

/** Espera a que el canvas tenga trazo (además de ejes y rejilla, más de un color). */
async function waitForDrawing(canvas) {
  let last;
  // Plot.svelte solo dibuja cuando el canvas está a la vista (IntersectionObserver).
  await canvas.scrollIntoView({ block: "center" });
  await browser.waitUntil(
    async () => {
      last = await h.paintedPixels(canvas);
      return last.painted > 1000 && last.colors > 2;
    },
    { timeout: 20000, timeoutMsg: "El canvas sigue vacío" },
  ).catch((e) => {
    throw new Error(`${e.message}: ${JSON.stringify(last)}`);
  });
  return last;
}

describe("Gráficos", () => {
  before(async () => {
    await h.waitForStartup();
    await h.newSheet();
  });

  it("plot(sin(x), x) dibuja en el canvas", async () => {
    const cell = await h.cellAt(0);
    await h.typeMath(cell, "plot(sin(x), x)");
    await h.runFocused(cell);
    expect(await h.errorMessages(cell)).toEqual([]);
    const canvas = await cell.$(".plot canvas");
    await expect(canvas).toBeDisplayed();
    const px = await waitForDrawing(canvas);
    expect(px.width).toBeGreaterThan(100);
    expect(px.height).toBeGreaterThan(100);
  });

  it("una celda «Gráfico» con x^2 dibuja la función", async () => {
    const cell = await h.insertCell("plot");
    await expect(cell.$('[aria-label="Controles del gráfico"]')).toBeDisplayed();
    await h.typeMath(await cell.$(".fn .expr"), "x^2");
    await browser.keys("Enter"); // en el campo de función, Enter ejecuta
    await h.waitForOutput(cell);
    expect(await h.errorMessages(cell)).toEqual([]);
    const canvas = await cell.$(".plot canvas");
    await expect(canvas).toBeDisplayed();
    await waitForDrawing(canvas);
    // La leyenda muestra la función dibujada.
    const legend = await browser.execute((el) => el.querySelector(".plot .legend")?.textContent ?? "", cell);
    expect(h.normalize(legend)).toContain("x2");
  });
});
