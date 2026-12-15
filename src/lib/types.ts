// Shared types. This file is the frontend contract between engine/, sheet/,
// components/, app/ and App.svelte. Change only by agreement (see docs/ARCHITECTURE.md).

export interface Settings {
  /** Show decimal approximation next to the exact result. */
  showDecimal: boolean;
  /** Significant digits for decimal approximations. */
  precision: number;
  /** Number of samples per plotted series. */
  plotSamples: number;
  /** Default range when plot() is called without one. */
  plotXMin: number;
  plotXMax: number;
  /** Run a cell automatically when it loses focus. */
  autoRun: boolean;
  /** Symbol for the imaginary unit √-1 (default "i"; "j" is common in engineering). */
  imaginaryUnit: string;
  /** Block Nerdamer builtin function names (sin, diff, ...) as variable or function names. */
  protectBuiltins: boolean;
  /** Also block single-letter builtins (C, S) as variables. Only applies when protectBuiltins is on. */
  protectShortNames: boolean;
  /** User list of extra names that cannot be assigned. */
  protectedNames: string[];
  theme: "dark" | "light";
}

/** Maximum length of Settings.protectedNames. */
export const MAX_PROTECTED_NAMES = 50;

/** A valid name for protectedNames (same identifier rule as the engine). */
export const PROTECTED_NAME_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;

export const DEFAULT_SETTINGS: Settings = {
  showDecimal: true,
  precision: 10,
  plotSamples: 1000,
  plotXMin: -10,
  plotXMax: 10,
  autoRun: false,
  imaginaryUnit: "i",
  protectBuiltins: true,
  protectShortNames: false,
  protectedNames: [],
  theme: "dark",
};

/** Per-sheet settings that can be set as app-wide defaults for new sheets (everything but the theme). */
export type SheetDefaults = Omit<Settings, "theme">;

export type ThemePref = "dark" | "light" | "system";

/** App-level configuration owned by Rust (`config.json`, see docs/ARCHITECTURE.md). */
import type { Group } from "./home/library";

export interface AppConfig {
  schemaVersion: number;
  /** Effective memory limit (MB); null = no limit. */
  memoryLimitMb: number | null;
  theme: ThemePref;
  /** Write .jaiden files as gzip. */
  compressSheets: boolean;
  /** Settings applied to new sheets. */
  sheetDefaults: SheetDefaults;
  /** Most recent first, at most 30. */
  recentFiles: string[];
  /** The welcome sheet was already shown (first launch). */
  welcomeShown: boolean;
  /** Virtual collections of sheets (home screen). Files stay where they are. */
  groups: Group[];
  /** Favourite sheets, newest pin first. */
  pinned: string[];
}

export type CellType = "markdown" | "math";

export interface Cell {
  id: string;
  /** "math" | "markdown"; any other string is a cell type from a newer Jaiden (kept, read-only). */
  type: CellType | (string & {});
  source: string;
  /** Math cell that runs in a blank context: it neither sees nor changes the other cells' variables. */
  isolated?: boolean;
  /** Unknown keys of the cell in the file (docs/FORMAT.md): preserved on save. */
  extra?: Record<string, unknown>;
}

/** True for cell types this version knows how to run/edit. */
export const isKnownCellType = (t: string): t is CellType => t === "math" || t === "markdown";

export interface Sheet {
  format: "jaiden";
  version: 2;
  title: string;
  settings: Settings;
  cells: Cell[];
  /** `meta` object of the file (free-form; `generator` is rewritten on save). */
  meta?: Record<string, unknown>;
  /** Reserved `attachments` object of the file, preserved untouched. */
  attachments?: Record<string, unknown>;
  /** Unknown top-level keys of the file, preserved on save. */
  extra?: Record<string, unknown>;
}

// ---------- Engine output ----------

export interface PlotSeries {
  /** Expression as typed by the user, e.g. "f(x)". */
  label: string;
  /** LaTeX of the expanded expression (for the legend). */
  latex: string;
  /** Expanded expression in the Rust evaluator syntax (used to re-sample on zoom/pan). */
  expr: string;
  xs: number[];
  /** null = undefined / non-finite: break the line here. */
  ys: (number | null)[];
}

export interface SurfaceSeries {
  /** Expression as typed by the user, e.g. "f(x, y)". */
  label: string;
  latex: string;
  /** Expanded expression in the Rust evaluator syntax. */
  expr: string;
  nx: number;
  ny: number;
  xs: number[];
  ys: number[];
  /** Row-major (`j * nx + i`), length nx * ny; null = undefined / non-finite (a hole). */
  zs: (number | null)[];
}

export type OutputItem =
  /** Plain expression evaluated by Nerdamer. */
  | {
      kind: "result";
      line: number;
      inputLatex: string;
      latex: string;
      text: string;
      decimal?: string;
      /** Informative (non-error) note, e.g. Nerdamer returned the limit/integral unevaluated. */
      note?: string;
    }
  /** `a = 3` or `f(x) = x^2`. */
  | { kind: "assign"; line: number; latex: string }
  /** `plot(...)`. */
  | {
      kind: "plot";
      line: number;
      variable: string;
      xMin: number;
      xMax: number;
      /** Numeric values of other variables used by the series (passed back to sampleFunction). */
      vars: Record<string, number>;
      series: PlotSeries[];
    }
  /** `plot3d(...)`: surfaces z = f(x, y). */
  | {
      kind: "plot3d";
      line: number;
      xVar: string;
      yVar: string;
      xMin: number;
      xMax: number;
      yMin: number;
      yMax: number;
      vars: Record<string, number>;
      series: SurfaceSeries[];
    }
  /** `nintegrate(...)`. */
  | { kind: "numeric"; line: number; latex: string; value: number; errorEstimate: number }
  | { kind: "error"; line: number; message: string };

export interface CellOutput {
  items: OutputItem[];
  durationMs: number;
}

export interface MathEngine {
  /** Clear all user variables and functions. Ordered with respect to runCell calls. */
  reset(): void;
  /**
   * Run one math cell. Errors inside the cell become `error` items (execution continues with
   * the next line). Rejects only if the computation is cancelled (see `cancel`, `isCancelled`
   * in engine/) or the engine crashes.
   */
  runCell(source: string, settings: Settings, opts?: { isolated?: boolean }): Promise<CellOutput>;
  /**
   * Names for autocompletion: Nerdamer builtins + shortcuts + user-defined vars/functions.
   * Synchronous: with the worker engine it is the list cached after the last run/reset.
   */
  completions(): { label: string; type: "function" | "variable" | "constant" | "keyword"; detail?: string }[];
  /**
   * Abort whatever is running: every pending runCell rejects with a cancellation error and the
   * engine restarts empty (all variables and functions are lost, as after reset()).
   */
  cancel(): void;
}
