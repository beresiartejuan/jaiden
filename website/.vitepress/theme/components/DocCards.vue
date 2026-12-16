<script setup lang="ts">
import { withBase } from 'vitepress'

const cards = [
  {
    t: 'Empezar',
    d: 'Qué es Jaiden, cómo conseguirlo y tu primera hoja, paso a paso.',
    l: '/guia/introduccion',
    p: 'M4 5h7a3 3 0 0 1 3 3v12a2 2 0 0 0-2-2H4zM20 5h-7a3 3 0 0 0-3 3v12a2 2 0 0 1 2-2h8z',
  },
  {
    t: 'Usar Jaiden',
    d: 'Sintaxis, álgebra, cálculo, gráficos, hojas, exportación y ajustes.',
    l: '/guia/celdas',
    p: 'M4 4h16v12H4zM8 20h8M12 16v4M7 12l3-4 2 2 3-4',
  },
  {
    t: 'Asistente de IA',
    d: 'El chat lateral que lee tu hoja, actúa sobre ella con tu permiso y cómo conectarle un servicio de IA.',
    l: '/guia/asistente',
    p: 'M11 3l1.9 5.6L18.5 10.5l-5.6 1.9L11 18l-1.9-5.6L3.5 10.5l5.6-1.9zM19 15l.7 2.1 2.1.7-2.1.7L19 20.6l-.7-2.1-2.1-.7 2.1-.7z',
  },
  {
    t: 'Desarrollo',
    d: 'Arquitectura, cómo contribuir y cómo compilar Jaiden desde el código.',
    l: '/desarrollo/arquitectura',
    p: 'M8 9l-4 3 4 3M16 9l4 3-4 3M13 6l-2 12',
  },
  {
    t: 'Sobre Jaiden',
    d: 'Novedades de cada versión, privacidad y consulta rápida: funciones, atajos de teclado y formato .jaiden.',
    l: '/novedades',
    p: 'M7 3h8l4 4v14H7zM15 3v4h4M10 12h6M10 16h6',
  },
]
</script>

<template>
  <div class="doc-cards">
    <a v-for="c in cards" :key="c.t" class="card" :href="withBase(c.l)">
      <span class="ico" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path :d="c.p" /></svg>
      </span>
      <h3>{{ c.t }}</h3>
      <p>{{ c.d }}</p>
    </a>
  </div>
</template>

<style scoped>
/* Cinco tarjetas: 3 + 2 centradas en escritorio (rejilla de 6 columnas). */
.doc-cards { display: grid; grid-template-columns: repeat(6, 1fr); gap: 16px; margin: 28px 0 36px; }
.card { grid-column: span 2; }
.card:nth-child(4) { grid-column: 2 / span 2; }
.card:nth-child(5) { grid-column: 4 / span 2; }
.card { display: flex; flex-direction: column; gap: 0; padding: 22px 22px 24px; border-radius: 16px; text-decoration: none; color: inherit;
  background: var(--jd-glass); border: 1px solid var(--jd-glass-border);
  backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
  transition: transform .2s ease, border-color .2s ease, box-shadow .3s ease; }
.card:hover { transform: translateY(-2px); border-color: var(--jd-c2); box-shadow: 0 18px 50px -18px var(--jd-glow); }
.ico { display: grid; place-items: center; width: 40px; height: 40px; border-radius: 11px; color: #fff;
  background: linear-gradient(135deg, var(--jd-c1), var(--jd-c2) 60%, var(--jd-c3)); box-shadow: 0 8px 20px -8px var(--jd-glow); }
h3 { margin: 16px 0 6px; padding: 0; border: 0; font-size: 17px; font-weight: 700; line-height: 1.3; letter-spacing: -0.01em; color: var(--vp-c-text-1); }
p { margin: 0; font-size: 14.5px; line-height: 1.55; color: var(--vp-c-text-2); }
@media (max-width: 960px) {
  .doc-cards { grid-template-columns: repeat(2, 1fr); }
  .doc-cards .card, .doc-cards .card:nth-child(4), .doc-cards .card:nth-child(5) { grid-column: auto; }
  .doc-cards .card:last-child:nth-child(odd) { grid-column: 1 / -1; }
}
@media (max-width: 560px) { .doc-cards { grid-template-columns: 1fr; } .doc-cards .card:last-child { grid-column: auto; } }
@media (prefers-reduced-motion: reduce) { .card { transition: none; } .card:hover { transform: none; } }
</style>
