# Contribuir

¡Gracias por querer ayudar! Esta página resume cómo preparar el entorno, qué comandos usar y cómo está organizado el código.

## Preparar el entorno

Sigue la guía de [compilación desde el código](/guia/instalacion) (Node 24, pnpm, Rust y las dependencias de Tauri) y luego:

```bash
git clone https://github.com/beresiartejuan/jaiden.git
cd jaiden
pnpm install
pnpm tauri dev
```

## Scripts

Desde la raíz del repositorio:

| Comando | Qué hace |
| --- | --- |
| `pnpm tauri dev` | Aplicación de escritorio en modo desarrollo |
| `pnpm tauri build` | Compila los instaladores |
| `pnpm dev` | Solo el frontend en el navegador (sin comandos de Rust) |
| `pnpm build` | Comprueba tipos (`tsc`) y compila el frontend con Vite |
| `pnpm test` | Tests del frontend con Vitest |
| `pnpm check` | `svelte-check` sobre todo el proyecto |

Para el backend, dentro de `src-tauri/`:

```bash
cargo test      # tests del evaluador, muestreo, integración, memoria, PDF…
cargo clippy    # lints
cargo fmt       # formato
```

## Antes de abrir un pull request

1. `pnpm check` y `pnpm test` sin errores.
2. `cargo test` y `cargo clippy` sin errores ni avisos nuevos, si tocaste Rust.
3. Prueba el cambio en la aplicación (`pnpm tauri dev`), no solo con los tests.
4. Si cambias el contrato entre frontend y Rust, actualiza `src/lib/types.ts`, `src/lib/api.ts` y `docs/ARCHITECTURE.md`.

## Dónde está cada cosa

| Quiero cambiar… | Mira en… |
| --- | --- |
| Cómo se interpreta una línea de una celda | `src/lib/engine/` (`parse.ts`, `index.ts`) |
| El autocompletado | `src/lib/engine/completions.ts` |
| El formato `.jaiden` o el Markdown | `src/lib/sheet/` |
| La interfaz | `src/lib/components/` y `src/App.svelte` |
| Colores y temas | `src/styles.css` |
| El dibujado de gráficos | `src/lib/ui/plotRender.ts` y `components/Plot.svelte` |
| Funciones soportadas en gráficos e integrales | `src-tauri/src/expr/funcs.rs` |
| El muestreo o la integración | `src-tauri/src/plot.rs`, `integrate.rs` |
| El PDF o el límite de memoria | `src-tauri/src/pdf.rs`, `memory.rs` |

Más detalle en la [arquitectura](/desarrollo/arquitectura).

## Estas docs

El sitio vive en `website/` y es un proyecto **independiente** (su propio `package.json` y lockfile) hecho con [VitePress](https://vitepress.dev).

```bash
cd website
pnpm install
pnpm dev        # servidor local con recarga
pnpm build      # genera website/.vitepress/dist
pnpm preview    # sirve el resultado en http://localhost:4173/jaiden/
```

Se publica automáticamente en GitHub Pages cuando se hace push a `main` con cambios en `website/`. Las páginas están en español y usan LaTeX con la sintaxis `$...$` y `$$...$$`.

## Licencia

Jaiden se distribuye bajo la licencia **GPL-3.0-or-later**. Al contribuir aceptas que tu aporte se publique bajo esa misma licencia. Si planeas contribuir de forma sustancial, conviene abrir un *issue* para conversarlo.
