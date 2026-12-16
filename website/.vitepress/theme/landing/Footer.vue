<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { observeReveal } from './reveal'
const root = ref<HTMLElement | null>(null)
let off = () => {}
onMounted(() => { if (root.value) off = observeReveal(root.value) })
onBeforeUnmount(() => off())
const logo = "/jaiden/logo.svg"
const logoDark = "/jaiden/logo-dark.svg"
const year = new Date().getFullYear()
</script>

<template>
  <div ref="root">
    <section class="cta sec">
      <div class="box rv">
        <h2>La primera vez que lo abres, te espera una hoja de bienvenida</h2>
        <p>Recorre los tres tipos de celda (cálculo, texto y gráfico), las variables compartidas y los deslizadores. Ejecútala con Shift+Enter, cámbiala y guárdala como tu primera hoja.</p>
        <div class="row">
          <a class="btn primary" href="#descargar">Descargar para Linux o Windows</a>
          <a class="btn ghost" href="/jaiden/guia/primeros-pasos">Leer los primeros pasos</a>
        </div>
      </div>
    </section>
    <footer class="foot">
      <div class="cols">
        <div class="brand"><img class="lg-light" :src="logo" alt="" width="27" height="26" /><img class="lg-dark" :src="logoDark" alt="" width="27" height="26" /><strong>Jaiden</strong>
          <p>Cuaderno de matemáticas de escritorio para Linux y Windows.</p></div>
        <nav aria-label="Documentación"><h4>Documentación</h4>
          <a href="/jaiden/documentacion/">Ver toda la documentación</a><a href="/jaiden/guia/primeros-pasos">Primeros pasos</a><a href="/jaiden/guia/sintaxis">Sintaxis</a><a href="/jaiden/novedades">Novedades</a></nav>
        <nav aria-label="Proyecto"><h4>Proyecto</h4>
          <a href="https://github.com/beresiartejuan/jaiden" target="_blank" rel="noopener">GitHub</a>
          <a href="https://github.com/beresiartejuan/jaiden/releases" target="_blank" rel="noopener">Versiones</a>
          <a href="https://github.com/beresiartejuan/jaiden/issues" target="_blank" rel="noopener">Informar un problema</a>
          <a href="/jaiden/privacidad">Privacidad</a></nav>
      </div>
      <p class="legal">© {{ year }} Jaiden · Software libre bajo <a href="https://github.com/beresiartejuan/jaiden/blob/main/LICENSE" target="_blank" rel="noopener">GPL-3.0-or-later</a></p>
    </footer>
  </div>
</template>

<style scoped>
.lg-dark { display: none; }
.box { text-align: center; padding: 64px 32px; border-radius: 24px; border: 1px solid var(--jd-glass-border);
  background: radial-gradient(ellipse 70% 120% at 50% 0%, color-mix(in srgb, var(--jd-c2) 22%, transparent), transparent 70%), var(--jd-glass); }
.box h2 { max-width: 760px; margin-left: auto; margin-right: auto; }
.box p { max-width: 560px; margin: 14px auto 0; color: var(--vp-c-text-2); font-size: 17px; }
.row { display: flex; gap: 14px; justify-content: center; flex-wrap: wrap; margin-top: 30px; }
.btn { display: inline-flex; padding: 13px 28px; border-radius: 12px; font-weight: 600; font-size: 15.5px; text-decoration: none; transition: transform .2s, box-shadow .2s, border-color .2s; }
.btn.primary { color: #fff; background: linear-gradient(135deg, var(--jd-btn-1), var(--jd-btn-2)); box-shadow: 0 8px 30px -6px var(--jd-glow); }
.btn.ghost { color: var(--vp-c-text-1); border: 1px solid var(--jd-glass-border); background: var(--jd-glass); }
.btn:hover { transform: translateY(-2px); } .btn.ghost:hover { border-color: var(--jd-c2); }
.foot { margin-top: 96px; border-top: 1px solid var(--vp-c-divider); padding: 48px 24px 28px; background: var(--vp-c-bg-alt); }
.cols { max-width: 1120px; margin: 0 auto; display: grid; grid-template-columns: 2fr 1fr 1fr; gap: 32px; }
.brand { display: grid; grid-template-columns: auto 1fr; align-items: center; column-gap: 10px; align-content: start; }
.brand p { grid-column: 1 / -1; margin: 10px 0 0; font-size: 14px; color: var(--vp-c-text-2); }
nav { display: flex; flex-direction: column; gap: 8px; }
h4 { margin: 0 0 4px; font-size: 13px; letter-spacing: .08em; text-transform: uppercase; color: var(--vp-c-text-1); }
nav a { font-size: 14px; color: var(--vp-c-text-2); text-decoration: none; } nav a:hover { color: var(--vp-c-brand-1); }
.legal { max-width: 1120px; margin: 36px auto 0; padding-top: 20px; border-top: 1px solid var(--vp-c-divider); font-size: 13px; color: var(--vp-c-text-2); }
.legal a { color: var(--vp-c-brand-1); }
@media (max-width: 640px) { .cols { grid-template-columns: 1fr 1fr; } .brand { grid-column: 1 / -1; } .box { padding: 44px 18px; } .row { flex-direction: column; align-items: stretch; } .btn { justify-content: center; } .foot { margin-top: 72px; padding: 40px 16px 24px; } }
</style>

<style>
.dark .foot .lg-light { display: none; }
.dark .foot .lg-dark { display: inline-block; }
</style>
