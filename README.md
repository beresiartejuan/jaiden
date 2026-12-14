# Jaiden

Un cuaderno de matemáticas de escritorio, ligero y rápido: una especie de «Mathematica lite» construida sobre [Nerdamer](https://nerdamer.com).

**Documentación:** <https://beresiartejuan.github.io/jaiden/>

## Características

- **Cálculo simbólico** con Nerdamer 2.1: derivadas, integrales, límites, sumatorias, ecuaciones, matrices y más, con resultados exactos en LaTeX y aproximación decimal.
- **Celdas de cálculo y de texto** (Markdown con LaTeX), con estado compartido y autocompletado.
- **Gráficos 2D** muestreados en Rust, con zoom, desplazamiento, corte en discontinuidades y exportación a PNG.
- **Integración numérica** (`nintegrate`) en Rust, con límites infinitos y estimación del error.
- **Hojas `.jaiden`**: archivos JSON simples y legibles.
- **Exportar a Markdown** (con los gráficos como PNG) y **a PDF**; importar Markdown.
- **Unidad imaginaria configurable** (`i`, `j` u otra).
- **Límite de memoria** de la aplicación (Linux, cgroups de systemd).

## Instalación y desarrollo

Requisitos: Node.js 24, [pnpm](https://pnpm.io), [Rust](https://www.rust-lang.org/tools/install) y las [dependencias de sistema de Tauri 2](https://v2.tauri.app/start/prerequisites/). En Debian/Ubuntu:

```bash
sudo apt install pkg-config build-essential libwebkit2gtk-4.1-dev \
  libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev
```

```bash
pnpm install
pnpm tauri dev      # modo desarrollo
pnpm tauri build    # genera los instaladores
```

Otros scripts: `pnpm test` (Vitest), `pnpm check` (svelte-check) y, en `src-tauri/`, `cargo test` y `cargo clippy`. Más detalle en la [guía de instalación](https://beresiartejuan.github.io/jaiden/guia/instalacion) y en [Contribuir](https://beresiartejuan.github.io/jaiden/desarrollo/contribuir).

## Un vistazo

```text
f(x) = x^3 - 3*x
diff(f(x), x)
integrate(f(x), x)
plot(f(x), diff(f(x), x), x, -3, 3)
nintegrate(e^(-x^2), x, -inf, inf)
```

## Tecnologías

[Tauri 2](https://tauri.app) · [Svelte 5](https://svelte.dev) · TypeScript · Rust · [Nerdamer](https://nerdamer.com) · CodeMirror 6 · KaTeX · Vite · Vitest. La documentación usa [VitePress](https://vitepress.dev).

## Estructura

```text
src/             Frontend (Svelte + TS): engine/, sheet/, components/, ui/, api.ts
src-tauri/       Backend Rust: expr/, plot.rs, integrate.rs, files.rs, pdf.rs, memory.rs
docs/            Notas de arquitectura
website/         Sitio de documentación (VitePress, proyecto independiente)
.github/         Workflow que publica la documentación en GitHub Pages
```

## Licencia

Todavía no se eligió una licencia para este proyecto.
