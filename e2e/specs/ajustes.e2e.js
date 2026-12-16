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

  it("la opción «Buscar actualizaciones al iniciar» se guarda en config.json", async () => {
    await h.chooseMenuItem(await moreMenu(), "Ajustes…");
    const dialog = await $('[role="dialog"][aria-label="Ajustes"]');
    const toggle = await dialog.$("label*=Buscar actualizaciones al iniciar").$('input[type="checkbox"]');
    await toggle.scrollIntoView();
    expect(await toggle.isSelected()).toBe(true);
    await toggle.click();
    await browser.waitUntil(() => h.readConfig().checkUpdates === false, { timeoutMsg: "config.json no guardó checkUpdates" });
    await toggle.click();
    await browser.waitUntil(() => h.readConfig().checkUpdates === true, { timeoutMsg: "config.json no volvió a checkUpdates" });
    await browser.keys("Escape");
    await expect(dialog).not.toBeExisting();
  });

  it("«Acerca de Jaiden» muestra la versión y la instalación, sin buscar actualizaciones (JAIDEN_DISABLE_UPDATES)", async () => {
    await h.chooseMenuItem(await moreMenu(), "Acerca de Jaiden");
    const dialog = await $('[role="dialog"][aria-label="Acerca de Jaiden"]');
    await expect(dialog).toBeDisplayed();
    await expect(dialog.$("p*=Versión")).toHaveText(/^Versión \d+\.\d+\.\d+/);
    // Binario sin empaquetar: ni AppImage ni paquete.
    await expect(dialog.$("span*=Compilado desde el código")).toBeExisting();
    await expect(dialog.$("span*=Desactivadas en esta instalación")).toBeExisting();
    await expect(dialog.$("button*=Informar un problema")).toBeExisting();
    await browser.keys("Escape");
    await expect(dialog).not.toBeExisting();

    // Desde el menú: avisa de que están desactivadas y no hace ninguna petición.
    await h.chooseMenuItem(await moreMenu(), "Buscar actualizaciones");
    await expect($(".toast*=JAIDEN_DISABLE_UPDATES")).toBeDisplayed();
    // La comprobación automática tampoco corrió (no anotó la fecha).
    expect(h.readConfig().lastUpdateCheck ?? null).toBe(null);
  });
});
