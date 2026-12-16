<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { observeReveal } from './reveal'

// Permisos por defecto del asistente (src-tauri/src/ai/config.rs, `Permissions::default`).
const perms = [
  { t: 'Leer la hoja', m: 'Activado', k: 'on' },
  { t: 'Insertar celdas', m: 'Preguntar', k: 'ask' },
  { t: 'Modificar y borrar celdas', m: 'Preguntar', k: 'ask' },
  { t: 'Ejecutar celdas', m: 'Preguntar', k: 'ask' },
  { t: 'Evaluar expresiones', m: 'Permitir', k: 'on' },
  { t: 'Acceder a internet', m: 'Bloquear', k: 'off' },
]
const root = ref<HTMLElement | null>(null)
let off = () => {}
onMounted(() => { if (root.value) off = observeReveal(root.value) })
onBeforeUnmount(() => off())
</script>

<template>
  <section id="asistente" class="sec" ref="root">
    <div class="split">
      <div class="perms rv" role="table" aria-label="Permisos por defecto del asistente">
        <div class="ph" role="row"><span role="columnheader">Permiso</span><span role="columnheader">Por defecto</span></div>
        <div v-for="p in perms" :key="p.t" class="pr" role="row">
          <span role="cell">{{ p.t }}</span>
          <span role="cell" class="mode" :class="p.k">{{ p.m }}</span>
        </div>
      </div>
      <header class="copy rv" style="--d: 120ms">
        <p class="eyebrow">Asistente de IA</p>
        <h2>Pregúntale por tu hoja; te pide permiso antes de cambiarla</h2>
        <p class="sub">
          Un chat lateral que lee tus celdas y sus resultados. Puede insertar, modificar o ejecutar celdas, y cada cambio se deshace con Ctrl+Z.
        </p>
        <p class="sub">
          Viene apagado. Funciona cuando conectas un servicio compatible con la API de OpenAI o de Anthropic, como OpenRouter,
          o un modelo que corre en tu equipo con Ollama o LM Studio. En ese caso la hoja no sale de tu equipo.
        </p>
        <p class="links">
          <a href="/jaiden/privacidad#asistente">Qué se envía y adónde</a>
          <a href="/jaiden/guia/asistente-configuracion">Conectar un servicio</a>
        </p>
      </header>
    </div>
  </section>
</template>

<style scoped>
.split { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); gap: 56px; align-items: center; }
.copy h2 { margin-top: 10px; }
.copy .sub { margin: 16px 0 0; }
.links { display: flex; flex-wrap: wrap; gap: 10px 24px; margin: 24px 0 0; }
.links a { color: var(--vp-c-brand-1); font-weight: 600; text-decoration: none; }
.links a::after { content: ' →'; }
.links a:hover { text-decoration: underline; }
.perms { border-radius: 16px; overflow: hidden; background: var(--jd-glass-strong); border: 1px solid var(--jd-glass-border);
  box-shadow: 0 30px 80px -30px var(--jd-glow); backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px); }
.ph, .pr { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 13px 18px; }
.ph { font-size: 12px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: var(--vp-c-text-3); border-bottom: 1px solid var(--jd-glass-border); }
.pr { font-size: 14.5px; color: var(--vp-c-text-1); }
.pr + .pr { border-top: 1px solid var(--jd-glass-border); }
.mode { flex: none; font-size: 12.5px; font-weight: 600; padding: 3px 10px; border-radius: 999px; }
.mode.on { color: var(--jd-def); background: color-mix(in srgb, var(--jd-def) 14%, transparent); }
.mode.ask { color: var(--vp-c-brand-1); background: var(--vp-c-brand-soft); }
.mode.off { color: var(--vp-c-text-2); background: var(--vp-c-bg-soft); border: 1px solid var(--vp-c-divider); }
@media (max-width: 900px) { .split { grid-template-columns: 1fr; gap: 36px; } .copy { order: -1; } }
@media (max-width: 480px) { .ph, .pr { padding: 12px 14px; } }
</style>
