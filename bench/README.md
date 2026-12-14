# bench/

Harness de rendimiento para hojas largas (no forma parte de la app ni de `pnpm build`).

1. `pnpm exec vite --config bench/vite.config.ts` (puerto 1499).
2. `bench/run.sh "?n=200&p3=20" 3` ejecuta 3 veces Chromium headless (el de Playwright en `~/.cache/ms-playwright`)
   y muestra tiempos de montaje, nodos DOM, editores CodeMirror y contextos WebGL creados/vivos.

`n` = número de celdas (mitad cálculo con KaTeX y gráficos 2D, mitad Markdown con KaTeX); `p3` = gráficos 3D.
Los tiempos de `selectAvgMs`/`scrollAvgMs` no son fiables en headless (los rAF se limitan a 100 ms).
