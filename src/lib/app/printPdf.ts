// "Exportar PDF": the webview prints the sheet (`export_pdf` in src-tauri). While printing,
// the page switches to its print layout (`html.printing`, `ui.printing`) and the plots are
// replaced by images so they come out at print resolution.
import { tick } from "svelte";
import { exportPdf } from "../api";
import { pickPdfPath } from "../sheet/files";
import { sheetBackgroundHex } from "../ui/pdfBackground";
import { preparePlotsForPrint } from "../ui/plotExport";
import { errMsg, showToast, startBusy, ui } from "../ui/state.svelte";

const nextFrames = (n: number) =>
  new Promise<void>((resolve) => {
    const step = (k: number) => (k <= 0 ? resolve() : requestAnimationFrame(() => step(k - 1)));
    step(n);
  });

/** `theme`: the theme in effect when printing starts (after the file dialog). */
export async function exportSheetPdf(title: string, theme: () => "dark" | "light"): Promise<void> {
  if (ui.printing) return;
  let restore = () => {};
  let delay = 0;
  let done = () => {};
  try {
    const p = await pickPdfPath(title || "Sin título");
    if (!p) return;
    done = startBusy("Exportando PDF…", true);
    // Hoja oscura: el PDF lleva el fondo también en los márgenes (pdf_background.rs).
    const background = theme() === "dark" ? sheetBackgroundHex() : null;
    ui.printing = true;
    document.documentElement.classList.add("printing");
    await tick();
    restore = await preparePlotsForPrint();
    await nextFrames(2);
    const r = await exportPdf(p, background ?? undefined);
    if (r.direct) showToast(`PDF guardado en ${p}`, "success", 4500);
    else {
      delay = 1500;
      showToast('Se abrió el diálogo de impresión: elige "Guardar como PDF".', "info", 6000);
    }
  } catch (e) {
    showToast(errMsg(e), "error");
  } finally {
    if (delay) await new Promise((r) => setTimeout(r, delay));
    restore();
    document.documentElement.classList.remove("printing");
    ui.printing = false;
    done();
  }
}
