// Escena 3D de la portada. Se importa dinámicamente (solo en el cliente) y usa
// imports con nombre de three para que el bundler pueda sacudir lo que no se usa.
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, BufferGeometry, Float32BufferAttribute,
  Uint32BufferAttribute, ShaderMaterial, LineSegments, Points, Color, AdditiveBlending,
  NormalBlending,
} from 'three'

export interface ScenePalette { low: string; mid: string; high: string; additive: boolean }
export interface SceneHandle {
  setPalette(p: ScenePalette): void
  setRunning(on: boolean): void
  resize(): void
  renderOnce(): void
  dispose(): void
}

const N = 90 // vértices por lado
const SIZE = 15

const VERT = /* glsl */ `
  uniform float uTime;
  uniform float uPoint;
  varying float vH;
  varying float vFade;
  void main() {
    vec3 p = position;
    float r = length(p.xz);
    float t = uTime;
    // z = sin(x)·cos(y) deformándose lentamente, más una onda radial
    float h = sin(p.x * 0.6 + t * 0.5) * cos(p.z * 0.6 - t * 0.4) * 2.0;
    h += 0.45 * sin(r * 1.2 - t * 0.9);
    h *= (1.0 - smoothstep(${(SIZE * 0.3).toFixed(2)}, ${(SIZE * 1.0).toFixed(2)}, r)) * 0.85 + 0.15;
    p.y = h;
    vH = clamp(h / 2.8 * 0.5 + 0.5, 0.0, 1.0);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vFade = (1.0 - smoothstep(${(SIZE * 0.35).toFixed(2)}, ${(SIZE * 1.05).toFixed(2)}, r)) * (1.0 - smoothstep(8.0, 34.0, -mv.z));
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uPoint * (22.0 / -mv.z);
  }
`
const FRAG = /* glsl */ `
  uniform vec3 uLow; uniform vec3 uMid; uniform vec3 uHigh;
  uniform float uAlpha; uniform float uRound; uniform float uGain;
  varying float vH; varying float vFade;
  void main() {
    if (uRound > 0.5) {
      vec2 c = gl_PointCoord - 0.5;
      float d = length(c);
      if (d > 0.5) discard;
    }
    vec3 col = vH < 0.5 ? mix(uLow, uMid, vH * 2.0) : mix(uMid, uHigh, (vH - 0.5) * 2.0);
    float a = uAlpha * vFade * (0.7 + 0.3 * vH);
    gl_FragColor = vec4(col * uGain, a);
  }
`

export function createScene(canvas: HTMLCanvasElement, palette: ScenePalette, opts: { reduced: boolean }): SceneHandle {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' })
  renderer.setClearColor(0x000000, 0)
  const scene = new Scene()
  const camera = new PerspectiveCamera(42, 1, 0.1, 80)
  camera.position.set(0, 8, 17)
  camera.lookAt(0, 0, 0)
  const group = new Group()
  scene.add(group)
  group.position.y = -1.6

  // Rejilla: posiciones planas (y se calcula en el vertex shader)
  const pos = new Float32Array(N * N * 3)
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const k = (i * N + j) * 3
    pos[k] = (i / (N - 1) - 0.5) * SIZE * 2.0
    pos[k + 1] = 0
    pos[k + 2] = (j / (N - 1) - 0.5) * SIZE * 2.0
  }
  const idx: number[] = []
  const STEP = 2 // una línea de cada 3 para una malla aireada
  for (let i = 0; i < N; i++) for (let j = 0; j < N - 1; j++) {
    if (i % STEP === 0) idx.push(i * N + j, i * N + j + 1)
    if (i < N - 1 && j % STEP === 0) idx.push(i * N + j, (i + 1) * N + j)
  }
  const lineGeo = new BufferGeometry()
  lineGeo.setAttribute('position', new Float32BufferAttribute(pos, 3))
  lineGeo.setIndex(new Uint32BufferAttribute(idx, 1))
  const pts: number[] = []
  for (let i = 0; i < N; i += STEP) for (let j = 0; j < N; j += STEP) {
    const k = (i * N + j) * 3
    pts.push(pos[k], 0, pos[k + 2])
  }
  const pointGeo = new BufferGeometry()
  pointGeo.setAttribute('position', new Float32BufferAttribute(pts, 3))

  const uniforms = () => ({
    uTime: { value: 0 }, uPoint: { value: 1 },
    uLow: { value: new Color() }, uMid: { value: new Color() }, uHigh: { value: new Color() },
    uAlpha: { value: 0.5 }, uRound: { value: 0 }, uGain: { value: 1 },
  })
  const lineMat = new ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: uniforms(), transparent: true, depthWrite: false })
  const pointMat = new ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: uniforms(), transparent: true, depthWrite: false })
  pointMat.uniforms.uRound.value = 1
  pointMat.uniforms.uPoint.value = 3.4
  const lines = new LineSegments(lineGeo, lineMat)
  const points = new Points(pointGeo, pointMat)
  group.add(lines, points)

  function setPalette(p: ScenePalette) {
    for (const m of [lineMat, pointMat]) {
      m.uniforms.uLow.value.set(p.low)
      m.uniforms.uMid.value.set(p.mid)
      m.uniforms.uHigh.value.set(p.high)
      m.blending = p.additive ? AdditiveBlending : NormalBlending
      m.needsUpdate = true
    }
    lineMat.uniforms.uGain.value = pointMat.uniforms.uGain.value = p.additive ? 1.9 : 1
    lineMat.uniforms.uAlpha.value = p.additive ? 0.8 : 0.85
    pointMat.uniforms.uAlpha.value = p.additive ? 0.6 : 1
  }
  setPalette(palette)

  // Parallax: el puntero inclina la escena (suavizado)
  const target = { x: 0, y: 0 }
  const cur = { x: 0, y: 0 }
  const onMove = (e: PointerEvent) => {
    target.x = (e.clientX / window.innerWidth - 0.5) * 2
    target.y = (e.clientY / window.innerHeight - 0.5) * 2
  }
  window.addEventListener('pointermove', onMove, { passive: true })

  let raf = 0
  let running = false
  let last = 0
  let time = 3.2
  let spin = 0.6

  function draw() {
    group.rotation.y = spin + cur.x * 0.35
    group.rotation.x = cur.y * 0.14
    lineMat.uniforms.uTime.value = pointMat.uniforms.uTime.value = time
    renderer.render(scene, camera)
  }
  function frame(now: number) {
    raf = requestAnimationFrame(frame)
    const dt = Math.min((now - last) / 1000, 0.05)
    last = now
    time += dt
    spin += dt * 0.06
    cur.x += (target.x - cur.x) * Math.min(1, dt * 3)
    cur.y += (target.y - cur.y) * Math.min(1, dt * 3)
    draw()
  }
  function setRunning(on: boolean) {
    if (opts.reduced) { if (on) draw(); return }
    if (on && !running) { running = true; last = performance.now(); raf = requestAnimationFrame(frame) }
    else if (!on && running) { running = false; cancelAnimationFrame(raf) }
  }
  function resize() {
    const w = canvas.clientWidth || 1
    const h = canvas.clientHeight || 1
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.position.set(0, w < 700 ? 10 : 8, w < 700 ? 24 : 17)
    camera.lookAt(0, 0, 0)
    camera.updateProjectionMatrix()
    if (!running) draw()
  }
  function dispose() {
    running = false
    cancelAnimationFrame(raf)
    window.removeEventListener('pointermove', onMove)
    lineGeo.dispose(); pointGeo.dispose(); lineMat.dispose(); pointMat.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
  }
  return { setPalette, setRunning, resize, renderOnce: draw, dispose }
}
