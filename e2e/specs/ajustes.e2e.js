// Ajustes y tema de la aplicación.
import { browser, $, expect } from "@wdio/globals";
import * as h from "../helpers.js";

const theme = () => browser.execute(() => document.documentElement.dataset.theme);
const moreMenu = () => $('button[aria-label="Más opciones"]');

describe("Ajustes y tema", () => {
  before(async () => {
    await h.waitForStartup();
    await h.newSheet();
  });

  it("abre y cierra el diálogo de Ajustes", async () => {
    await h.chooseMenuItem(await moreMenu(), "Ajustes…");
    const dialog = await $('[role="dialog"][aria-label="Ajustes"]');
    await expect(dialog).toBeDisplayed();
    await expect(dialog.$('[role="radiogroup"][aria-label="Tema"]')).toBeExisting();
    // Aislamiento: sin bus de sesión no hay llavero del SO; las claves de IA irían a memoria.
    await expect(dialog.$("p*=Las llaves viven solo en memoria")).toBeExisting();
    await dialog.$('button[aria-label="Cerrar"]').click();
    await expect(dialog).not.toBeExisting();

    // Escape también lo cierra.
    await h.chooseMenuItem(await moreMenu(), "Ajustes…");
    await expect($('[role="dialog"][aria-label="Ajustes"]')).toBeDisplayed();
    await browser.keys("Escape");
    await expect($('[role="dialog"][aria-label="Ajustes"]')).not.toBeExisting();
  });

  it("el menú alterna el tema (data-theme) y lo guarda en config.json", async () => {
    expect(await theme()).toBe("light");
    await h.chooseMenuItem(await moreMenu(), "Tema oscuro");
    await browser.waitUntil(async () => (await theme()) === "dark", { timeoutMsg: "No cambió a oscuro" });
    await browser.waitUntil(() => h.readConfig().theme === "dark", { timeoutMsg: "config.json no guardó el tema" });

    await h.chooseMenuItem(await moreMenu(), "Tema claro");
    await browser.waitUntil(async () => (await theme()) === "light", { timeoutMsg: "No volvió a claro" });
    await browser.waitUntil(() => h.readConfig().theme === "light", { timeoutMsg: "config.json no guardó el tema" });
  });
});
