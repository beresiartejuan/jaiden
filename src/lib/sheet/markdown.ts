// Markdown export/import of sheets. See docs/ARCHITECTURE.md ("Formato de hoja").
import { DEFAULT_SETTINGS, type Cell, type CellOutput, type OutputItem, type Sheet } from "../types";
import { makeSheet, newCell, newPlotCell } from "./model";
import { decoratePlotOutput, parsePlotCommand, specFromJson, specToJson } from "./plotSpec";

const HEADER = "<!-- jaiden v1 -->";
const HEADER_RE = /^<!--\s*jaiden v\d+\s*-->$/;
const OUTPUT_START = "<!-- output -->";
const OUTPUT_END = "<!-- /output -->";
const MATH_FENCE_RE = /^(`{3,})\s*(nerdamer|math-cell)(\s+isolated)?\s*$/;
/** A plot cell: its `plot` object as JSON (or, written by hand, a plot/plot3d command). */
const PLOT_FENCE_RE = /^(`{3,})\s*jaiden-plot\s*$/;
const GENERIC_FENCE_RE = /^(`{3,})/;
const HEADING_RE = /^#[ \t]+(.+?)[ \t]*$/;
const FALLBACK_TITLE = "Importado";

export interface ExportMarkdownOptions {
  /** Relative path of the image file for the plot at `itemIndex` of cell `cellId`; undefined = no image (text placeholder). */
  plotImage?: (cellId: string, itemIndex: number) => string | undefined;
}

export function exportMarkdown(
  sheet: Sheet,
  outputs: Record<string, CellOutput> = {},
  options: ExportMarkdownOptions = {},
): string {
  const blocks: string[] = [HEADER];
  for (const cell of sheet.cells) {
    if (cell.type === "markdown") {
      const text = cell.source.trim();
      if (text !== "") blocks.push(text);
      continue;
    }
    if (cell.type === "plot" && cell.plot) {
      blocks.push(plotBlock(JSON.stringify(specToJson(cell.plot), null, 2)));
    } else if (cell.type !== "math") {
      blocks.push(unknownCellBlock(cell.type, cell.source));
      continue;
    } else {
      blocks.push(mathBlock(cell.source, cell.isolated === true));
    }
    const raw = outputs[cell.id];
    const output = raw && cell.plot ? decoratePlotOutput(raw, cell.plot) : raw;
    if (output && output.items.length > 0) {
      blocks.push(outputBlock(output.items, (i) => options.plotImage?.(cell.id, i)));
    }
  }
  return blocks.join("\n\n") + "\n";
}

export function importMarkdown(text: string, title?: string): Sheet {
  const cells: Cell[] = [];
  let heading: string | undefined;
  let textLines: string[] = [];
  let inOutput = false;
  let mathFence: { ticks: string; body: string[]; isolated: boolean; plot: boolean } | null = null;
  let textFence: string | null = null;

  const flushText = () => {
    const body = textLines.join("\n").trim();
    textLines = [];
    if (body !== "") cells.push(newCell("markdown", body));
  };

  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  for (const line of lines) {
    // Inside a nerdamer block: everything up to the closing fence is code.
    if (mathFence !== null) {
      if (isClosingFence(line, mathFence.ticks)) {
        cells.push(fencedCell(mathFence));
        mathFence = null;
      } else {
        mathFence.body.push(line);
      }
      continue;
    }

    const trimmed = line.trim();

    // Inside any other fenced code: keep verbatim as markdown text.
    if (textFence !== null) {
      textLines.push(line);
      if (isClosingFence(line, textFence)) textFence = null;
      continue;
    }

    if (inOutput) {
      if (trimmed === OUTPUT_END) inOutput = false;
      continue;
    }
    if (trimmed === OUTPUT_START) {
      inOutput = true;
      continue;
    }
    if (HEADER_RE.test(trimmed)) continue;

    const mathOpen = MATH_FENCE_RE.exec(trimmed);
    if (mathOpen) {
      flushText();
      mathFence = { ticks: mathOpen[1], body: [], isolated: mathOpen[3] !== undefined, plot: false };
      continue;
    }

    const plotOpen = PLOT_FENCE_RE.exec(trimmed);
    if (plotOpen) {
      flushText();
      mathFence = { ticks: plotOpen[1], body: [], isolated: false, plot: true };
      continue;
    }

    const genericOpen = GENERIC_FENCE_RE.exec(trimmed);
    if (genericOpen) {
      textFence = genericOpen[1];
      textLines.push(line);
      continue;
    }

    if (heading === undefined) {
      const match = HEADING_RE.exec(line);
      if (match) heading = match[1];
    }
    textLines.push(line);
  }

  if (mathFence !== null) {
    // Unclosed block at end of file: keep what was written.
    cells.push(fencedCell(mathFence));
  }
  flushText();

  const sheetTitle = title || heading || FALLBACK_TITLE;
  return makeSheet(sheetTitle, cells);
}

function fencedCell(f: { body: string[]; isolated: boolean; plot: boolean }): Cell {
  const body = f.body.join("\n");
  if (f.plot) {
    let spec = null;
    try {
      spec = specFromJson(JSON.parse(body));
    } catch {
      spec = parsePlotCommand(body);
    }
    // Unreadable: keep the text as a math cell rather than losing it.
    return spec ? newPlotCell(spec, DEFAULT_SETTINGS) : newCell("math", body);
  }
  const c = newCell("math", body);
  if (f.isolated) c.isolated = true;
  return c;
}

/** A cell type this version does not know: an HTML comment marker plus the source in a fence. */
function unknownCellBlock(type: string, source: string): string {
  const fence = fenceFor(source);
  const body = source === "" ? [] : source.split("\n");
  const safeType = type.replace(/[^A-Za-z0-9_.-]/g, "_");
  return [`<!-- jaiden:cell type=${safeType} -->`, fence, ...body, fence].join("\n");
}

function plotBlock(json: string): string {
  const fence = fenceFor(json);
  return [`${fence}jaiden-plot`, ...json.split("\n"), fence].join("\n");
}

function mathBlock(source: string, isolated = false): string {
  const fence = fenceFor(source);
  const body = source === "" ? [] : source.split("\n");
  return [`${fence}nerdamer${isolated ? " isolated" : ""}`, ...body, fence].join("\n");
}

/** A fence longer than any backtick run in the source, so the source cannot close it early. */
function fenceFor(source: string): string {
  let longest = 0;
  for (const match of source.matchAll(/`+/g)) {
    longest = Math.max(longest, match[0].length);
  }
  return "`".repeat(Math.max(3, longest + 1));
}

function isClosingFence(line: string, ticks: string): boolean {
  const trimmed = line.trim();
  return trimmed.length >= ticks.length && /^`+$/.test(trimmed);
}

function outputBlock(items: OutputItem[], imageFor: (itemIndex: number) => string | undefined): string {
  const body = items.map((item, i) => renderItem(item, imageFor(i))).join("\n\n");
  return [OUTPUT_START, body, OUTPUT_END].join("\n");
}

function renderItem(item: OutputItem, image?: string): string {
  switch (item.kind) {
    case "result": {
      // No inputLatex: the latex already carries its own relation (≈, ⟺), as on screen.
      const eq = item.inputLatex ? `${item.inputLatex} = ${item.latex}` : item.latex;
      const lines = [`$$ ${eq} $$`];
      if (item.decimal) lines.push(` ≈ ${item.decimal}`);
      if (item.note) lines.push("", `> ℹ️ ${item.note}`);
      return lines.join("\n");
    }
    case "assign":
      return `$$ ${item.latex} $$`;
    case "numeric":
      return `$$ ${item.latex} ${item.value} $$`;
    case "plot": {
      const labels = item.series.map((s) => s.label).join(", ");
      if (image) {
        const alt = `Gráfico de ${labels}`.replace(/[[\]]/g, "\\$&");
        const target = /[\s()]/.test(image) ? `<${image}>` : image;
        return `![${alt}](${target})`;
      }
      return `_Gráfico de ${labels} en [${item.xMin}, ${item.xMax}]_`;
    }
    case "plot3d": {
      const labels = item.series.map((s) => s.label).join(", ");
      if (image) {
        const alt = `Superficie 3D de ${labels}`.replace(/[[\]]/g, "\\$&");
        const target = /[\s()]/.test(image) ? `<${image}>` : image;
        return `![${alt}](${target})`;
      }
      return `_Superficie 3D de ${labels} en ${item.xVar} ∈ [${item.xMin}, ${item.xMax}], ${item.yVar} ∈ [${item.yMin}, ${item.yMax}]_`;
    }
    case "error":
      return item.line > 0 ? `> ⚠️ Línea ${item.line}: ${item.message}` : `> ⚠️ ${item.message}`;
  }
}
