<script setup lang="ts">
import HeroScene from './HeroScene.vue'
</script>

<template>
  <section class="hero">
    <ClientOnly><HeroScene /></ClientOnly>
    <div class="veil" aria-hidden="true" />
    <div class="inner">
      <p class="kicker">Cuaderno de matemáticas libre para Linux y Windows</p>
      <h1>
        Derivadas, integrales y gráficas<br />{{ " " }}
        <span class="grad">en la misma hoja</span>
      </h1>
      <p class="tagline">
        Escribes una expresión por línea y Jaiden devuelve el resultado exacto en LaTeX, con su valor decimal cuando lo tiene.
        Las curvas 2D y las superficies 3D se dibujan en Rust, y la hoja se guarda en tu disco como archivo .jaiden,
        listo para exportar a Markdown o PDF.
      </p>
      <div class="cta">
        <a class="btn primary" href="#descargar">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m0 0l-4-4m4 4l4-4M4 20h16" /></svg>
          Descargar para Linux o Windows
        </a>
        <a class="btn ghost" href="/jaiden/guia/primeros-pasos">Ver los primeros pasos
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14m-6-6l6 6-6 6" /></svg>
        </a>
      </div>
      <p class="meta">Windows 10 y 11 (x64) · Linux x86_64 y ARM64: apt, .deb, .rpm, Arch y AppImage · <a href="https://github.com/beresiartejuan/jaiden/blob/main/LICENSE" target="_blank" rel="noopener">GPL-3.0</a></p>
      <p class="formula" aria-hidden="true">z = sin(x)·cos(y)</p>
    </div>
    <a class="scroll" href="#asi-se-ve" aria-label="Seguir bajando"><span /></a>
  </section>
</template>

<style scoped>
.hero { position: relative; min-height: min(92vh, 860px); display: grid; place-items: center; overflow: hidden; isolation: isolate; }
.veil { position: absolute; inset: 0; pointer-events: none;
  background:
    radial-gradient(ellipse 60% 55% at 50% 48%, var(--jd-hero-veil) 0%, transparent 70%),
    linear-gradient(to bottom, transparent 70%, var(--vp-c-bg) 100%); }
.inner { position: relative; z-index: 1; width: 100%; max-width: 980px; padding: 96px 20px 120px; text-align: center; }
.kicker { display: inline-block; margin: 0; padding: 6px 14px; border-radius: 999px; font-size: 13px; font-weight: 600; letter-spacing: .02em;
  color: var(--vp-c-brand-1); background: var(--jd-glass); border: 1px solid var(--jd-glass-border);
  backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); }
h1 { margin: 22px 0 0; font-size: clamp(34px, 6.6vw, 76px); line-height: 1.04; font-weight: 800; letter-spacing: -0.035em; color: var(--vp-c-text-1); text-wrap: balance; }
.grad { background: linear-gradient(100deg, var(--jd-c1) 0%, var(--jd-c2) 45%, var(--jd-c3) 100%); background-size: 200% 100%; -webkit-background-clip: text; background-clip: text; color: transparent; animation: shift 10s ease-in-out infinite alternate; }
@keyframes shift { to { background-position: 100% 0; } }
.tagline { margin: 24px auto 0; max-width: 40em; font-size: clamp(16px, 2vw, 19px); line-height: 1.6; color: var(--vp-c-text-2); text-wrap: pretty; }
.cta { display: flex; gap: 14px; justify-content: center; flex-wrap: wrap; margin-top: 36px; }
.btn { display: inline-flex; align-items: center; gap: 9px; padding: 13px 26px; border-radius: 12px; font-weight: 600; font-size: 15.5px; text-decoration: none; transition: transform .2s, box-shadow .2s, border-color .2s, background .2s; }
.btn.primary { color: #fff; background: linear-gradient(135deg, var(--jd-btn-1), var(--jd-btn-2)); box-shadow: 0 8px 30px -6px var(--jd-glow); }
.btn.primary:hover { transform: translateY(-2px); box-shadow: 0 14px 38px -6px var(--jd-glow); }
.btn.ghost { color: var(--vp-c-text-1); background: var(--jd-glass); border: 1px solid var(--jd-glass-border); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); }
.btn.ghost:hover { border-color: var(--jd-c2); transform: translateY(-2px); }
.meta { margin: 18px 0 0; font-size: 13.5px; color: var(--vp-c-text-2); }
.meta a { color: inherit; text-decoration: underline; text-decoration-color: var(--jd-glass-border); text-underline-offset: 3px; }
.meta a:hover { color: var(--vp-c-brand-1); }
.formula { margin: 40px 0 0; font-family: var(--vp-font-family-mono); font-size: 13px; letter-spacing: .08em; color: var(--vp-c-text-3); }
.scroll { position: absolute; bottom: 22px; left: 50%; transform: translateX(-50%); width: 24px; height: 38px; border: 2px solid var(--vp-c-text-3); border-radius: 14px; opacity: .6; z-index: 1; }
.scroll span { position: absolute; left: 50%; top: 7px; width: 3px; height: 8px; margin-left: -1.5px; border-radius: 2px; background: var(--vp-c-text-3); animation: wheel 1.8s infinite; }
@keyframes wheel { 0% { opacity: 1; transform: translateY(0); } 80%,100% { opacity: 0; transform: translateY(12px); } }
@media (max-width: 640px) {
  .hero { min-height: 0; } .inner { padding: 64px 16px 88px; }
  h1 br { display: none; }
  .cta { flex-direction: column; align-items: stretch; max-width: 340px; margin-left: auto; margin-right: auto; }
  .btn { justify-content: center; padding: 12px 22px; }
}
@media (prefers-reduced-motion: reduce) { .grad, .scroll span { animation: none; } }
</style>
