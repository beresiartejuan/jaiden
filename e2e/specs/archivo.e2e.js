// Abrir y guardar sin diálogos nativos: la hoja se pasa como argumento (asociación de archivos,
// get_launch_path) y Ctrl+S guarda en esa misma ruta. Luego se lee el archivo desde la prueba.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { browser, $, expect } from "@wdio/globals";
import * as h from "../helpers.js";

const sheetPath = () => path.join(h.sessionDir(), "home", "ejemplo.jaiden");

/** Lee un .jaiden como lo haría la app: gzip (1f 8b) o JSON plano. */
function readSheet(p) {
  const buf = fs.readFileSync(p);
  const text = buf[0] === 0x1f && buf[1] === 0x8b ? zlib.gunzipSync(buf).toString("utf8") : buf.toString("utf8");
  return { gzip: buf[0] === 0x1f, sheet: JSON.parse(text) };
}

describe("Abrir y guardar", () => {
  before(h.waitForStartup);

  it("abre la hoja pasada al lanzar la app y recalcula sus resultados", async () => {
    await expect($('input[aria-label="Título de la hoja"]')).toHaveValue("Ejemplo E2E");
    await browser.waitUntil(async () => (await browser.getTitle()) === "Ejemplo E2E — Jaiden", {
      timeoutMsg: "El título de la ventana no es el de la hoja",
    });
    const cells = await h.cells();
    expect(cells).toHaveLength(3);
    await expect(cells[0]).toHaveElementClass("markdown");
    await expect(cells[0].$("h1=Hoja de prueba")).toBeExisting();

    await h.waitForOutput(cells[1]);
    expect((await h.resultTexts(cells[1])).at(-1)).toMatch(/=3·x2$/);
    await h.waitForOutput(cells[2]);
    expect((await h.resultTexts(cells[2])).at(-1)).toMatch(/5$/);
  });

  it("la hoja abierta queda en Recientes (config.json)", async () => {
    await browser.waitUntil(() => (h.readConfig().recentFiles ?? []).includes(fs.realpathSync(sheetPath())), {
      timeoutMsg: "La hoja no está en recentFiles",
    });
  });

  it("Ctrl+Z deshace una eliminación aunque el foco caiga en el editor de la celda siguiente", async () => {
    // Las celdas cargadas no tienen historial de edición: tras eliminar, el foco va al editor de
    // la siguiente y Ctrl+Z debe pasar a la hoja (corrección reciente en shortcuts.ts).
    const cells = await h.cells();
    const id = await cells[1].getAttribute("data-cell-id");
    await h.cellAction(cells[1], "Eliminar");
    await browser.waitUntil(async () => (await h.cells()).length === 2, { timeoutMsg: "No se eliminó la celda" });
    await browser.waitUntil(
      async () => browser.execute(() => !!document.activeElement?.closest(".cm-editor")),
      { timeoutMsg: "El foco no quedó en un editor" },
    );
    await browser.keys(["Control", "z"]);
    await browser.waitUntil(async () => (await h.cells()).length === 3, { timeoutMsg: "Ctrl+Z no restauró la celda" });
    const after = await h.cells();
    expect(await after[1].getAttribute("data-cell-id")).toBe(id);
    expect(await h.cellSource(after[1])).toBe("g(x) = x^3\ndiff(g(x), x)");
    expect(await h.cellSource(after[2])).toBe("2 + 3");
  });

  it("Ctrl+S guarda en la misma ruta y el archivo se puede leer", async () => {
    const cell = await h.insertCell("math");
    await h.typeMath(cell, "7*6");
    await h.runFocused(cell);
    expect((await h.resultTexts(cell)).at(-1)).toMatch(/42$/);
    await browser.waitUntil(async () => (await browser.getTitle()).endsWith("• — Jaiden"), {
      timeoutMsg: "La hoja no quedó marcada con cambios sin guardar",
    });

    await browser.keys(["Control", "s"]);
    await expect($("span.txt=Hoja guardada.")).toBeExisting();
    await browser.waitUntil(async () => (await browser.getTitle()) === "Ejemplo E2E — Jaiden", {
      timeoutMsg: "La hoja sigue marcada como modificada",
    });

    const { gzip, sheet } = readSheet(sheetPath());
    expect(gzip).toBe(true); // compressSheets es true por defecto
    expect(sheet).toMatchObject({ format: "jaiden", version: 2, title: "Ejemplo E2E" });
    expect(sheet.cells.map((c) => c.type)).toEqual(["markdown", "math", "math", "math"]);
    expect(sheet.cells[3].source).toBe("7*6");
  });
});
