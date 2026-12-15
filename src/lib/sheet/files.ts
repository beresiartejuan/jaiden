// File dialogs and sheet file I/O. Reads/writes go through ../api.
import { open, save } from "@tauri-apps/plugin-dialog";
import { readSheet, writeBinary, writeSheet } from "../api";
import type { CellOutput, Sheet } from "../types";
import { parseSheet, serializeSheet } from "./model";
import { exportMarkdown, importMarkdown } from "./markdown";

const JAIDEN_EXT = ".jaiden";
const MARKDOWN_EXT_RE = /\.(md|markdown)$/i;
const DEFAULT_TITLE = "Sin título";

const JAIDEN_FILTER = { name: "Hojas Jaiden", extensions: ["jaiden"] };
const MARKDOWN_FILTER = { name: "Markdown", extensions: ["md", "markdown"] };

export function titleFromPath(path: string): string {
  const segments = path.split(/[\\/]/);
  let base = segments[segments.length - 1] ?? "";
  const dot = base.lastIndexOf(".");
  if (dot > 0) base = base.slice(0, dot);
  return base.trim() || DEFAULT_TITLE;
}

/** A sheet read from disk. A Markdown import has no .jaiden path to save back to. */
export interface OpenedSheet {
  sheet: Sheet;
  path: string;
  kind: "jaiden" | "markdown";
}

/** `onpicked` runs once the user chose a file (before reading it), e.g. to show a loader. */
export async function openSheetDialog(onpicked?: () => void): Promise<OpenedSheet | null> {
  const selected = await open({
    title: "Abrir hoja",
    multiple: false,
    filters: [JAIDEN_FILTER, MARKDOWN_FILTER],
  });
  if (!selected) return null;
  onpicked?.();
  return openSheetPath(selected);
}

/** Reads and parses the sheet at `path` (.jaiden, or Markdown by extension). */
export async function openSheetPath(path: string): Promise<OpenedSheet> {
  const text = await readSheet(path);
  if (MARKDOWN_EXT_RE.test(path)) {
    return { sheet: importMarkdown(text, titleFromPath(path)), path, kind: "markdown" };
  }
  return { sheet: parseSheet(text), path, kind: "jaiden" };
}

/** Writes the sheet as .jaiden JSON (gzip + compact when `compress`). Refuses Markdown paths so a .md file is never overwritten with JSON. */
export async function saveSheet(sheet: Sheet, path: string, compress = false): Promise<void> {
  if (MARKDOWN_EXT_RE.test(path)) {
    throw new Error('Esta hoja se guarda como .jaiden. Usa "Guardar como" para elegir otro archivo.');
  }
  await writeSheet(path, serializeSheet(sheet, compress), compress);
}

/** Asks for a path, saves the sheet there (.jaiden extension enforced) and returns it; null if cancelled. */
export async function saveSheetAsDialog(
  sheet: Sheet,
  defaultName?: string,
  compress = false,
  onpicked?: () => void,
): Promise<string | null> {
  const selected = await save({
    title: "Guardar hoja como",
    defaultPath: withExtension(sanitizeFileName(defaultName ?? sheet.title), JAIDEN_EXT),
    filters: [JAIDEN_FILTER],
  });
  if (!selected) return null;

  const path = withExtension(selected, JAIDEN_EXT);
  onpicked?.();
  await saveSheet(sheet, path, compress);
  return path;
}

/**
 * Asks for a path and writes the sheet as Markdown; returns the path, or null if cancelled.
 * With `plotPng`, each plot is also written as PNG into `<basename>_archivos/` next to the file
 * and referenced from the Markdown with a relative path.
 */
export async function exportMarkdownDialog(
  sheet: Sheet,
  outputs?: Record<string, CellOutput>,
  options?: { plotPng?: (cellId: string, itemIndex: number) => Promise<Uint8Array>; onpicked?: () => void },
): Promise<string | null> {
  const selected = await save({
    title: "Exportar a Markdown",
    defaultPath: `${sanitizeFileName(sheet.title)}.md`,
    filters: [MARKDOWN_FILTER],
  });
  if (!selected) return null;

  const path = MARKDOWN_EXT_RE.test(selected) ? selected : `${selected}.md`;
  options?.onpicked?.();
  const images = new Map<string, string>();
  if (options?.plotPng && outputs) {
    const sep = Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\"));
    const dir = path.slice(0, sep + 1);
    const folder = `${path.slice(sep + 1).replace(MARKDOWN_EXT_RE, "")}_archivos`;
    let n = 0;
    for (const cell of sheet.cells) {
      const items = cell.type === "math" ? (outputs[cell.id]?.items ?? []) : [];
      for (const [i, item] of items.entries()) {
        if (item.kind !== "plot" && item.kind !== "plot3d") continue;
        const rel = `${folder}/grafico-${++n}.png`;
        await writeBinary(`${dir}${rel}`, await options.plotPng(cell.id, i));
        images.set(`${cell.id}:${i}`, rel);
      }
    }
  }
  // Markdown is never compressed.
  await writeSheet(path, exportMarkdown(sheet, outputs, { plotImage: (id, i) => images.get(`${id}:${i}`) }), false);
  return path;
}

/** Asks where to save the PDF (.pdf enforced); null if cancelled. */
export async function pickPdfPath(title: string): Promise<string | null> {
  const selected = await save({
    title: "Exportar a PDF",
    defaultPath: withExtension(sanitizeFileName(title), ".pdf"),
    filters: [{ name: "PDF", extensions: ["pdf"] }],
  });
  return selected ? withExtension(selected, ".pdf") : null;
}

function withExtension(path: string, ext: string): string {
  return path.toLowerCase().endsWith(ext) ? path : path + ext;
}

function sanitizeFileName(name: string): string {
  return name.replace(/[\\/:*?"<>|]/g, "_").trim() || DEFAULT_TITLE;
}
