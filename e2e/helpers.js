// Ayudantes compartidos por las pruebas E2E.
import fs from "node:fs";
import path from "node:path";
import { browser, $, $$ } from "@wdio/globals";

/** Espera a que termine el arranque (desaparece el indicador «Cargando»). */
export async function waitForStartup() {
  await browser.waitUntil(async () => (await $$(".boot")).length === 0 && (await $(".app").isExisting()), {
    timeout: 20000,
    timeoutMsg: "La app no terminó de arrancar",
  });
}

/** Desde el Inicio, abre una hoja nueva (Ctrl+N) y espera la hoja vacía. */
export async function newSheet() {
  await browser.keys(["Control", "n"]);
  await browser.waitUntil(async () => (await $("main .sheet")).isExisting(), { timeoutMsg: "No apareció la hoja nueva" });
}

export const cells = () => $$("main .cell");

export async function cellAt(i) {
  await browser.waitUntil(async () => (await cells()).length > i, { timeoutMsg: `No hay celda ${i}` });
  return (await cells())[i];
}

/** Inserta una celda desde el insertador del final («Cálculo», «Texto» o «Gráfico»). */
export async function insertCell(kind) {
  const before = (await cells()).length;
  const ins = await $$("main .ins.always");
  const last = ins[ins.length - 1];
  const label = { math: "Cálculo", markdown: "Texto", plot: "Gráfico" }[kind];
  await last.$(`button*=${label}`).click();
  await browser.waitUntil(async () => (await cells()).length === before + 1, { timeoutMsg: "No se insertó la celda" });
  return (await cells())[before];
}

/** Enfoca el editor (CodeMirror, de carga diferida) dentro de `scope`. */
export async function focusEditor(scope) {
  const content = await scope.$(".cm-content");
  if (await content.isExisting()) await content.click();
  else await (await scope.$(".cm-static")).click();
  await browser.waitUntil(async () => browser.execute((el) => !!el.querySelector(".cm-editor.cm-focused"), scope), {
    timeoutMsg: "El editor no tomó el foco",
  });
}

/** Espera a que no haya lista de autocompletado abierta (Enter la aceptaría). */
async function noCompletions() {
  await browser.waitUntil(async () => (await $$(".cm-tooltip-autocomplete")).length === 0, {
    timeout: 3000,
    timeoutMsg: "La lista de autocompletado sigue abierta",
  });
}

/** Escribe en el editor de `scope` (celda de cálculo o campo); `\n` separa líneas. */
export async function typeMath(scope, text) {
  await focusEditor(scope);
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    if (i > 0) {
      await noCompletions();
      await browser.keys("Enter");
    }
    // Tecla a tecla: enviada de golpe, WebKitWebDriver pierde letras repetidas («diff» → «dif»).
    for (const ch of lines[i]) await browser.keys(ch);
  }
}

/** Fuente de una celda de cálculo (la copia para imprimir, oculta en pantalla, es el modelo). */
export async function cellSource(cell) {
  return browser.execute((el) => el.querySelector("pre.print-src")?.textContent ?? null, cell);
}

/** Ctrl+Enter en el editor enfocado y espera la salida de la celda. */
export async function runFocused(cell) {
  await browser.keys(["Control", "Enter"]);
  await waitForOutput(cell);
}

export async function waitForOutput(cell) {
  await browser.waitUntil(
    async () => (await cell.$(".outs").isExisting()) && !(await cell.getAttribute("class")).split(" ").includes("running"),
    { timeout: 20000, timeoutMsg: "La celda no produjo salida" },
  );
}

/** Texto visible de los resultados (HTML de KaTeX, sin la anotación MathML), normalizado. */
export async function resultTexts(cell) {
  const texts = await browser.execute(
    (el) => [...el.querySelectorAll(".outs .row .main .katex-html")].map((k) => k.textContent),
    cell,
  );
  return texts.map(normalize);
}

export async function decimalPills(cell) {
  return browser.execute((el) => [...el.querySelectorAll(".outs .pill")].map((p) => p.textContent.trim()), cell);
}

export async function errorMessages(cell) {
  return browser.execute((el) => [...el.querySelectorAll(".outs .error .msg")].map((p) => p.textContent.trim()), cell);
}

/** Puntos de multiplicación de KaTeX → «·», sin espacios. */
export function normalize(s) {
  return s.replace(/[⋅∙·]/g, "·").replace(/\s+/g, "");
}

/** Abre un menú desplegable (Menu.svelte) y elige una opción por su texto. */
export async function chooseMenuItem(trigger, text) {
  await trigger.click();
  const item = await $('[role="menu"]').$(`button*=${text}`);
  await item.waitForClickable();
  await item.click();
}

/** Acción del menú ⋯ de una celda (su barra solo aparece al pasar el ratón o con la celda elegida). */
export async function cellAction(cell, text) {
  await cell.click(); // elige la celda (foco dentro): se muestra su barra
  const trigger = await cell.$('button[aria-label="Acciones de la celda"]');
  await trigger.waitForClickable();
  await chooseMenuItem(trigger, text);
}

/** Píxeles pintados de un canvas 2D (getImageData dentro del WebView). */
export async function paintedPixels(canvas) {
  return browser.execute((c) => {
    const ctx = c.getContext("2d");
    if (!ctx || c.width === 0 || c.height === 0) return { painted: 0, colors: 0, width: c.width, height: c.height };
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    const colors = new Set();
    let painted = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] > 0) {
        painted++;
        if (colors.size < 64) colors.add(`${d[i]},${d[i + 1]},${d[i + 2]}`);
      }
    }
    return { painted, colors: colors.size, width: c.width, height: c.height };
  }, canvas);
}

/** Carpetas de la sesión (las crea wdio.conf.js para cada archivo de pruebas). */
export const sessionDir = () => process.env.JAIDEN_E2E_SESSION_DIR;
export const configDir = () => process.env.JAIDEN_E2E_CONFIG_DIR;

export function readConfig() {
  return JSON.parse(fs.readFileSync(path.join(configDir(), "config.json"), "utf8"));
}
