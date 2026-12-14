<script setup lang="ts">
import { computed } from 'vue'

// Gráfico del mockup: f(x) = x^3 - 3x y su derivada, en [-2.5, 2.5]
const X0 = -2.5, X1 = 2.5, Y0 = -5, Y1 = 17
const L = 62, R = 478, T = 222, B = 352
const sx = (x: number) => L + ((x - X0) / (X1 - X0)) * (R - L)
const sy = (y: number) => B - ((y - Y0) / (Y1 - Y0)) * (B - T)
function path(f: (x: number) => number) {
  const n = 90
  let d = ''
  for (let i = 0; i <= n; i++) {
    const x = X0 + ((X1 - X0) * i) / n
    d += `${i ? 'L' : 'M'}${sx(x).toFixed(1)} ${sy(f(x)).toFixed(1)} `
  }
  return d
}
const curve1 = computed(() => path((x) => x ** 3 - 3 * x))
const curve2 = computed(() => path((x) => 3 * x ** 2 - 3))
const xAxis = sy(0)
const yAxis = sx(0)
const vGrid = [-2, -1, 1, 2].map(sx)
const hGrid = [-4, 4, 8, 12, 16].map(sy)
</script>

<template>
  <div class="hero-visual" aria-hidden="true">
    <svg viewBox="0 0 520 392" role="img" xmlns="http://www.w3.org/2000/svg">
      <title>Maqueta de una celda de Jaiden con un gráfico</title>
      <!-- ventana -->
      <rect x="1" y="1" width="518" height="390" rx="16" class="win" />
      <path d="M1 17a16 16 0 0 1 16-16h486a16 16 0 0 1 16 16v26H1z" class="bar" />
      <line x1="1" y1="43" x2="519" y2="43" class="rule" />
      <rect x="14" y="11" width="22" height="22" rx="7" class="mark" />
      <path d="M28.5 17h-7.5l4.4 5-4.4 5h7.5" class="mark-glyph" />
      <text x="46" y="27" class="title">Bienvenida a Jaiden</text>
      <rect x="402" y="11" width="104" height="22" rx="7" class="btn" />
      <text x="454" y="26" class="btn-t" text-anchor="middle">▶ Ejecutar todo</text>

      <!-- celda de código -->
      <rect x="14" y="56" width="492" height="86" rx="10" class="cell" />
      <rect x="14" y="56" width="3" height="86" rx="1.5" class="accent" />
      <text x="28" y="78" class="gut">[1]</text>
      <text x="62" y="78" class="code"><tspan class="cmt"># Define una función</tspan></text>
      <text x="62" y="98" class="code"><tspan class="def">f</tspan><tspan class="op">(</tspan>x<tspan class="op">) = </tspan>x<tspan class="op">^</tspan><tspan class="num">3</tspan> <tspan class="op">-</tspan> <tspan class="num">3</tspan><tspan class="op">*</tspan>x</text>
      <text x="62" y="124" class="code"><tspan class="kw">plot</tspan><tspan class="op">(</tspan><tspan class="def">f</tspan><tspan class="op">(</tspan>x<tspan class="op">), </tspan><tspan class="fn">diff</tspan><tspan class="op">(</tspan><tspan class="def">f</tspan><tspan class="op">(</tspan>x<tspan class="op">), </tspan>x<tspan class="op">), </tspan>x<tspan class="op">, </tspan><tspan class="num">-3</tspan><tspan class="op">, </tspan><tspan class="num">3</tspan><tspan class="op">)</tspan></text>

      <!-- salida: gráfico -->
      <rect x="14" y="152" width="492" height="226" rx="10" class="cell" />
      <!-- leyenda -->
      <rect x="28" y="164" width="104" height="22" rx="11" class="chip" />
      <circle cx="42" cy="175" r="4" class="c1f" />
      <text x="52" y="179" class="legend">x³ − 3x</text>
      <rect x="140" y="164" width="106" height="22" rx="11" class="chip" />
      <circle cx="154" cy="175" r="4" class="c2f" />
      <text x="164" y="179" class="legend">3x² − 3</text>

      <g class="grid">
        <line v-for="(x, i) in vGrid" :key="'v' + i" :x1="x" :x2="x" :y1="T" :y2="B" />
        <line v-for="(y, i) in hGrid" :key="'h' + i" :x1="L" :x2="R" :y1="y" :y2="y" />
      </g>
      <g class="axis">
        <line :x1="L" :x2="R" :y1="xAxis" :y2="xAxis" />
        <line :x1="yAxis" :x2="yAxis" :y1="T" :y2="B" />
      </g>
      <path :d="curve2" class="curve c2" />
      <path :d="curve1" class="curve c1" />
      <text :x="L - 6" :y="sy(16) + 4" class="tick" text-anchor="end">16</text>
      <text :x="L - 6" :y="sy(8) + 4" class="tick" text-anchor="end">8</text>
      <text :x="L - 6" :y="sy(-4) + 4" class="tick" text-anchor="end">-4</text>
      <text :x="sx(-2)" :y="B + 14" class="tick" text-anchor="middle">-2</text>
      <text :x="sx(2)" :y="B + 14" class="tick" text-anchor="middle">2</text>
      <circle :cx="sx(-1)" :cy="sy(2)" r="4.5" class="dot" />
      <circle :cx="sx(1)" :cy="sy(-2)" r="4.5" class="dot" />
      <rect x="396" y="164" width="98" height="22" rx="11" class="chip" />
      <text x="445" y="179" class="legend" text-anchor="middle">zoom · mover</text>
    </svg>
  </div>
</template>

<style scoped>
.hero-visual { width: min(100%, 540px); filter: drop-shadow(var(--jd-shadow)); }
svg { display: block; width: 100%; height: auto; font-family: var(--vp-font-family-base); }
.win { fill: var(--vp-c-bg); stroke: var(--vp-c-divider); stroke-width: 1.5; }
.bar { fill: var(--jd-surface-2); }
.rule { stroke: var(--vp-c-divider); }
.mark { fill: var(--vp-c-brand-3); }
.mark-glyph { fill: none; stroke: var(--vp-button-brand-text); stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
.title { fill: var(--vp-c-text-1); font-size: 13px; font-weight: 600; }
.btn { fill: var(--vp-c-brand-3); }
.btn-t { fill: var(--vp-button-brand-text); font-size: 11px; font-weight: 600; }
.cell { fill: var(--jd-surface); stroke: var(--vp-c-divider); }
.accent { fill: var(--vp-c-brand-1); }
.gut { fill: var(--vp-c-text-3); font-family: var(--vp-font-family-mono); font-size: 11px; }
.code { fill: var(--vp-c-text-1); font-family: var(--vp-font-family-mono); font-size: 13px; white-space: pre; }
.cmt { fill: var(--jd-cmt); font-style: italic; }
.def { fill: var(--jd-def); }
.op { fill: var(--jd-op); }
.num { fill: var(--jd-num); }
.fn { fill: var(--jd-fn); }
.kw { fill: var(--jd-kw); font-weight: 600; }
.chip { fill: var(--jd-surface-2); stroke: var(--vp-c-divider); }
.legend { fill: var(--vp-c-text-2); font-size: 11px; font-family: var(--vp-font-family-mono); }
.c1f { fill: var(--jd-curve-1); }
.c2f { fill: var(--jd-curve-2); }
.grid line { stroke: var(--jd-plot-grid); }
.axis line { stroke: var(--jd-plot-axis); }
.tick { fill: var(--vp-c-text-3); font-size: 10px; font-family: var(--vp-font-family-mono); }
.curve { fill: none; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; }
.c1 { stroke: var(--jd-curve-1); }
.c2 { stroke: var(--jd-curve-2); }
.dot { fill: var(--jd-surface); stroke: var(--jd-curve-1); stroke-width: 2; }
</style>
