// Offscreen PNG rendering of plots and a registry of live plot views (so exports honor the user's zoom/pan).
import { fixedTheme, renderPlot, type PlotItem, type PlotView } from "./plotRender";

interface Live {
  getItem: () => PlotItem;
  getView: () => PlotView;
}

const live = new Map<string, Live>();

export function plotKey(cellId: string, index: number): string {
  return `${cellId}:${index}`;
}

/** Registers a mounted plot; returns the unregister function. */
export function registerPlot(key: string, entry: Live): () => void {
  live.set(key, entry);
  return () => {
    if (live.get(key) === entry) live.delete(key);
  };
}

export function livePlot(key: string): Live | undefined {
  return live.get(key);
}

export interface PngOptions {
  /** Pixel size of the image. */
  width: number;
  height: number;
  theme: "light" | "dark";
  /** Draw a canvas legend with the series labels (default true). */
  legend?: boolean;
  /** Registry key: use that plot's current view (x/y zoom and pan) if it is mounted. */
  key?: string;
}

const SCALE = 2;

/** View of a plot that is not mounted: full x range, automatic y range. */
function defaultView(item: PlotItem): PlotView {
  const x1 = item.xMax > item.xMin ? item.xMax : item.xMin + 1;
  return { x0: item.xMin, x1, data: item.series.map((s) => ({ xs: s.xs, ys: s.ys })), yAuto: true };
}

export async function plotToPngBlob(item: PlotItem, o: PngOptions): Promise<Blob> {
  const liveEntry = o.key ? live.get(o.key) : undefined;
  const view = liveEntry ? liveEntry.getView() : defaultView(item);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(o.width);
  canvas.height = Math.round(o.height);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No se pudo crear el lienzo para el gráfico.");
  renderPlot(ctx, view, {
    width: o.width / SCALE,
    height: o.height / SCALE,
    dpr: SCALE,
    theme: fixedTheme(o.theme),
    legend: o.legend === false ? undefined : item.series.map((s) => s.label),
  });
  const blob: Blob | null = await new Promise((res) => canvas.toBlob(res, "image/png"));
  if (!blob) throw new Error("No se pudo generar la imagen del gráfico.");
  return blob;
}

export async function plotToPngBytes(item: PlotItem, o: PngOptions): Promise<Uint8Array> {
  const blob = await plotToPngBlob(item, o);
  return new Uint8Array(await blob.arrayBuffer());
}

export function currentTheme(): "light" | "dark" {
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

/**
 * Before printing: swaps every mounted plot canvas for a high-res light PNG <img>.
 * Returns a function that restores the canvases.
 */
export async function preparePlotsForPrint(): Promise<() => void> {
  const undo: (() => void)[] = [];
  const canvases = document.querySelectorAll<HTMLCanvasElement>("canvas[data-plot-key]");
  for (const cv of canvases) {
    const entry = live.get(cv.dataset.plotKey ?? "");
    if (!entry) continue;
    try {
      const cssW = cv.clientWidth || 800;
      const cssH = cv.clientHeight || 330;
      const blob = await plotToPngBlob(entry.getItem(), {
        width: 1600,
        height: Math.round((1600 * cssH) / cssW),
        theme: "light",
        legend: false,
        key: cv.dataset.plotKey,
      });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.className = "print-plot";
      img.src = url;
      await img.decode().catch(() => {});
      cv.after(img);
      const prev = cv.style.display;
      cv.style.display = "none";
      undo.push(() => {
        img.remove();
        cv.style.display = prev;
        URL.revokeObjectURL(url);
      });
    } catch {
      /* se imprime el lienzo tal cual */
    }
  }
  return () => undo.forEach((f) => f());
}
