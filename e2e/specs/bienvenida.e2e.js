// Primer arranque (config.json sin welcomeShown): se abre la hoja de bienvenida.
import { browser, $, expect } from "@wdio/globals";
import * as h from "../helpers.js";

describe("Primer arranque", () => {
  before(h.waitForStartup);

  it("abre la hoja de bienvenida", async () => {
    await expect($('input[aria-label="Título de la hoja"]')).toHaveValue("Bienvenido a Jaiden");
    expect((await h.cells()).length).toBeGreaterThan(3);
    await browser.waitUntil(async () => (await browser.getTitle()) === "Bienvenido a Jaiden — Jaiden", {
      timeoutMsg: "El título de la ventana no es el de la bienvenida",
    });
  });

  it("recuerda que ya se mostró (welcomeShown en config.json)", async () => {
    await browser.waitUntil(() => h.readConfig().welcomeShown === true, {
      timeoutMsg: "config.json no tiene welcomeShown: true",
    });
    // El resto de la config sembrada se conserva.
    expect(h.readConfig()).toMatchObject({ schemaVersion: 2, memoryLimitMb: null, theme: "light" });
  });
});
