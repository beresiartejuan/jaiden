// Serializes the current sheet as plain text for the model. Pure: no UI, no engine.
import { isRunnableCell, type Cell, type CellOutput, type OutputItem } from "../types";
import { describeParams, specToJson } from "../sheet/plotSpec";

export const DEFAULT_CONTEXT_BUDGET = 60_000;

export interface ContextInput {
  title: string;
  imaginaryUnit: string;
  cells: Cell[];
  outputs: Record<string, CellOutput | undefined>;
  /** Id of the focused/selected cell, if any. */
  focusedId: string | null;
  /** Max characters of the whole serialization (default 60 000). */
  budget?: number;
}

function num(v: number): string {
  return Number.isFinite(v) ? String(Number(v.toPrecision(12))) : String(v);
}

/** One output item as a single plain-text line. */
export function formatOutputItem(item: OutputItem): string {
  switch (item.kind) {
    case "result": {
      const base = item.decimal ? `${item.text} (≈ ${item.decimal})` : item.text;
      return item.note ? `${base} [nota: ${item.note}]` : base;
    }
    case "assign":
      return item.latex;
    case "numeric":
      return `${num(item.value)} ± ${item.errorEstimate.toExponential(1)}`;
    case "error":
      return `Error línea ${item.line}: ${item.message}`;
    case "plot3d": {
      let lo = Infinity;
      let hi = -Infinity;
      for (const s of item.series) {
        for (const z of s.zs) {
          if (z === null || !Number.isFinite(z)) continue;
          if (z < lo) lo = z;
          if (z > hi) hi = z;
        }
      }
      const zr = lo <= hi ? `, z entre ${num(lo)} y ${num(hi)}` : ", sin valores finitos";
      return `Superficie 3D de ${item.series.map((s) => s.label).join(", ")} en ${item.xVar} ∈ [${num(item.xMin)}, ${num(item.xMax)}], ${item.yVar} ∈ [${num(item.yMin)}, ${num(item.yMax)}]${zr}`;
    }
    case "plot":
      return `Gráfico de ${item.series.map((s) => s.label).join(", ")} en [${num(item.xMin)}, ${num(item.xMax)}]`;
  }
}

function kindOf(cell: Cell): string {
  if (cell.type === "math") return cell.isolated ? "cálculo, aislada" : "cálculo";
  if (cell.type === "markdown") return "texto";
  if (cell.type === "plot") return cell.plot ? "gráfico" : "gráfico ilegible, solo lectura";
  return `tipo «${cell.type}» no soportado`;
}

export function formatCell(cell: Cell, n: number, output: CellOutput | undefined, focused: boolean): string {
  const head = `[${n}] (${kindOf(cell)})${focused ? " <- CELDA ENFOCADA" : ""}`;
  const src = cell.source.trim() === "" ? "(vacía)" : cell.source;
  let out = `${head}\n${src}`;
  // A plot cell is a form: its spec (what edit_cell's «plot» replaces); the line above is its command.
  if (cell.type === "plot" && cell.plot) {
    out += `\nFormulario: ${JSON.stringify(specToJson(cell.plot))}`;
    const item = output?.items.find((it) => it.kind === "plot" || it.kind === "plot3d");
    const names = item && (item.kind === "plot" || item.kind === "plot3d") ? (item.params ?? []) : [];
    if (names.length) out += `\nConstantes (deslizadores): ${describeParams(cell.plot, names)}`;
  }
  if (isRunnableCell(cell)) {
    if (!output) out += "\nResultados: (sin ejecutar)";
    else if (output.items.length === 0) out += "\nResultados: (ninguno)";
    else out += "\nResultados:\n" + output.items.map((it) => `  - ${formatOutputItem(it)}`).join("\n");
  }
  return out;
}

function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  return s.slice(0, Math.max(0, max - 20)) + "\n[... recortado ...]";
}

/** Plain-text sheet for the system prompt. */
export function serializeSheet(input: ContextInput): string {
  const budget = input.budget ?? DEFAULT_CONTEXT_BUDGET;
  const { cells } = input;
  const focusIdx = input.focusedId ? cells.findIndex((c) => c.id === input.focusedId) : -1;

  const header =
    `Título de la hoja: ${input.title.trim() || "Sin título"}\n` +
    `Unidad imaginaria: ${input.imaginaryUnit}\n` +
    `Celdas: ${cells.length}` +
    (focusIdx >= 0 ? ` (enfocada: [${focusIdx + 1}])` : " (ninguna enfocada)") +
    "\n";

  const blocks = cells.map((c, i) => formatCell(c, i + 1, input.outputs[c.id], i === focusIdx));
  const SEP = "\n\n";
  const total = header.length + blocks.reduce((a, b) => a + b.length + SEP.length, 0);
  if (total <= budget) return header + (blocks.length ? SEP + blocks.join(SEP) : "");

  // Over budget: the focused cell and its neighbours first, then by distance to it.
  const center = focusIdx >= 0 ? focusIdx : 0;
  const order = blocks
    .map((_, i) => i)
    .sort((a, b) => Math.abs(a - center) - Math.abs(b - center) || a - b);
  const NOTE_RESERVE = 200;
  let remaining = budget - header.length - NOTE_RESERVE;
  const kept = new Map<number, string>();
  for (const i of order) {
    const cost = blocks[i].length + SEP.length;
    if (cost <= remaining) {
      kept.set(i, blocks[i]);
      remaining -= cost;
    } else if (i === focusIdx && remaining > 100) {
      kept.set(i, truncate(blocks[i], remaining - SEP.length));
      remaining = 0;
    }
  }

  const parts: string[] = [];
  let i = 0;
  while (i < cells.length) {
    if (kept.has(i)) {
      parts.push(kept.get(i)!);
      i++;
    } else {
      let j = i;
      while (j < cells.length && !kept.has(j)) j++;
      parts.push(j - i === 1 ? `[... celda ${i + 1} omitida por tamaño ...]` : `[... celdas ${i + 1}–${j} omitidas por tamaño ...]`);
      i = j;
    }
  }
  return header + SEP + parts.join(SEP);
}
