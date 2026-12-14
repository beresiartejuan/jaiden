import "@fontsource-variable/inter";
import "katex/dist/katex.min.css";
import "../src/styles.css";
import { mount } from "svelte";
import Host from "./Host.svelte";
import { ui } from "../src/lib/ui/state.svelte";

const glStat = { created: 0, live: 0, max: 0 };
(window as any).__gl = glStat;
const origGet = HTMLCanvasElement.prototype.getContext;
HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...a: any[]) {
  const ctx = (origGet as any).call(this, type, ...a);
  if (ctx && /webgl/.test(type) && !(this as any).__counted) {
    (this as any).__counted = true;
    glStat.created++;
    glStat.live++;
    glStat.max = Math.max(glStat.max, glStat.live);
    this.addEventListener("webglcontextlost", () => glStat.live--);
  }
  return ctx;
} as any;
const q = new URLSearchParams(location.search);
const N = Number(q.get("n") ?? 200);
const P3 = Number(q.get("p3") ?? 0); // number of 3D plots
const out: Record<string, number | string> = {};
const t = () => performance.now();
const raf = () => new Promise<void>((r) => { requestAnimationFrame(() => r()); setTimeout(r, 100); });

function plot(i: number) {
  const xs = Array.from({ length: 600 }, (_, k) => -3 + (6 * k) / 599);
  return { kind: "plot", line: 3, variable: "x", xMin: -3, xMax: 3, vars: {}, series: [{ label: "s", latex: "\\sin(x)", expr: "sin(x)", xs, ys: xs.map((x) => Math.sin(x + i)) }] };
}
function plot3(i: number) {
  const n = 40;
  const xs = Array.from({ length: n }, (_, k) => -2 + (4 * k) / (n - 1));
  const zs: number[] = [];
  for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) zs.push(Math.sin(a / 5 + i) * Math.cos(b / 5));
  return { kind: "plot3d", line: 3, xVar: "x", yVar: "y", xMin: -2, xMax: 2, yMin: -2, yMax: 2, vars: {}, series: [{ label: "f(x,y)", latex: "f(x,y)", expr: "sin(x)", nx: n, ny: n, xs, ys: xs, zs }] };
}

const cells: any[] = [];
let p3 = 0;
for (let i = 0; i < N; i++) {
  if (i % 2 === 0) {
    const items: any[] = [
      { kind: "assign", line: 1, latex: `f_{${i}}(x) = x^{${i % 7}} + \\sin(x)` },
      { kind: "result", line: 2, text: "", inputLatex: `\\frac{d}{dx} f_{${i}}(x)`, latex: `${i % 7} x^{${(i % 7) - 1}} + \\cos(x) + \\frac{\\sqrt{${i}}}{2}`, decimal: "1.5" },
    ];
    if (i % 10 === 0) items.push(plot(i));
    if (p3 < P3 && i % 4 === 0) { items.push(plot3(i)); p3++; }
    cells.push({ cell: { id: "c" + i, type: "math", source: `f${i}(x) = x^${i % 7} + sin(x)\ndiff(f${i}(x), x)\nplot(f${i}(x), x, -3, 3)` }, output: { durationMs: 3, items } });
  } else cells.push({ cell: { id: "c" + i, type: "markdown", source: `## Sección ${i}\n\nTexto con **negrita**, $x^2 + \\frac{${i}}{3}$ y\n\n$$\\int_0^{${i}} e^{-x^2}\\,dx$$\n\n- uno\n- dos` } });
}

async function main() {
  const t0 = t();
  mount(Host, { target: document.getElementById("app")!, props: { cells } });
  out.mountSync = Math.round(t() - t0);
  document.body.offsetHeight;
  out.mountPlusLayout = Math.round(t() - t0);
  await raf(); await raf();
  out.firstPaint = Math.round(t() - t0);
  out.domNodes = document.getElementsByTagName("*").length;
  out.cmEditors = document.querySelectorAll(".cm-editor").length;
  out.canvases = document.querySelectorAll("canvas").length;
  const s0 = t();
  for (let k = 0; k < 10; k++) { ui.selectedId = "c" + (k * 7); document.body.offsetHeight; await raf(); }
  out.selectAvgMs = Math.round((t() - s0) / 10);
  const s1 = t();
  for (let k = 0; k < 20; k++) { window.scrollTo(0, k * 3000); document.body.offsetHeight; await raf(); }
  out.scrollAvgMs = Math.round((t() - s1) / 20);
  out.docHeight = document.documentElement.scrollHeight;
  await new Promise((r) => setTimeout(r, 1500));
  const gl = (window as any).__gl;
  out.glCreated = gl?.created ?? -1;
  out.glLiveMax = gl?.max ?? -1;
  out.glLiveEnd = gl?.live ?? -1;
  document.getElementById("result")!.textContent = "RESULT " + JSON.stringify(out);
}
main();
