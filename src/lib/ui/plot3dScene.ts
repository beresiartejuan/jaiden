// three.js scene for plot3d. Loaded lazily (dynamic import) so users without 3D never download it.
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { PALETTE } from "./plotRender";
import {
  BOX_H,
  BOX_HALF,
  GRADIENT,
  buildMesh,
  formatTick,
  gradientColors,
  gridLineIndices,
  itemRanges,
  niceTicks,
  type Plot3DItem,
  type Ranges,
} from "./plot3d";

export type Theme = "light" | "dark";

interface Colors {
  bg: string;
  fg: string;
  muted: string;
  edge: number;
  grid: number;
  wire: number;
}

const COLORS: Record<Theme, Colors> = {
  dark: { bg: "#21222b", fg: "#e8e9f0", muted: "#9a9db2", edge: 0x7b7e92, grid: 0x363846, wire: 0x11121a },
  light: { bg: "#ffffff", fg: "#1a1b26", muted: "#5d6075", edge: 0x8a8da2, grid: 0xdadbe6, wire: 0x2a2b3a },
};

const HOME_POS = new THREE.Vector3(2.9, 2.2, 3.3);
const HOME_TARGET = new THREE.Vector3(0, BOX_H * 0.42, 0);

export interface SceneOptions {
  theme: Theme;
  wireframe: boolean;
  /** Called when the scene changed and a frame should be drawn (the owner schedules it). */
  onInvalidate?: () => void;
  /** Fixed z range instead of the one fitted to the data (kept while a plot cell's constants change). */
  zRange?: [number, number];
}

/** Camera position and orbit target, to keep the user's view when a scene is rebuilt. */
export interface SceneView {
  pos: [number, number, number];
  target: [number, number, number];
}

export interface Scene3D {
  getView(): SceneView;
  setView(v: SceneView): void;
  /** Draws one frame now. */
  render(): void;
  resize(width: number, height: number, dpr: number): void;
  setTheme(theme: Theme): void;
  setWireframe(on: boolean): void;
  resetView(): void;
  /** Replaces the surfaces' data (same series, other values), keeping the camera. */
  setData(item: Plot3DItem, zRange?: [number, number]): void;
  /** Current axis ranges. */
  getRanges(): Ranges;
  /** Renders at `width` x `height` (px) with a solid theme background and returns a PNG. */
  snapshot(width: number, height: number, theme: Theme): Promise<Blob>;
  dispose(): void;
}

function makeLabel(text: string, color: string, size = 0.1): THREE.Sprite {
  const scale = 3;
  const font = `${20 * scale}px sans-serif`;
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d")!;
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width) + 8 * scale;
  const h = 28 * scale;
  c.width = w;
  c.height = h;
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, w / 2, h / 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set((size * w) / h, size, 1);
  return sp;
}

function disposeObject(o: THREE.Object3D) {
  o.traverse((n) => {
    const m = n as THREE.Mesh;
    m.geometry?.dispose();
    const mat = m.material as THREE.Material | THREE.Material[] | undefined;
    for (const x of Array.isArray(mat) ? mat : mat ? [mat] : []) {
      (x as THREE.SpriteMaterial).map?.dispose();
      x.dispose();
    }
  });
}

export function createScene(canvas: HTMLCanvasElement, first: Plot3DItem, opts: SceneOptions): Scene3D {
  let item = first;
  let theme = opts.theme;
  let wireframe = opts.wireframe;
  const invalidate = () => opts.onInvalidate?.();

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
  camera.position.copy(HOME_POS);
  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(HOME_TARGET);
  controls.enableDamping = false; // render on demand: no inertia loop
  controls.minDistance = 1.5;
  controls.maxDistance = 14;
  controls.update();
  controls.addEventListener("change", invalidate);

  scene.add(new THREE.AmbientLight(0xffffff, 1.1));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(2, 4, 3);
  const fill = new THREE.DirectionalLight(0xffffff, 0.9);
  fill.position.set(-3, 2, -2);
  scene.add(key, fill);

  const rangesOf = (it: Plot3DItem, z?: [number, number]): Ranges => {
    const r = itemRanges(it);
    return z ? { ...r, z } : r;
  };
  let ranges: Ranges = rangesOf(item, opts.zRange);
  // One surface is coloured by height, unless a plot cell chose its colour.
  let single = item.series.length === 1 && !item.series[0].color;

  /**
   * Objects taken out of the scene are disposed after the next frame: their replacements have then
   * taken over the same shader programs (disposing first would free them and compile them again).
   */
  const retired: THREE.Object3D[] = [];
  const retire = (o: THREE.Object3D) => retired.push(o);

  // --- surfaces ---
  const surfaces = new THREE.Group();
  const wires = new THREE.Group();
  /**
   * (Re)builds the surfaces' geometry from `item`. Meshes and materials are reused when the data
   * changes (sliders): a new material would make three.js compile its shaders again on every update.
   */
  function buildSurfaces() {
    const oldMeshes = surfaces.children as THREE.Mesh[];
    const oldWires = wires.children as THREE.LineSegments[];
    item.series.forEach((s, i) => {
      const m = buildMesh(s, ranges);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(m.positions, 3));
      geo.setIndex(new THREE.BufferAttribute(m.indices, 1));
      if (single) geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(m.positions.length), 3));
      geo.computeVertexNormals();
      const lg = new THREE.BufferGeometry();
      lg.setAttribute("position", geo.getAttribute("position"));
      lg.setIndex(new THREE.BufferAttribute(gridLineIndices(s.xs.length, s.ys.length, m.valid), 1));

      let mesh: THREE.Mesh | undefined = oldMeshes[i];
      if (mesh && mesh.userData.single === single) {
        mesh.geometry.dispose();
        mesh.geometry = geo;
        if (!single) (mesh.material as THREE.MeshStandardMaterial).color.set(s.color ?? PALETTE[i % PALETTE.length]);
      } else {
        if (mesh) {
          surfaces.remove(mesh);
          retire(mesh);
        }
        const material = new THREE.MeshStandardMaterial({
          side: THREE.DoubleSide,
          roughness: 0.55,
          metalness: 0.05,
          polygonOffset: true,
          polygonOffsetFactor: 1,
          polygonOffsetUnits: 1,
          ...(single ? { vertexColors: true } : { color: s.color ?? PALETTE[i % PALETTE.length] }),
        });
        mesh = new THREE.Mesh(geo, material);
        mesh.userData.single = single;
        surfaces.add(mesh);
      }
      mesh.userData.heights = m.heights;

      const wire: THREE.LineSegments | undefined = oldWires[i];
      if (wire) {
        wire.geometry.dispose();
        wire.geometry = lg;
      } else wires.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ transparent: true, opacity: 0.45 })));
    });
    for (const g of [surfaces, wires]) {
      for (const o of g.children.slice(item.series.length)) {
        g.remove(o);
        retire(o);
      }
    }
  }
  buildSurfaces();
  scene.add(surfaces, wires);

  // --- axes, box and labels (rebuilt when the theme changes) ---
  let decor: THREE.Group | null = null;

  function buildDecor(): THREE.Group {
    const c = COLORS[theme];
    const g = new THREE.Group();
    const H = BOX_HALF;
    const box = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(2 * H, BOX_H, 2 * H)),
      new THREE.LineBasicMaterial({ color: c.edge }),
    );
    box.position.y = BOX_H / 2;
    g.add(box);

    const toX = (v: number) => ((v - ranges.x[0]) / (ranges.x[1] - ranges.x[0]) * 2 - 1) * H;
    const toZ = (v: number) => ((v - ranges.y[0]) / (ranges.y[1] - ranges.y[0]) * 2 - 1) * H;
    const toY = (v: number) => ((v - ranges.z[0]) / (ranges.z[1] - ranges.z[0])) * BOX_H;

    const xt = niceTicks(ranges.x[0], ranges.x[1], 5);
    const yt = niceTicks(ranges.y[0], ranges.y[1], 5);
    const zt = niceTicks(ranges.z[0], ranges.z[1], 5);

    const grid: number[] = [];
    for (const v of xt) grid.push(toX(v), 0, -H, toX(v), 0, H);
    for (const v of yt) grid.push(-H, 0, toZ(v), H, 0, toZ(v));
    const gg = new THREE.BufferGeometry();
    gg.setAttribute("position", new THREE.Float32BufferAttribute(grid, 3));
    g.add(new THREE.LineSegments(gg, new THREE.LineBasicMaterial({ color: c.grid })));

    const put = (text: string, x: number, y: number, z: number, color = c.muted, size = 0.1) => {
      const sp = makeLabel(text, color, size);
      sp.position.set(x, y, z);
      g.add(sp);
    };
    const off = 0.16;
    for (const v of xt) put(formatTick(v), toX(v), 0, H + off);
    for (const v of yt) put(formatTick(v), H + off, 0, toZ(v));
    for (const v of zt) put(formatTick(v), -H - off, toY(v), H);
    put(item.xVar, 0, 0, H + 0.4, c.fg, 0.13);
    put(item.yVar, H + 0.4, 0, 0, c.fg, 0.13);
    put("z", -H - 0.4, BOX_H / 2, H, c.fg, 0.13);
    return g;
  }

  function rebuildDecor() {
    if (decor) {
      scene.remove(decor);
      retire(decor);
    }
    decor = buildDecor();
    scene.add(decor);
  }

  function applyTheme() {
    rebuildDecor();
    paintSurfaces();
  }

  /** Height colours and wire colour of the surfaces for the current theme. */
  function paintSurfaces() {
    const stops = GRADIENT[theme];
    for (const o of surfaces.children) {
      const mesh = o as THREE.Mesh;
      const heights = mesh.userData.heights as Float32Array;
      if (single) {
        (mesh.geometry.getAttribute("color") as THREE.BufferAttribute).array.set(gradientColors(heights, stops));
        mesh.geometry.getAttribute("color").needsUpdate = true;
      }
    }
    for (const o of wires.children) ((o as THREE.LineSegments).material as THREE.LineBasicMaterial).color.set(COLORS[theme].wire);
    wires.visible = wireframe;
  }
  applyTheme();

  let width = 1;
  let height = 1;
  let disposed = false;

  function render() {
    if (disposed) return;
    renderer.render(scene, camera);
    for (const o of retired.splice(0)) disposeObject(o);
  }

  function setSize(w: number, h: number, dpr: number) {
    width = Math.max(1, Math.floor(w));
    height = Math.max(1, Math.floor(h));
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  return {
    render,
    resize(w, h, dpr) {
      setSize(w, h, dpr);
      render();
    },
    setTheme(t) {
      if (t === theme) return;
      theme = t;
      applyTheme();
      invalidate();
    },
    setWireframe(on) {
      wireframe = on;
      wires.visible = on;
      invalidate();
    },
    getView() {
      return { pos: camera.position.toArray() as [number, number, number], target: controls.target.toArray() as [number, number, number] };
    },
    setView(v) {
      camera.position.fromArray(v.pos);
      controls.target.fromArray(v.target);
      controls.update();
      invalidate();
    },
    setData(next, z) {
      const prev = ranges;
      item = next;
      single = item.series.length === 1 && !item.series[0].color;
      ranges = rangesOf(item, z);
      buildSurfaces();
      // Tick labels are textures: only rebuilt when the ranges change.
      if (JSON.stringify(prev) !== JSON.stringify(ranges)) rebuildDecor();
      paintSurfaces();
      invalidate();
    },
    getRanges() {
      return ranges;
    },
    resetView() {
      camera.position.copy(HOME_POS);
      controls.target.copy(HOME_TARGET);
      controls.update();
      invalidate();
    },
    async snapshot(w, h, t) {
      const prevTheme = theme;
      const [pw, ph, pdpr] = [width, height, renderer.getPixelRatio()];
      if (t !== theme) {
        theme = t;
        applyTheme();
      }
      setSize(w, h, 1);
      scene.background = new THREE.Color(COLORS[t].bg);
      render();
      const blob: Blob | null = await new Promise((res) => canvas.toBlob(res, "image/png"));
      scene.background = null;
      if (prevTheme !== theme) {
        theme = prevTheme;
        applyTheme();
      }
      setSize(pw, ph, pdpr);
      render();
      if (!blob) throw new Error("No se pudo generar la imagen del gráfico.");
      return blob;
    },
    dispose() {
      disposed = true;
      controls.removeEventListener("change", invalidate);
      controls.dispose();
      disposeObject(scene);
      for (const o of retired.splice(0)) disposeObject(o);
      renderer.dispose();
      // Frees the GPU context right away: browsers cap live WebGL contexts (~16) and drop the oldest.
      renderer.forceContextLoss();
    },
  };
}
