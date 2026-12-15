// Arranque normal (welcomeShown = true): la app abre en la pantalla de Inicio.
import { browser, $, expect } from "@wdio/globals";
import * as h from "../helpers.js";

describe("Arranque en Inicio", () => {
  before(h.waitForStartup);

  it("muestra la pantalla de Inicio y el título de la ventana", async () => {
    await expect($("h1=Inicio")).toBeDisplayed();
    await expect($('button[aria-label="Inicio"]')).toHaveAttribute("aria-pressed", "true");
    await expect($("button=Nueva hoja")).toBeDisplayed();
    expect(await browser.getTitle()).toBe("Sin título — Jaiden");
  });

  it("no muestra la hoja de bienvenida ni toca welcomeShown", async () => {
    expect(await h.cells()).toHaveLength(0);
    expect(h.readConfig().welcomeShown).toBe(true);
  });

  it("Nueva hoja abre una hoja vacía con una celda de cálculo", async () => {
    await $("button=Nueva hoja").click();
    await expect($('input[aria-label="Título de la hoja"]')).toHaveValue("Sin título");
    const cells = await h.cells();
    expect(cells).toHaveLength(1);
    await expect(cells[0]).toHaveElementClass("math");
  });
});
