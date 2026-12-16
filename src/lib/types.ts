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
  /** Look for updates at startup (at most once every 24 h). */
  checkUpdates: boolean;
  /** Last automatic update check (ms since the Unix epoch); null = never. */
  lastUpdateCheck: number | null;
}

export type CellType = "markdown" | "math" | "plot";

/** One function of a plot cell. */
export interface PlotFunction {
  /** Expression as typed (e.g. "f(x)", "max(x, 2)"); "" = an empty row, not plotted. */
  expr: string;
  /** Series colour "#rrggbb"; absent = the default palette colour for its position. */
  color?: string;
  /** Legend text instead of the expression. */
  label?: string;
}

/** Variable and range of one axis. Bounds are expressions as typed ("-2*pi", "a"); absent = sheet default. */
export interface PlotAxis {
  var: string;
  min?: string;
  max?: string;
}

/**
 * Slider settings of an adjustable constant of a plot cell (a free symbol of its functions that the
 * sheet does not define). Absent fields take PARAM_DEFAULTS (src/lib/sheet/plotSpec.ts).
 */
export interface PlotParam {
  name: string;
  value?: number;
  min?: number;
  max?: number;
  step?: number;
}

/** Structured content of a plot cell ("Gráfico"). See src/lib/sheet/plotSpec.ts and docs/FORMAT.md. */
export interface PlotSpec {
  mode: "2d" | "3d";
  functions: PlotFunction[];
  x: PlotAxis;
  /** Second variable (3D only; kept in memory while in 2D so that switching back keeps it). */
  y: PlotAxis;
  /** 2D only: manual vertical range; absent = automatic. Constant expressions ("1", "pi"). */
  yRange?: { min: string; max: string };
  /**
   * Settings of the adjustable constants (sliders) the user touched. Which names are constants is
   * decided by the engine when the cell runs (output `params`); entries for names that are not
   * constants right now are kept, so they come back when they are again.
   */
  params?: PlotParam[];
}

export interface Cell {
  id: string;
  /** "math" | "markdown" | "plot"; any other string is a cell type from a newer Jaiden (kept, read-only). */
  type: CellType | (string & {});
  /** For plot cells: the equivalent plot(...)/plot3d(...) command, kept in sync with `plot`. */
  source: string;
  /** Math cell that runs in a blank context: it neither sees nor changes the other cells' variables. */
  isolated?: boolean;
  /** Plot cell: the form's content (authoritative). Absent on a plot cell that could not be read. */
  plot?: PlotSpec;
  /** Unknown keys of the cell in the file (docs/FORMAT.md): preserved on save. */
  extra?: Record<string, unknown>;
}

/** True for cell types this version knows how to run/edit. */
export const isKnownCellType = (t: string): t is CellType => t === "math" || t === "markdown" || t === "plot";

/** Cells that run in the engine (math cells and plot cells). */
export const isRunnableCell = (c: Pick<Cell, "type" | "plot">): boolean => c.type === "math" || (c.type === "plot" && !!c.plot);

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
  /** Plot cells: colour chosen in the form (default: PALETTE by position). */
  color?: string;
  /** Plot cells: legend text chosen in the form (default: the expression). */
  name?: string;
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
  /** Plot cells: colour chosen in the form (a single surface otherwise uses the height gradient). */
  color?: string;
  /** Plot cells: legend text chosen in the form. */
  name?: string;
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
      /** Plot cells: initial manual y range [min, max] (absent = automatic). */
      yView?: [number, number];
      /** Plot cells: the adjustable constants (free symbols bound from the form's sliders), in order of appearance. */
      params?: string[];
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
      /** Plot cells: the adjustable constants (see the 2D item). */
      params?: string[];
    }
  /** `nintegrate(...)`. */
  | { kind: "numeric"; line: number; latex: string; value: number; errorEstimate: number }
  | { kind: "error"; line: number; message: string };

export interface CellOutput {
  items: OutputItem[];
  durationMs: number;
}

/** Options of one cell run. */
export interface RunOptions {
  /** The cell neither sees nor modifies the variables/functions of the other cells. */
  isolated?: boolean;
  /**
   * Plot cells: free symbols of the plotted functions (and of range bounds written as expressions)
   * that the sheet does not define become adjustable constants: they take `values[name]`, or
   * `fallback` when the form has no setting for them, and are listed in the output's `params`.
   */
  params?: { values: Record<string, number>; fallback: number };
}

export interface MathEngine {
  /** Clear all user variables and functions. Ordered with respect to runCell calls. */
  reset(): void;
  /**
   * Run one math cell. Errors inside the cell become `error` items (execution continues with
   * the next line). Rejects only if the computation is cancelled (see `cancel`, `isCancelled`
   * in engine/) or the engine crashes.
   */
  runCell(source: string, settings: Settings, opts?: RunOptions): Promise<CellOutput>;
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
