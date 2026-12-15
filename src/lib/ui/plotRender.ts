// Shared 2D plot renderer: draws on the on-screen canvas and on detached canvases (PNG export / print).
import type { OutputItem } from "../types";

export type PlotItem = Extract<OutputItem, { kind: "plot" }>;
export type PlotData = { xs: number[]; ys: (number | null)[] };

/**
 * Current view of a plot: x range plus the sampled data (may extend beyond the range).
 * The y range is automatic (fitted to the visible data) unless `yAuto` is false, in which
 * case [yMin, yMax] is used.
 */
export interface PlotView {
  x0: number;
  x1: number;
  data: PlotData[];
  yAuto?: boolean;
  yMin?: number;
  yMax?: number;
}

/** Smallest allowed span, relative to max(1, |bound|). */
export const MIN_SPAN_REL = 1e-12;
/** Largest allowed span (absolute). */
export const MAX_SPAN = 1e12;

export interface PlotTheme {
  /** Fill color; null = transparent (on-screen, the card shows through). */
  bg: string | null;
  grid: string;
  axis: string;
  muted: string;
  fg: string;
  surface: string;
  surface3: string;
  borderStrong: string;
  mono: string;
}

export const PALETTE = ["#E69F00", "#56B4E9", "#009E73", "#D55E00", "#CC79A7", "#F0E442", "#9B6BE3"];

const FALLBACK_MONO = `"JetBrains Mono Variable", "JetBrains Mono", ui-monospace, "SF Mono", Menlo, monospace`;

function monoFont(): string {
  try {
    return getComputedStyle(document.documentElement).getPropertyValue("--font-mono").trim() || FALLBACK_MONO;
  } catch {
    return FALLBACK_MONO;
  }
}

/** Fixed themes for offscreen rendering (values mirror src/styles.css). */
export function fixedTheme(name: "light" | "dark"): PlotTheme {
  const mono = monoFont();
  return name === "light"
    ? {
        bg: "#ffffff", grid: "rgba(0,0,0,0.08)", axis: "rgba(0,0,0,0.4)", muted: "#5d6075", fg: "#1a1b26",
        surface: "#ffffff", surface3: "#ebecf3", borderStrong: "#cfd1de", mono,
      }
    : {
        bg: "#21222b", grid: "rgba(255,255,255,0.06)", axis: "rgba(255,255,255,0.28)", muted: "#7b7e92", fg: "#e8e9f0",
        surface: "#1a1b22", surface3: "#292a35", borderStrong: "#363846", mono,
      };
}

/** Theme from the CSS variables in effect at `el` (on-screen canvas). */
export function cssTheme(el: Element): PlotTheme {
  const cs = getComputedStyle(el);
  const v = (n: string) => cs.getPropertyValue(n).trim();
  return {
    bg: null, grid: v("--plot-grid"), axis: v("--plot-axis"), muted: v("--muted"), fg: v("--fg"),
    surface: v("--surface"), surface3: v("--surface-3"), borderStrong: v("--border-strong"), mono: v("--font-mono"),
  };
}

export interface RenderOptions {
  /** Logical (CSS px) size. */
  width: number;
  height: number;
  dpr: number;
  theme: PlotTheme;
  hover?: { mx: number; my: number } | null;
  /** Series labels to draw as a canvas legend (self-contained images). */
  legend?: string[];
  /** Colour of each series (plot cells); missing entries use PALETTE by position. */
  colors?: (string | undefined)[];
}

/** Colour of series `i`: the chosen one, else the palette's. */
export function seriesColor(i: number, colors?: (string | undefined)[]): string {
  return colors?.[i] ?? PALETTE[i % PALETTE.length];
}

export interface PlotTransform {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  pw: number;
  ph: number;
  padL: number;
  padT: number;
  /** Some series oscillates faster than the screen can resolve (drawn as its envelope). */
  oscillates?: boolean;
}

function niceNum(r: number, round: boolean): number {
  const e = Math.floor(Math.log10(r));
  const f = r / 10 ** e;
  const nf = round ? (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) : f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10;
  return nf * 10 ** e;
}

function ticks(lo: number, hi: number, target: number) {
  const range = niceNum(hi - lo, false);
  const step = niceNum(range / (target - 1), true);
  const out: number[] = [];
  for (let k = Math.ceil(lo / step - 1e-9); k <= Math.floor(hi / step + 1e-9); k++) {
    out.push(Number((k * step).toPrecision(12)));
  }
  return { out, step };
}

function fmt(v: number, step: number): string {
  if (v === 0) return "0";
  const a = Math.abs(v);
  if (a >= 1e6 || a < 1e-4) return Number(v.toPrecision(5)).toExponential().replace("e+", "e");
  const dec = Math.min(8, Math.max(0, -Math.floor(Math.log10(step) + 1e-9)));
  return v.toFixed(dec);
}

function clampSpan(span: number, scale: number): number {
  return Math.min(MAX_SPAN, Math.max(MIN_SPAN_REL * scale, span));
}

/**
 * Orders the bounds and widens/narrows the span to the allowed limits.
 * Returns null if a bound is not finite.
 */
export function normalizeRange(lo: number, hi: number): [number, number] | null {
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return null;
  if (hi < lo) [lo, hi] = [hi, lo];
  const scale = Math.max(1, Math.abs(lo), Math.abs(hi));
  const span = clampSpan(hi - lo, scale);
  if (span === hi - lo) return [lo, hi];
  const c = (lo + hi) / 2;
  return [c - span / 2, c + span / 2];
}

/**
 * Zooms [lo, hi] by `factor` (<1 zooms in, >1 zooms out) keeping the point at fraction
 * `frac` (0 = lo, 1 = hi) fixed. Invalid input leaves the range unchanged.
 */
export function zoomRange(lo: number, hi: number, frac: number, factor: number): [number, number] {
  const r = normalizeRange(lo, hi);
  if (!r || !Number.isFinite(frac) || !Number.isFinite(factor) || factor <= 0) return [lo, hi];
  const [a, b] = r;
  const f = Math.min(1, Math.max(0, frac));
  const scale = Math.max(1, Math.abs(a), Math.abs(b));
  const span = clampSpan((b - a) * factor, scale);
  const anchor = a + f * (b - a);
  const nlo = anchor - f * span;
  return [nlo, nlo + span];
}

/** Y range shown for a view: the manual range when `yAuto` is off, otherwise the fitted one. */
export function viewYRange(view: PlotView): [number, number] {
  if (view.yAuto === false) {
    const r = normalizeRange(view.yMin ?? NaN, view.yMax ?? NaN);
    if (r) return r;
  }
  return fitY(view.data, view.x0, view.x1);
}

/**
 * Clips the segment (x1,y1)-(x2,y2) to the horizontal band [lo, hi] (in canvas px).
 * Returns the clipped endpoints [ax, ay, bx, by], or null if nothing is inside the band.
 */
export function clipSegmentY(
  x1: number, y1: number, x2: number, y2: number, lo: number, hi: number,
): [number, number, number, number] | null {
  if ((y1 < lo && y2 < lo) || (y1 > hi && y2 > hi)) return null;
  let t0 = 0;
  let t1 = 1;
  const dy = y2 - y1;
  if (dy !== 0) {
    let ta = (lo - y1) / dy;
    let tb = (hi - y1) / dy;
    if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta);
    t1 = Math.min(t1, tb);
    if (t0 > t1) return null;
  }
  const dx = x2 - x1;
  return [x1 + t0 * dx, y1 + t0 * dy, x1 + t1 * dx, y1 + t1 * dy];
}

/** First index i with xs[i] >= x (xs ascending); xs.length if none. */
export function lowerBound(xs: ArrayLike<number>, x: number): number {
  let lo = 0;
  let hi = xs.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (xs[m] < x) lo = m + 1;
    else hi = m;
  }
  return lo;
}

/**
 * Rearranges a[lo..hi] so that a[k] is the value a full sort would put there, with smaller or
 * equal values before it and larger or equal after (quickselect, linear on average).
 */
export function selectKth(a: Float64Array, k: number, lo = 0, hi = a.length - 1): number {
  while (hi > lo) {
    const mid = (lo + hi) >> 1;
    // Median of three as pivot.
    let p = a[mid];
    const x = a[lo];
    const z = a[hi];
    if ((x <= p && p <= z) || (z <= p && p <= x)) {
      /* p */
    } else if ((p <= x && x <= z) || (z <= x && x <= p)) p = x;
    else p = z;
    let i = lo;
    let j = hi;
    while (i <= j) {
      while (a[i] < p) i++;
      while (a[j] > p) j--;
      if (i <= j) {
        const t = a[i];
        a[i] = a[j];
        a[j] = t;
        i++;
        j--;
      }
    }
    if (k <= j) hi = j;
    else if (k >= i) lo = i;
    else return a[k];
  }
  return a[k];
}

/** Y range that fits the data visible in [x0, x1], ignoring extreme outliers. */
export function fitY(data: PlotData[], x0: number, x1: number): [number, number] {
  let total = 0;
  for (const d of data) total += d.xs.length;
  const buf = new Float64Array(total);
  let n = 0;
  for (const d of data) {
    // Sampled xs are ascending: only the visible slice is scanned.
    for (let i = lowerBound(d.xs, x0); i < d.xs.length; i++) {
      const x = d.xs[i];
      if (x > x1) break;
      if (x < x0) continue;
      const y = d.ys[i];
      if (y != null && isFinite(y)) buf[n++] = y;
    }
  }
  if (!n) return [-1, 1];
  // Only the extremes and two quantiles are needed: selection instead of a full sort
  // (fitY runs on every frame while zooming).
  const vals = buf.subarray(0, n);
  const idx = (p: number) => Math.min(n - 1, Math.max(0, Math.round(p * (n - 1))));
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < n; i++) {
    const v = vals[i];
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  if (n >= 20) {
    const kl = idx(0.02);
    const kh = idx(0.98);
    const ql = selectKth(vals, kl);
    const qh = selectKth(vals, kh, kl, n - 1);
    const spread = qh - ql;
    lo = Math.max(lo, ql - 0.5 * spread);
    hi = Math.min(hi, qh + 0.5 * spread);
  }
  if (hi - lo < 1e-12 * Math.max(1, Math.abs(hi))) {
    const p = Math.max(Math.abs(hi) * 0.1, 1);
    lo -= p;
    hi += p;
  }
  const pad = (hi - lo) * 0.05;
  return [lo - pad, hi + pad];
}

/** A run of adjacent pixel columns where the curve oscillates: drawn as a filled min–max envelope. */
export interface Band {
  /** Left edge (px) of the first column. */
  left: number;
  /** Per column: lowest and highest y (px, so `top` < `bot`). */
  top: number[];
  bot: number[];
}

/** Screen-space polyline (parallel arrays, NaN y = break) plus the envelope bands. */
export interface ScreenLine {
  xs: Float64Array;
  ys: Float64Array;
  n: number;
  bands: Band[];
  /** Number of columns drawn as envelope. */
  crowded: number;
}

/**
 * Min–max decimation per pixel column ("M4"): inside each column of width `colW`, a run of
 * consecutive points keeps only its first, lowest, highest and last point, in their original
 * order. The stroked line covers the same pixels, but a column never costs more than four
 * vertices. Columns with at most four points are left untouched, and so are columns reaching
 * outside [`yLo`, `yHi`] (near a pole a straight line to a far-off point would shift the
 * visible part); breaks (NaN y) are kept.
 *
 * A column of two or more points where the curve turns back (up then down, or down then up)
 * over at least `minBandPx` becomes part of a band instead: the line reaches the band's first
 * point, resumes from its last point, and the envelope in between is filled. Inside one pixel
 * column the filled extent covers the same pixels as the zigzag; across many columns (a curve
 * that oscillates faster than a pixel, e.g. sin(1/x) near 0) stroking thousands of tall
 * overlapping segments is what made such plots freeze, while the filled envelope is cheap and
 * the honest picture at that resolution.
 */
export function decimateColumns(
  pxs: ArrayLike<number>,
  pys: ArrayLike<number>,
  colW: number,
  minBandPx: number,
  yLo = -Infinity,
  yHi = Infinity,
): ScreenLine {
  const len = pxs.length;
  // Every input point yields at most two outputs (itself and a break).
  const xs = new Float64Array(2 * len + 2);
  const ys = new Float64Array(2 * len + 2);
  const bands: Band[] = [];
  let n = 0;
  let crowded = 0;
  let band: Band | null = null;
  let bandCol = 0;
  let bandLast = -1;
  // Current run: points [start, i-1] of one column without breaks.
  let col = 0;
  let start = -1;
  let iMin = -1;
  let iMax = -1;
  let turns = 0;
  let dir = 0;
  const push = (i: number) => {
    xs[n] = pxs[i];
    ys[n] = pys[i];
    n++;
  };
  const pushBreak = () => {
    if (n > 0 && ys[n - 1] === ys[n - 1]) {
      xs[n] = xs[n - 1];
      ys[n] = NaN;
      n++;
    }
  };
  /** A break came while a band was open: the band may continue past it (see below). */
  let broken = false;
  // The band's first column, to turn a one-column band back into line points.
  let firstRun = 0;
  let firstMin = 0;
  let firstMax = 0;
  let merged = false;
  const pushTail = (run: number, a: number, b: number, end: number) => {
    // Points after `run` that M4 keeps (all of them if there are few).
    if (end - run < 4 || pys[a] < yLo || pys[b] > yHi) {
      for (let i = run + 1; i <= end; i++) push(i);
      return;
    }
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    if (lo !== run && lo !== end) push(lo);
    if (hi !== lo && hi !== run && hi !== end) push(hi);
    push(end);
  };
  const closeBand = () => {
    if (!band) return;
    if (band.top.length === 1 && !merged) {
      // A lone column (e.g. a sharp peak) is cheap to stroke and looks smoother stroked.
      bands.pop();
      crowded--;
      pushTail(firstRun, firstMin, firstMax, bandLast);
    } else {
      // Resume the line from the last point inside the band.
      pushBreak();
      push(bandLast);
    }
    if (broken) pushBreak();
    broken = false;
    band = null;
  };
  const flush = (end: number) => {
    if (start < 0) return;
    const run = start;
    start = -1;
    if (end > run && turns > 0 && pys[iMax] - pys[iMin] >= minBandPx) {
      // The column's extent includes the segment arriving from the previous point (NaN = break).
      const prev = run > 0 ? pys[run - 1] : NaN;
      const lo = prev < pys[iMin] ? prev : pys[iMin];
      const hi = prev > pys[iMax] ? prev : pys[iMax];
      if (band && col === bandCol) {
        // Same column, after a break: widen it.
        const j = band.top.length - 1;
        band.top[j] = Math.min(band.top[j], lo);
        band.bot[j] = Math.max(band.bot[j], hi);
        bandLast = end;
        broken = false;
        merged = true;
        return;
      }
      crowded++;
      if (!band || col !== bandCol + 1) {
        closeBand();
        push(run); // the line reaches the band
        band = { left: col * colW, top: [], bot: [] };
        bands.push(band);
        firstRun = run;
        firstMin = iMin;
        firstMax = iMax;
        merged = false;
      }
      broken = false;
      band.top.push(lo);
      band.bot.push(hi);
      bandCol = col;
      bandLast = end;
      return;
    }
    closeBand();
    push(run);
    pushTail(run, iMin, iMax, end);
  };
  for (let i = 0; i < len; i++) {
    const y = pys[i];
    if (!(y === y)) {
      flush(i - 1);
      // Inside an oscillating stretch the backend may mark unresolved jumps as breaks; an open
      // band bridges a break when the curve keeps oscillating in the same or the next column.
      if (band) broken = true;
      else pushBreak();
      dir = 0;
      continue;
    }
    // Direction of the segment arriving at i; a change means the curve turned back at i - 1,
    // which counts for i - 1's column (still the current run, flushed below if i starts a new one).
    if (start >= 0) {
      const d = y > pys[i - 1] ? 1 : y < pys[i - 1] ? -1 : 0;
      if (d !== 0) {
        if (dir !== 0 && d !== dir) turns++;
        dir = d;
      }
    }
    const c = Math.floor(pxs[i] / colW);
    if (start < 0 || c !== col) {
      flush(i - 1);
      col = c;
      start = i;
      iMin = i;
      iMax = i;
      turns = 0;
      continue;
    }
    if (y < pys[iMin]) iMin = i;
    if (y > pys[iMax]) iMax = i;
  }
  flush(len - 1);
  closeBand();
  return { xs, ys, n, bands, crowded };
}

const PAD = { l: 54, r: 18, t: 14, b: 30 };

/** Lays out the legend chips; returns rows of [label, width] and the total height. */
function layoutLegend(ctx: CanvasRenderingContext2D, labels: string[], maxW: number) {
  ctx.font = "12.5px sans-serif";
  const rows: { label: string; i: number; x: number }[][] = [[]];
  let x = 0;
  labels.forEach((label, i) => {
    const w = 16 + ctx.measureText(label).width + 14;
    if (x > 0 && x + w > maxW) {
      rows.push([]);
      x = 0;
    }
    rows[rows.length - 1].push({ label, i, x });
    x += w;
  });
  return { rows, height: rows.length * 20 + 6 };
}

/** Draws the plot. Pure with respect to component state: everything comes from the arguments. */
export function renderPlot(ctx: CanvasRenderingContext2D, view: PlotView, o: RenderOptions): PlotTransform {
  const { width, height, dpr, theme } = o;
  const { data } = view;
  const [x0, x1] = normalizeRange(view.x0, view.x1) ?? [0, 1];
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  if (theme.bg) {
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, width, height);
  }

  let padT = PAD.t;
  const legend = o.legend && o.legend.length ? layoutLegend(ctx, o.legend, width - PAD.l - PAD.r) : null;
  if (legend) padT += legend.height;

  const pw = width - PAD.l - PAD.r;
  const ph = height - padT - PAD.b;
  const [y0, y1] = viewYRange({ ...view, x0, x1 });
  const tr: PlotTransform = { x0, x1, y0, y1, pw, ph, padL: PAD.l, padT };
  const tx = (x: number) => PAD.l + ((x - x0) / (x1 - x0)) * pw;
  const ty = (y: number) => padT + (1 - (y - y0) / (y1 - y0)) * ph;

  if (legend) {
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    for (const [r, row] of legend.rows.entries()) {
      const cy = PAD.t + r * 20 + 8;
      for (const c of row) {
        ctx.fillStyle = seriesColor(c.i, o.colors);
        ctx.beginPath();
        ctx.arc(PAD.l + c.x + 5, cy, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = theme.fg;
        ctx.font = "12.5px sans-serif";
        ctx.fillText(c.label, PAD.l + c.x + 16, cy);
      }
    }
  }

  ctx.font = `11px ${theme.mono}`;
  const xt = ticks(x0, x1, Math.max(3, Math.round(pw / 90)));
  const yt = ticks(y0, y1, Math.max(3, Math.round(ph / 55)));

  ctx.lineWidth = 1;
  ctx.strokeStyle = theme.grid;
  ctx.beginPath();
  for (const v of xt.out) {
    const px = Math.round(tx(v)) + 0.5;
    ctx.moveTo(px, padT);
    ctx.lineTo(px, padT + ph);
  }
  for (const v of yt.out) {
    const py = Math.round(ty(v)) + 0.5;
    ctx.moveTo(PAD.l, py);
    ctx.lineTo(PAD.l + pw, py);
  }
  ctx.stroke();

  ctx.strokeStyle = theme.axis;
  ctx.beginPath();
  if (x0 < 0 && x1 > 0) {
    const px = Math.round(tx(0)) + 0.5;
    ctx.moveTo(px, padT);
    ctx.lineTo(px, padT + ph);
  }
  if (y0 < 0 && y1 > 0) {
    const py = Math.round(ty(0)) + 0.5;
    ctx.moveTo(PAD.l, py);
    ctx.lineTo(PAD.l + pw, py);
  }
  ctx.stroke();

  ctx.fillStyle = theme.muted;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  for (const v of xt.out) ctx.fillText(fmt(v, xt.step), tx(v), padT + ph + 8);
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (const v of yt.out) ctx.fillText(fmt(v, yt.step), PAD.l - 8, ty(v));

  ctx.save();
  ctx.beginPath();
  ctx.rect(PAD.l, padT, pw, ph);
  ctx.clip();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.lineWidth = 2;
  const top = padT;
  const bot = padT + ph;
  // Segments are clipped to a band one plot-height above and below the plot before
  // drawing, so far-off-screen values (deep zoom) keep canvas coordinates numerically sane.
  const bandLo = top - ph;
  const bandHi = bot + ph;
  let crowded = 0;
  data.forEach((d, si) => {
    ctx.strokeStyle = seriesColor(si, o.colors);
    ctx.beginPath();
    // Only the visible slice plus one point on each side (sampled xs are ascending; the
    // backend samples a margin around the view for panning, which is off-screen here).
    const i0 = Math.max(0, lowerBound(d.xs, x0) - 1);
    const i1 = Math.min(d.xs.length, lowerBound(d.xs, x1) + 1);
    // A segment that crosses the whole plot (from above the top to below the bottom, or back)
    // is an asymptote the backend did not mark: it becomes a break.
    const cnt = Math.max(0, i1 - i0);
    const sx = new Float64Array(2 * cnt);
    const sy = new Float64Array(2 * cnt);
    let len = 0;
    let last = NaN;
    for (let k = 0; k < cnt; k++) {
      const y = d.ys[i0 + k];
      const px = tx(d.xs[i0 + k]);
      const py = y == null || !isFinite(y) ? NaN : ty(y);
      if ((last < top && py > bot) || (last > bot && py < top)) {
        sx[len] = px;
        sy[len++] = NaN;
      }
      sx[len] = px;
      sy[len++] = py;
      last = py;
    }
    const colW = 1 / dpr;
    const line = decimateColumns(sx.subarray(0, len), sy.subarray(0, len), colW, ctx.lineWidth, bandLo, bandHi);
    crowded = Math.max(crowded, line.crowded);
    if (line.bands.length) {
      // Envelope, padded by half the line width like the stroke it replaces.
      const h = ctx.lineWidth / 2;
      const cl = (v: number) => Math.min(bandHi, Math.max(bandLo, v));
      ctx.fillStyle = ctx.strokeStyle;
      // A stroke spreads half its width sideways too: each column takes the extent of its
      // neighbours within that distance.
      const k = Math.max(0, Math.round(h / colW));
      for (const b of line.bands) {
        const m = b.top.length;
        const tops: number[] = [];
        const bots: number[] = [];
        for (let j = 0; j < m; j++) {
          let t = b.top[j];
          let u = b.bot[j];
          for (let q = Math.max(0, j - k); q <= Math.min(m - 1, j + k); q++) {
            if (b.top[q] < t) t = b.top[q];
            if (b.bot[q] > u) u = b.bot[q];
          }
          tops.push(cl(t - h));
          bots.push(cl(u + h));
        }
        ctx.beginPath();
        ctx.moveTo(b.left - h, tops[0]);
        for (let j = 0; j < m; j++) {
          ctx.lineTo(b.left + j * colW - (j ? 0 : h), tops[j]);
          ctx.lineTo(b.left + (j + 1) * colW + (j === m - 1 ? h : 0), tops[j]);
        }
        for (let j = m - 1; j >= 0; j--) {
          ctx.lineTo(b.left + (j + 1) * colW + (j === m - 1 ? h : 0), bots[j]);
          ctx.lineTo(b.left + j * colW - (j ? 0 : h), bots[j]);
        }
        ctx.closePath();
        ctx.fill();
      }
      ctx.beginPath();
    }
    let pen = false;
    let prevX = 0;
    let prevY = 0;
    let endX = NaN;
    let endY = NaN;
    for (let i = 0; i < line.n; i++) {
      const py = line.ys[i];
      if (!(py === py)) {
        pen = false;
        continue;
      }
      const px = line.xs[i];
      if (pen && !((prevY < top && py > bot) || (prevY > bot && py < top))) {
        const c = clipSegmentY(prevX, prevY, px, py, bandLo, bandHi);
        if (c) {
          if (c[0] !== endX || c[1] !== endY) ctx.moveTo(c[0], c[1]);
          ctx.lineTo(c[2], c[3]);
          endX = c[2];
          endY = c[3];
        } else {
          endX = NaN;
          endY = NaN;
        }
      } else {
        // Break: the next visible segment starts with its own moveTo.
        endX = NaN;
        endY = NaN;
      }
      pen = true;
      prevX = px;
      prevY = py;
    }
    ctx.stroke();
  });
  ctx.restore();
  tr.oscillates = crowded >= Math.max(8, 0.02 * pw * dpr);

  const hover = o.hover;
  if (hover && hover.mx >= PAD.l && hover.mx <= PAD.l + pw && hover.my >= padT && hover.my <= padT + ph) {
    let best: { px: number; py: number; x: number; y: number; si: number; dist: number } | null = null;
    const xv = x0 + ((hover.mx - PAD.l) / pw) * (x1 - x0);
    data.forEach((d, si) => {
      const xs = d.xs;
      if (!xs.length) return;
      let lo = 0;
      let hi = xs.length - 1;
      while (hi - lo > 1) {
        const m = (lo + hi) >> 1;
        if (xs[m] < xv) lo = m;
        else hi = m;
      }
      for (const i of [lo, hi]) {
        const y = d.ys[i];
        if (y == null || !isFinite(y)) continue;
        const px = tx(xs[i]);
        const py = ty(y);
        const dist = Math.hypot(px - hover.mx, py - hover.my);
        if (!best || dist < best.dist) best = { px, py, x: xs[i], y, si, dist };
      }
    });
    const b = best as { px: number; py: number; x: number; y: number; si: number } | null;
    if (b && b.py >= padT && b.py <= padT + ph) {
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = theme.axis;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(Math.round(b.px) + 0.5, padT);
      ctx.lineTo(Math.round(b.px) + 0.5, padT + ph);
      ctx.moveTo(PAD.l, Math.round(b.py) + 0.5);
      ctx.lineTo(PAD.l + pw, Math.round(b.py) + 0.5);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = seriesColor(b.si, o.colors);
      ctx.strokeStyle = theme.surface;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(b.px, b.py, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      const label = `(${Number(b.x.toPrecision(5))}, ${Number(b.y.toPrecision(5))})`;
      ctx.font = `11.5px ${theme.mono}`;
      const tw = ctx.measureText(label).width + 16;
      let lx = b.px + 12;
      if (lx + tw > PAD.l + pw) lx = b.px - 12 - tw;
      let ly = b.py - 32;
      if (ly < padT) ly = b.py + 12;
      ctx.fillStyle = theme.surface3;
      ctx.strokeStyle = theme.borderStrong;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(lx, ly, tw, 22, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = theme.fg;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(label, lx + 8, ly + 11.5);
    }
  }
  return tr;
}
