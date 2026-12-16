<script setup lang="ts">
// Detalle completo de una versión en /novedades.
//
// El detalle va como slot en el Markdown, así queda en el HTML generado (lo indexa la
// búsqueda local) y en llms-full.txt. Sin JavaScript se ve como un <details> nativo; al
// hidratar, pasa a un botón que abre un <dialog> modal: foco dentro del diálogo, Esc y
// clic fuera lo cierran, y el foco vuelve al botón. #<versión>-detalle en la URL lo abre.
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'

const props = defineProps<{
  /** Versión, p. ej. "0.9.1" (o "proxima" para la sección sin publicar). */
  version: string
  /** Título del diálogo; por defecto «Jaiden <versión>». */
  title?: string
  /** Fecha legible, p. ej. "16 dic 2026". */
  date?: string
}>()

const id = `${props.version}-detalle`
const heading = props.title ?? `Jaiden ${props.version}`
const enhanced = ref(false)
const dialog = ref<HTMLDialogElement | null>(null)
const opener = ref<HTMLButtonElement | null>(null)
const body = ref<HTMLElement | null>(null)

function setHash(hash: string) {
  const url = location.pathname + location.search + hash
  history.replaceState(history.state, '', url)
}

function open(focusTarget?: HTMLElement | null) {
  const d = dialog.value
  if (!d) return
  // Un solo detalle abierto a la vez (p. ej. al cambiar el hash con otro ya abierto).
  const hash = location.hash
  document.querySelectorAll<HTMLDialogElement>('dialog.rn-dialog[open]').forEach((other) => {
    if (other !== d) other.close()
  })
  if (location.hash !== hash) setHash(hash)
  if (!d.open) {
    d.showModal()
    document.documentElement.classList.add('rn-lock')
  }
  if (location.hash !== `#${id}` && !focusTarget) setHash(`#${id}`)
  if (focusTarget) {
    focusTarget.scrollIntoView({ block: 'start' })
  } else if (body.value) {
    body.value.scrollTop = 0
  }
}

function close() {
  dialog.value?.close()
}

function onClose() {
  // Se cerró porque se abrió otro detalle: ese se queda con el hash y el foco.
  if (document.querySelector('dialog.rn-dialog[open]')) return
  document.documentElement.classList.remove('rn-lock')
  if (location.hash) setHash('')
  opener.value?.focus()
}

// Clic en el fondo: el <dialog> no tiene relleno, así que un clic cuyo destino es el
// propio diálogo cayó fuera del panel. Se exige que también empezara fuera, para no
// cerrar al seleccionar texto y soltar el ratón fuera.
let downOnBackdrop = false
function onPointerDown(e: PointerEvent) {
  downOnBackdrop = e.target === dialog.value
}
function onClick(e: MouseEvent) {
  if (downOnBackdrop && e.target === dialog.value) close()
  downOnBackdrop = false
}

function syncWithHash() {
  const raw = location.hash.slice(1)
  if (!raw) return
  let target: string
  try {
    target = decodeURIComponent(raw)
  } catch {
    return
  }
  if (target === id) return open()
  // Un ancla dentro del detalle (p. ej. desde la búsqueda): abre el diálogo y va a ella.
  const el = document.getElementById(target)
  if (el && body.value?.contains(el)) open(el)
}

onMounted(async () => {
  enhanced.value = true
  await nextTick()
  syncWithHash()
  window.addEventListener('hashchange', syncWithHash)
})

onBeforeUnmount(() => {
  window.removeEventListener('hashchange', syncWithHash)
  document.documentElement.classList.remove('rn-lock')
})
</script>

<template>
  <div :id="id" class="rn">
    <template v-if="enhanced">
      <button
        ref="opener"
        type="button"
        class="rn-trigger"
        aria-haspopup="dialog"
        :aria-controls="`${id}-dialogo`"
        @click="open()"
      >
        Ver todos los cambios
        <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>
      </button>
      <dialog
        :id="`${id}-dialogo`"
        ref="dialog"
        class="rn-dialog"
        :aria-labelledby="`${id}-titulo`"
        @close="onClose"
        @pointerdown="onPointerDown"
        @click="onClick"
      >
        <div class="rn-panel">
          <header class="rn-head">
            <div>
              <h2 :id="`${id}-titulo`" class="rn-title">{{ heading }}</h2>
              <p v-if="date" class="rn-date">{{ date }}</p>
            </div>
            <button type="button" class="rn-close" aria-label="Cerrar" autofocus @click="close">
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>
            </button>
          </header>
          <div ref="body" class="rn-body" tabindex="-1">
            <slot />
          </div>
        </div>
      </dialog>
    </template>
    <details v-else class="rn-fallback">
      <summary class="rn-trigger">Ver todos los cambios</summary>
      <div class="rn-body">
        <slot />
      </div>
    </details>
  </div>
</template>

<style scoped>
.rn { margin: 14px 0 8px; scroll-margin-top: calc(var(--vp-nav-height) + 24px); }

.rn-trigger {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 6px 14px; border-radius: 999px; cursor: pointer;
  font-size: 14px; font-weight: 600; line-height: 1.4;
  color: var(--vp-c-brand-1); background: var(--vp-c-brand-soft);
  border: 1px solid transparent;
  transition: border-color .15s ease, background-color .15s ease;
}
.rn-trigger:hover { border-color: var(--vp-c-brand-1); }
.rn-trigger:focus-visible { outline: 2px solid var(--vp-c-brand-1); outline-offset: 2px; }
summary.rn-trigger { list-style: none; }
summary.rn-trigger::-webkit-details-marker { display: none; }
summary.rn-trigger::after { content: '▾'; font-size: 12px; }
.rn-fallback[open] > summary.rn-trigger::after { content: '▴'; }
.rn-fallback > .rn-body { margin-top: 8px; padding: 4px 18px 8px; border-left: 2px solid var(--vp-c-brand-soft); }

.rn-dialog {
  padding: 0; border: 1px solid var(--vp-c-divider); border-radius: 16px;
  width: min(720px, calc(100vw - 32px));
  max-width: none; max-height: min(85vh, 900px); max-height: min(85dvh, 900px);
  color: var(--vp-c-text-1); background: var(--vp-c-bg);
  box-shadow: 0 24px 70px -20px rgba(0, 0, 0, .45);
  overflow: hidden;
}
.rn-dialog[open] { display: flex; }
.rn-dialog::backdrop { background: rgba(10, 8, 20, .55); backdrop-filter: blur(3px); -webkit-backdrop-filter: blur(3px); }
.rn-panel { display: flex; flex-direction: column; min-height: 0; width: 100%; }

.rn-head {
  display: flex; align-items: flex-start; justify-content: space-between; gap: 12px;
  padding: 18px 20px 14px; border-bottom: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
}
.rn-title {
  margin: 0 !important; padding: 0 !important; border: 0 !important;
  font-size: 20px; line-height: 1.3; font-weight: 700; letter-spacing: -0.01em;
}
.rn-date { margin: 2px 0 0 !important; font-size: 13.5px; line-height: 1.4; color: var(--vp-c-text-2); }
.rn-close {
  flex: none; display: grid; place-items: center; width: 36px; height: 36px; border-radius: 10px;
  color: var(--vp-c-text-2); cursor: pointer;
}
.rn-close:hover { color: var(--vp-c-text-1); background: var(--vp-c-default-soft); }
.rn-close:focus-visible { outline: 2px solid var(--vp-c-brand-1); outline-offset: 1px; }

.rn-dialog .rn-body {
  flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain;
  padding: 4px 22px 20px;
}
.rn-body:focus { outline: none; }
.rn-body :deep(h3) { margin: 22px 0 6px; font-size: 16px; color: var(--vp-c-brand-1); }
.rn-body :deep(h3 .header-anchor) { display: none; }
.rn-body :deep(ul) { margin: 6px 0 10px; }
.rn-body :deep(li + li) { margin-top: 6px; }
.rn-body :deep(p:last-child) { margin-bottom: 0; }

@media (max-width: 480px) {
  .rn-dialog { width: calc(100vw - 16px); max-height: calc(100dvh - 16px); border-radius: 12px; }
  .rn-head { padding: 14px 14px 12px; }
  .rn-dialog .rn-body { padding: 2px 16px 16px; }
  .rn-fallback > .rn-body { padding: 2px 0 8px 12px; }
}
@media (prefers-reduced-motion: reduce) { .rn-trigger { transition: none; } }
</style>

<style>
/* Mientras un diálogo está abierto, la página de fondo no se desplaza. */
html.rn-lock { overflow: hidden; }
</style>
