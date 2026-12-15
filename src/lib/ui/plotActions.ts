// "Copiar como imagen" and "Guardar PNG" of the plot toolbars (2D and 3D).
import { save } from "@tauri-apps/plugin-dialog";
import { writeBinary } from "../api";
import { errMsg, showToast } from "./state.svelte";

/** Copies the PNG that `render` produces to the clipboard. */
export async function copyPlotPng(render: () => Promise<Blob>): Promise<void> {
  try {
    const blob = await render();
    if (!navigator.clipboard || typeof ClipboardItem === "undefined") throw new Error();
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
    showToast("Gráfico copiado al portapapeles.", "success", 2500);
  } catch {
    showToast("No se pudo copiar el gráfico al portapapeles.", "error");
  }
}

/** Asks where to save and writes the PNG that `render` produces (rendered after the dialog). */
export async function savePlotPng(render: () => Promise<Uint8Array>): Promise<void> {
  try {
    const selected = await save({
      title: "Guardar gráfico",
      defaultPath: "grafico.png",
      filters: [{ name: "Imagen PNG", extensions: ["png"] }],
    });
    if (!selected) return;
    const path = selected.toLowerCase().endsWith(".png") ? selected : `${selected}.png`;
    await writeBinary(path, await render());
    showToast(`Gráfico guardado en ${path}`, "success", 3500);
  } catch (e) {
    showToast(errMsg(e), "error");
  }
}
