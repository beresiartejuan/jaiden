// Numeric helpers for the fallbacks (pure: no nerdamer import).
//
// Everything here works with plain JS doubles. The callers decide what counts as a reliable
// answer and always label numeric results as approximate.

/** Real roots of the polynomial with real coefficients `c` (ascending: c[0] + c[1] x + ...). */
export function realPolyRoots(coeffs: number[]): number[] {
  const c = [...coeffs];
  while (c.length > 0 && c[c.length - 1] === 0) c.pop();
  // Roots at 0 (trailing zero coefficients) are exact.
  let zeros = 0;
  while (c.length > 1 && c[0] === 0) {
    c.shift();
    zeros++;
  }
  const out: number[] = zeros > 0 ? [0] : [];
  const n = c.length - 1;
  if (n < 1) return out;
  if (n === 1) return [...out, -c[0] / c[1]];
  const lead = c[n];
  const a = c.map((v) => v / lead);
  // Aberth–Ehrlich iteration with complex arithmetic.
  const radius = 1 + Math.max(...a.slice(0, n).map(Math.abs));
  let zr = Array.from({ length: n }, (_, k) => radius * 0.9 * Math.cos((2 * Math.PI * k) / n + 0.4));
  let zi = Array.from({ length: n }, (_, k) => radius * 0.9 * Math.sin((2 * Math.PI * k) / n + 0.4));
  const evalP = (xr: number, xi: number) => {
    // Horner for p and p'.
    let pr = a[n], pi = 0, dr = 0, di = 0;
    for (let k = n - 1; k >= 0; k--) {
      const ndr = dr * xr - di * xi + pr;
      const ndi = dr * xi + di * xr + pi;
      dr = ndr;
      di = ndi;
      const npr = pr * xr - pi * xi + a[k];
      const npi = pr * xi + pi * xr;
      pr = npr;
      pi = npi;
    }
    return [pr, pi, dr, di];
  };
  for (let iter = 0; iter < 500; iter++) {
    let moved = 0;
    const nr = [...zr];
    const ni = [...zi];
    for (let k = 0; k < n; k++) {
      const [pr, pi, dr, di] = evalP(zr[k], zi[k]);
      const dd = dr * dr + di * di;
      if (pr === 0 && pi === 0) continue;
      if (dd === 0) continue;
      // ratio = p/p'
      const rr = (pr * dr + pi * di) / dd;
      const ri = (pi * dr - pr * di) / dd;
      // sum 1/(z_k - z_j)
      let sr = 0, si = 0;
      for (let j = 0; j < n; j++) {
        if (j === k) continue;
        const ur = zr[k] - zr[j];
        const ui = zi[k] - zi[j];
        const uu = ur * ur + ui * ui;
        if (uu === 0) continue;
        sr += ur / uu;
        si += -ui / uu;
      }
      // w = ratio / (1 - ratio * s)
      const denr = 1 - (rr * sr - ri * si);
      const deni = -(rr * si + ri * sr);
      const den = denr * denr + deni * deni;
      if (den === 0) continue;
      const wr = (rr * denr + ri * deni) / den;
      const wi = (ri * denr - rr * deni) / den;
      nr[k] -= wr;
      ni[k] -= wi;
      moved = Math.max(moved, Math.hypot(wr, wi) / (1 + Math.hypot(nr[k], ni[k])));
    }
    zr = nr;
    zi = ni;
    if (moved < 1e-15) break;
  }
  for (let k = 0; k < n; k++) {
    if (Math.abs(zi[k]) > 1e-7 * (1 + Math.abs(zr[k]))) continue;
    // Polish on the real polynomial.
    let x = zr[k];
    for (let it = 0; it < 30; it++) {
      const [p, , d] = evalP(x, 0);
      if (d === 0 || !Number.isFinite(p)) break;
      const step = p / d;
      x -= step;
      if (Math.abs(step) <= 1e-16 * (1 + Math.abs(x))) break;
    }
    if (!out.some((r) => Math.abs(r - x) <= 1e-9 * (1 + Math.abs(x)))) out.push(x);
  }
  return out.sort((p, q) => p - q);
}

/** Outcome of following a sequence of values toward a limit. */
export type Trend =
  | { kind: "finite"; value: number; spread: number }
  | { kind: "inf"; sign: 1 | -1 }
  | { kind: "unclear" };

/**
 * Where the sequence `vs` (values ever closer to the limit point) goes: to a finite value
 * (three consecutive values agree), to ±∞ (monotone and huge), or unclear. Non-finite values
 * at the end (overflow, cancellation) are ignored; the most stable window is used.
 */
export function trendOf(vs: number[]): Trend {
  const fin = vs.filter((v) => Number.isFinite(v));
  // Values that blew up all the way to ±Infinity count as divergence if the finite ones grow.
  const tail = vs[vs.length - 1];
  // Four consecutive values of one sign, each more than twice the previous, ending past 1e6.
  for (let i = 0; i + 3 < fin.length; i++) {
    const w = fin.slice(i, i + 4);
    const grows = w.every((v, j) => j === 0 || Math.abs(v) > 2 * Math.abs(w[j - 1]));
    const sameSign = w.every((v) => Math.sign(v) === Math.sign(w[0]) && v !== 0);
    if (grows && sameSign && Math.abs(w[3]) > 1e6) return { kind: "inf", sign: w[0] > 0 ? 1 : -1 };
  }
  if (fin.length < 3 && (tail === Infinity || tail === -Infinity) && fin.length >= 1) {
    return { kind: "unclear" };
  }
  // Most stable window of three consecutive values, with a smooth approach: the two values
  // before it must already be settling (differences that do not grow). This rejects the
  // constant tails that rounding produces (sin(h) - h = 0 for tiny h).
  let best: { value: number; spread: number } | null = null;
  for (let i = 2; i + 2 < fin.length; i++) {
    const w = fin.slice(i - 2, i + 3);
    const scale = 1 + Math.abs(w[4]);
    const spread = (Math.max(w[2], w[3], w[4]) - Math.min(w[2], w[3], w[4])) / scale;
    const d = [1, 2, 3, 4].map((j) => Math.abs(w[j] - w[j - 1]));
    if (d.some((x, j) => j > 0 && x > d[j - 1] + 1e-15 * scale)) continue;
    if (d[0] > 1e-2 * scale) continue;
    if (!best || spread < best.spread) best = { value: w[4], spread };
  }
  if (best && best.spread < 1e-6) return { kind: "finite", ...best };
  return { kind: "unclear" };
}

/** Points approaching `a` from one side (`dir` = 1: from the right, -1: from the left). */
export function pointsToward(a: number, dir: 1 | -1): number[] {
  const out: number[] = [];
  for (let k = 1; k <= 9; k++) {
    for (const m of [1, 0.3]) {
      const h = m * 10 ** -k * Math.max(1, Math.abs(a));
      out.push(a + dir * h);
    }
  }
  return out;
}

/** Points going to ±∞. */
export function pointsToInfinity(sign: 1 | -1): number[] {
  const out: number[] = [];
  // Powers of 2 up to 2^50: dense enough that functions overflowing early (cosh) still give
  // several values.
  for (let k = 1; k <= 50; k++) out.push(sign * 2 ** k);
  return out;
}

/** Estimate of lim f where `points` approach the limit point. */
export function estimateLimit(f: (x: number) => number, points: number[]): Trend {
  const vs = points.map((x) => {
    try {
      const v = f(x);
      return typeof v === "number" ? v : NaN;
    } catch {
      return NaN;
    }
  });
  return trendOf(vs);
}

/**
 * Sum of the series Σ_{k≥k0} term(k), when it clearly converges. Partial sums at N, 2N, 4N, ...
 * are accelerated (repeated averaging for alternating terms, Aitken's Δ² on the doubling
 * sequence) and the estimate is accepted only when consecutive levels agree.
 */
export function estimateSeries(term: (k: number) => number, k0: number): { value: number; spread: number } | null {
  const LEVELS = 12;
  const N0 = 256;
  let s = 0;
  let k = k0;
  const partial: number[] = [];
  const alt: number[] = [];
  let signChanges = 0;
  let prevTerm = NaN;
  let limit = N0;
  for (let level = 0; level < LEVELS; level++) {
    for (; k < k0 + limit; k++) {
      const t = term(k);
      if (!Number.isFinite(t)) return null;
      if (Number.isFinite(prevTerm) && Math.sign(t) !== Math.sign(prevTerm) && t !== 0) signChanges++;
      prevTerm = t;
      s += t;
    }
    partial.push(s);
    // Mean of S_N and S_{N+1}: removes most of the oscillation of an alternating series.
    alt.push(s + term(k) / 2);
    limit *= 2;
  }
  const alternating = signChanges > (k - k0) / 3;
  // A series whose terms do not go to 0 diverges.
  const lastTerm = Math.abs(term(k));
  if (!(lastTerm < 1e-3 * (1 + Math.abs(s)))) return null;
  const seq = alternating ? alt : partial;
  const aitken: number[] = [];
  for (let i = 0; i + 2 < seq.length; i++) {
    const [a, b, c] = [seq[i], seq[i + 1], seq[i + 2]];
    const d1 = b - a;
    const d2 = c - b;
    if (d1 === 0 || d2 === 0) {
      aitken.push(c);
      continue;
    }
    const ratio = d2 / d1;
    // Differences must shrink geometrically (ratio well below 1) for the extrapolation to apply.
    if (!(Math.abs(ratio) < 0.75)) {
      aitken.push(NaN);
      continue;
    }
    aitken.push(c - (d2 * d2) / (d2 - d1));
  }
  const last = aitken.slice(-3);
  if (last.length < 3 || last.some((v) => !Number.isFinite(v))) return null;
  const scale = 1 + Math.abs(last[2]);
  const spread = (Math.max(...last) - Math.min(...last)) / scale;
  return spread < 1e-8 ? { value: last[2], spread } : null;
}
