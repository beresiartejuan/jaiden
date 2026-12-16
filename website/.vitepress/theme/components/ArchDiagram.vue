<script setup lang="ts">
// Diagrama de la arquitectura, en SVG inline y con las variables de color del tema.
</script>

<template>
  <figure class="arch">
    <svg viewBox="0 0 760 534" role="img" aria-labelledby="arch-t" xmlns="http://www.w3.org/2000/svg">
      <title id="arch-t">Arquitectura de Jaiden: interfaz Svelte y motor Nerdamer en el frontend, módulos Rust en el backend, conectados por los comandos de Tauri</title>
      <defs>
        <marker id="ah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0 0L10 5L0 10z" class="head" />
        </marker>
      </defs>

      <!-- Frontend -->
      <rect x="10" y="10" width="740" height="238" rx="16" class="zone" />
      <text x="28" y="36" class="zt">Frontend · Svelte 5 + TypeScript (webview)</text>

      <rect x="30" y="54" width="210" height="76" rx="12" class="box" />
      <text x="135" y="82" class="bt" text-anchor="middle">App.svelte + components/</text>
      <text x="135" y="102" class="bs" text-anchor="middle">celdas, editor CodeMirror, gráficos</text>
      <text x="135" y="118" class="bs" text-anchor="middle">en canvas, ajustes, atajos</text>

      <rect x="275" y="54" width="210" height="76" rx="12" class="box hi" />
      <text x="380" y="82" class="bt" text-anchor="middle">engine/</text>
      <text x="380" y="102" class="bs" text-anchor="middle">intérprete de celdas sobre</text>
      <text x="380" y="118" class="bs" text-anchor="middle">Nerdamer 2.1 (sin UI)</text>

      <rect x="520" y="54" width="210" height="76" rx="12" class="box" />
      <text x="625" y="82" class="bt" text-anchor="middle">sheet/</text>
      <text x="625" y="102" class="bs" text-anchor="middle">modelo de hoja, .jaiden</text>
      <text x="625" y="118" class="bs" text-anchor="middle">e import/export Markdown</text>

      <line x1="240" y1="92" x2="272" y2="92" class="arrow" marker-end="url(#ah)" marker-start="url(#ah)" />
      <line x1="485" y1="92" x2="517" y2="92" class="arrow" marker-end="url(#ah)" marker-start="url(#ah)" />

      <rect x="30" y="160" width="700" height="64" rx="12" class="box api" />
      <text x="380" y="186" class="bt" text-anchor="middle">api.ts · wrappers tipados de los comandos de Tauri</text>
      <text x="380" y="206" class="bs" text-anchor="middle">invoke() · JSON · errores como texto que se muestra en la celda</text>
      <line x1="135" y1="130" x2="135" y2="158" class="arrow" marker-end="url(#ah)" />
      <line x1="380" y1="130" x2="380" y2="158" class="arrow" marker-end="url(#ah)" />
      <line x1="625" y1="130" x2="625" y2="158" class="arrow" marker-end="url(#ah)" />

      <!-- puente -->
      <line x1="380" y1="224" x2="380" y2="268" class="arrow dash" marker-end="url(#ah)" marker-start="url(#ah)" />
      <text x="394" y="250" class="note">IPC de Tauri</text>

      <!-- Backend -->
      <rect x="10" y="270" width="740" height="254" rx="16" class="zone rust" />
      <text x="28" y="296" class="zt">Backend · Rust (src-tauri)</text>

      <rect x="30" y="312" width="160" height="62" rx="12" class="box" />
      <text x="110" y="338" class="bt" text-anchor="middle">plot.rs</text>
      <text x="110" y="356" class="bs" text-anchor="middle">muestreo adaptativo</text>

      <rect x="205" y="312" width="160" height="62" rx="12" class="box" />
      <text x="285" y="338" class="bt" text-anchor="middle">integrate.rs</text>
      <text x="285" y="356" class="bs" text-anchor="middle">integración numérica</text>

      <rect x="380" y="312" width="160" height="62" rx="12" class="box" />
      <text x="460" y="338" class="bt" text-anchor="middle">expr/</text>
      <text x="460" y="356" class="bs" text-anchor="middle">parser + evaluador</text>

      <rect x="555" y="312" width="175" height="62" rx="12" class="box" />
      <text x="642" y="338" class="bt" text-anchor="middle">files.rs</text>
      <text x="642" y="356" class="bs" text-anchor="middle">leer y escribir hojas, PNG</text>

      <rect x="30" y="388" width="335" height="56" rx="12" class="box" />
      <text x="197" y="412" class="bt" text-anchor="middle">pdf.rs</text>
      <text x="197" y="430" class="bs" text-anchor="middle">PDF directo en Linux (WebKitGTK)</text>

      <rect x="380" y="388" width="350" height="56" rx="12" class="box" />
      <text x="555" y="412" class="bt" text-anchor="middle">memory.rs</text>
      <text x="555" y="430" class="bs" text-anchor="middle">límite de RAM con cgroups de systemd (Linux)</text>

      <rect x="30" y="458" width="335" height="56" rx="12" class="box" />
      <text x="197" y="482" class="bt" text-anchor="middle">ai/</text>
      <text x="197" y="500" class="bs" text-anchor="middle">conector de IA, llaves, web_fetch</text>

      <rect x="380" y="458" width="350" height="56" rx="12" class="box" />
      <text x="555" y="482" class="bt" text-anchor="middle">updates.rs</text>
      <text x="555" y="500" class="bs" text-anchor="middle">canal de actualización: updater, apt o manual</text>

      <line x1="365" y1="343" x2="378" y2="343" class="arrow" marker-end="url(#ah)" />
      <line x1="190" y1="343" x2="203" y2="343" class="arrow" marker-end="url(#ah)" />
    </svg>
    <figcaption>El frontend hace el cálculo simbólico; Rust hace el trabajo numérico y de archivos. Entre ambos hay un contrato de comandos Tauri.</figcaption>
  </figure>
</template>

<style scoped>
.arch { margin: 24px 0; }
svg { display: block; width: 100%; height: auto; font-family: var(--vp-font-family-base); }
figcaption { margin-top: 8px; text-align: center; color: var(--vp-c-text-3); font-size: 13px; }
.zone { fill: var(--vp-c-bg-soft); stroke: var(--vp-c-divider); }
.zone.rust { fill: var(--vp-c-bg-alt); }
.zt { fill: var(--vp-c-brand-1); font-size: 12.5px; font-weight: 650; letter-spacing: 0.04em; text-transform: uppercase; }
.box { fill: var(--vp-c-bg); stroke: var(--vp-c-divider); stroke-width: 1.2; }
.box.hi { stroke: var(--vp-c-brand-1); fill: var(--vp-c-brand-soft); }
.box.api { stroke-dasharray: 5 4; }
.bt { fill: var(--vp-c-text-1); font-size: 14px; font-weight: 600; font-family: var(--vp-font-family-mono); }
.bs { fill: var(--vp-c-text-2); font-size: 12px; }
.arrow { stroke: var(--vp-c-text-3); stroke-width: 1.5; fill: none; }
.arrow.dash { stroke-dasharray: 4 4; stroke: var(--vp-c-brand-1); }
.arrow.thin { stroke-width: 1; opacity: 0.6; }
.head { fill: var(--vp-c-text-3); }
.note { fill: var(--vp-c-brand-1); font-size: 12px; }
</style>
