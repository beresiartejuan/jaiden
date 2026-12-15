<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref } from 'vue'
import type { SceneHandle } from './scene'

const canvas = ref<HTMLCanvasElement | null>(null)
const host = ref<HTMLElement | null>(null)
const ready = ref(false)
const failed = ref(false)

let handle: SceneHandle | null = null
let io: IntersectionObserver | null = null
let ro: ResizeObserver | null = null
let mo: MutationObserver | null = null
let visible = true
let disposed = false

const isDark = () => document.documentElement.classList.contains('dark')
const palette = () =>
  isDark()
    ? { low: '#7b3cc8', mid: '#c9a8f4', high: '#67e8f9', additive: true }
    : { low: '#5a2a9c', mid: '#7b3cc8', high: '#0891b2', additive: false }

function webglOk() {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch { return false }
}
const sync = () => handle?.setRunning(visible && !document.hidden)

onMounted(async () => {
  if (!canvas.value || !host.value) return
  if (!webglOk()) { failed.value = true; return }
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  try {
    const { createScene } = await import('./scene')
    if (disposed || !canvas.value) return
    handle = createScene(canvas.value, palette(), { reduced })
  } catch (e) {
    failed.value = true
    return
  }
  handle.resize()
  ready.value = true
  io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; sync() }, { threshold: 0 })
  io.observe(host.value)
  ro = new ResizeObserver(() => handle?.resize())
  ro.observe(host.value)
  mo = new MutationObserver(() => { handle?.setPalette(palette()); if (reduced) handle?.renderOnce() })
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  document.addEventListener('visibilitychange', sync)
  sync()
  if (reduced) handle.renderOnce()
})

onBeforeUnmount(() => {
  disposed = true
  io?.disconnect(); ro?.disconnect(); mo?.disconnect()
  document.removeEventListener('visibilitychange', sync)
  handle?.dispose()
  handle = null
})
</script>

<template>
  <div ref="host" class="scene" aria-hidden="true">
    <!-- Fallback estático: SVG con degradado y curvas; se ve mientras carga three o si no hay WebGL -->
    <svg class="fallback" :class="{ off: ready }" viewBox="0 0 800 500" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="hs-g" x1="0" x2="1">
          <stop offset="0" stop-color="var(--jd-c1)" /><stop offset="0.5" stop-color="var(--jd-c2)" /><stop offset="1" stop-color="var(--jd-c3)" />
        </linearGradient>
        <radialGradient id="hs-r" cx="50%" cy="50%" r="50%">
          <stop offset="0" stop-color="var(--jd-c2)" stop-opacity="0.28" /><stop offset="1" stop-color="var(--jd-c2)" stop-opacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="400" cy="260" rx="380" ry="200" fill="url(#hs-r)" />
      <g fill="none" stroke="url(#hs-g)" stroke-width="1.2" opacity="0.7">
        <path v-for="k in 9" :key="k"
          :d="`M0 ${250 + (k - 5) * 22} C 200 ${180 + (k - 5) * 30}, 320 ${330 + (k - 5) * 10}, 420 ${250 + (k - 5) * 22} S 660 ${170 + (k - 5) * 26}, 800 ${250 + (k - 5) * 22}`" />
      </g>
    </svg>
    <canvas ref="canvas" class="gl" :class="{ on: ready }" />
  </div>
</template>

<style scoped>
.scene { position: absolute; inset: 0; overflow: hidden; }
.gl, .fallback { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.gl { opacity: 0; transition: opacity 1.2s ease; }
.gl.on { opacity: 1; }
.fallback { transition: opacity 1s ease; }
.fallback.off { opacity: 0; }
</style>
