// Offscreen PNG rendering of plots and a registry of live plot views (so exports honor the user's zoom/pan).
import { fixedTheme, renderPlot, type PlotItem, type PlotView } from "./plotRender";
import type { Plot3DItem } from "./plot3d";

interface Live {
  getItem: () => PlotItem;
  getView: () => PlotView;
}

const live = new Map<string, Live>();

/** Mounted 3D plots: render a PNG of the live scene (keeps the user's camera). */
interface Live3D {
  snapshot: (width: number, height: number, theme: "light" | "dark") => Promise<Blob>;
}
const live3d = new Map<string, Live3D>();

export function registerPlot3D(key: string, entry: Live3D): () => void {
  live3d.set(key, entry);
  return () => {
    if (live3d.get(key) === entry) live3d.delete(key);
  };
}

/** PNG of a 3D plot: the mounted view if any (`o.key`), otherwise a temporary offscreen scene. */
export async function plot3dToPngBlob(item: Plot3DItem, o: PngOptions): Promise<Blob> {
  const entry = o.key ? live3d.get(o.key) : undefined;
  if (entry) return entry.snapshot(o.width, o.height, o.theme);
  const { createScene } = await import("./plot3dScene");
  const canvas = document.createElement("canvas");
  const scene = createScene(canvas, item, { theme: o.theme, wireframe: false });
  try {
    return await scene.snapshot(o.width, o.height, o.theme);
  } finally {
    scene.dispose();
  }
}

/** PNG bytes of any plot item (2D or 3D). */
export async function anyPlotToPngBytes(item: PlotItem | Plot3DItem, o: PngOptions): Promise<Uint8Array> {
  const blob = item.kind === "plot3d" ? await plot3dToPngBlob(item, o) : await plotToPngBlob(item, o);
  return new Uint8Array(await blob.arrayBuffer());
}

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

/** View of a plot that is not mounted: full x range, automatic y range (or the plot cell's manual one). */
function defaultView(item: PlotItem): PlotView {
  const x1 = item.xMax > item.xMin ? item.xMax : item.xMin + 1;
  const data = item.series.map((s) => ({ xs: s.xs, ys: s.ys }));
  if (item.yView) return { x0: item.xMin, x1, data, yAuto: false, yMin: item.yView[0], yMax: item.yView[1] };
  return { x0: item.xMin, x1, data, yAuto: true };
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
    legend: o.legend === false ? undefined : item.series.map((s) => s.name ?? s.label),
    colors: item.series.map((s) => s.color),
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
 * Before printing: swaps every mounted plot canvas for a high-res PNG <img> in the app's
 * current theme (so a dark sheet prints dark). Returns a function that restores the canvases.
 */
export async function preparePlotsForPrint(): Promise<() => void> {
  const undo: (() => void)[] = [];
  const canvases = document.querySelectorAll<HTMLElement>("[data-plot-key]");
  const theme = currentTheme();
  for (const cv of canvases) {
    const k = cv.dataset.plotKey ?? "";
    const entry = live.get(k);
    const entry3 = live3d.get(k);
    if (!entry && !entry3) continue;
    try {
      const cssW = cv.clientWidth || 800;
      const cssH = cv.clientHeight || 330;
      const width = 1600;
      const height = Math.round((1600 * cssH) / cssW);
      const blob = entry3
        ? await entry3.snapshot(width, height, theme)
        : await plotToPngBlob(entry!.getItem(), { width, height, theme, legend: false, key: k });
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
