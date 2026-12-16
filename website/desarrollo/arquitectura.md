# Arquitectura

Jaiden es una aplicación de escritorio [Tauri 2](https://tauri.app) con frontend en Svelte 5 y TypeScript y backend en Rust. El cálculo simbólico corre en el frontend (Nerdamer, en un Web Worker); el muestreo y la integración numéricos, los archivos, el PDF, la memoria, el conector de IA y las actualizaciones, en Rust. Esta página es el resumen; el detalle de cada módulo está en [`docs/ARCHITECTURE.md`](https://github.com/beresiartejuan/jaiden/blob/main/docs/ARCHITECTURE.md).

<ArchDiagram />

## Estructura del repositorio

```text
jaiden/
├── src/                          # Frontend (Svelte 5 + TS)
│   ├── App.svelte                # Composición: crea la sesión y los flujos, decide la vista
│   └── lib/
│       ├── engine/               # Intérprete de celdas sobre Nerdamer, en un Web Worker
│       ├── sheet/                # La hoja abierta: sesión, edición, ejecución, formatos
│       ├── app/                  # Flujos: archivos, recuperación, atajos, arranque, asistente
│       ├── ai/                   # Asistente: chat, herramientas, configuración
│       ├── home/                 # Pantalla de inicio: biblioteca y vistas previas
│       ├── ui/                   # Estado de UI, editor, gráficos, Markdown, PDF
│       ├── components/           # Componentes Svelte
│       ├── api.ts                # Wrappers tipados de los comandos Tauri
│       └── types.ts              # Tipos compartidos (contrato entre módulos)
├── src-tauri/                    # Backend Rust
│   └── src/
│       ├── expr/                 # Parser + evaluador de expresiones numéricas
│       ├── plot.rs               # Muestreo de funciones 2D
│       ├── surface.rs            # Muestreo de superficies 3D
│       ├── integrate.rs          # Integración numérica
│       ├── files.rs              # Leer/escribir hojas (atómico, gzip) y binarios
│       ├── recovery.rs           # Instantáneas de recuperación
│       ├── config.rs             # Configuración de la aplicación (config.json)
│       ├── preview.rs            # Vista previa de hojas para la pantalla de inicio
│       ├── pdf.rs                # Exportación a PDF
│       ├── pdf_background.rs     # Fondo oscuro en el PDF
│       ├── memory.rs             # Límite de memoria (Linux/systemd)
│       ├── updates.rs            # Canal de actualización (updater, apt o manual) e instalación
│       └── ai/                   # Conector de IA: perfiles, claves, streaming, web_fetch
├── e2e/                          # Pruebas de extremo a extremo (WebdriverIO + tauri-driver)
├── scripts/                      # e2e.sh, build-apt-repo.sh, latest-json.mjs…
├── docs/                         # ARCHITECTURE.md, FORMAT.md, RELEASING.md
└── website/                      # Este sitio (VitePress)
```

`App.svelte` solo compone: crea el motor, la sesión de la hoja (`SheetSession`), las instantáneas de
recuperación y los flujos de archivo (`FileActions`), y decide qué vista se muestra. La lógica vive en
`sheet/` y `app/`, y la interfaz en `components/`.

## Cómo se ejecuta una celda

Cada línea no vacía de una celda de cálculo es una instrucción. El intérprete (`src/lib/engine`) decide qué hacer con ella:

| Línea | Qué hace |
| --- | --- |
| `a = 3` | Define variable (`nerdamer.setVar`) |
| `f(x) = x^2 + 1` | Define función (`nerdamer.setFunction`) |
| `plot(...)` | Expande las expresiones con Nerdamer y pide el muestreo a Rust |
| `nintegrate(...)` | Expande el integrando y pide la integral a Rust |
| `# texto` | Comentario, se ignora |
| otra cosa | `nerdamer(expr)`: se muestra en LaTeX (+ decimal opcional) |

Las celdas se ejecutan en orden y **comparten estado**. «Ejecutar todo» reinicia el estado de Nerdamer antes de empezar. Nerdamer guarda su estado en variables globales del módulo, así que hay **un solo motor por contexto de JavaScript**.

La unidad imaginaria se aplica con `nerdamer.classes.instance.Parser.setImaginary`; no se importa `nerdamer/parser` porque sería otra instancia.

## Contrato frontend ↔ Rust

Las expresiones que llegan a Rust son la salida de `nerdamer(...).toString()`, ya expandida (sin funciones de usuario). El evaluador acepta números, variables, `+ - * / ^`, menos unario, paréntesis, las constantes `pi` y `e` y un conjunto de funciones (ver [funciones](/referencia/funciones#graficos-e-integracion-numerica)). Las variables extra llegan en el mapa `vars`.

```ts
sample_function(args: {
  expr: string; var: string; xMin: number; xMax: number; samples: number;
  vars: Record<string, number>;
}): { xs: number[]; ys: (number | null)[] }   // null = indefinido/no finito → corta la línea

integrate_numeric(args: {
  expr: string; var: string; a: Bound; b: Bound; vars: Record<string, number>;
}): { value: number; errorEstimate: number }
// Bound = number | "inf" | "-inf"   (JSON no tiene Infinity)

sample_surface(args: {
  expr: string; xVar: string; yVar: string; xMin: number; xMax: number;
  yMin: number; yMax: number; nx: number; ny: number; vars: Record<string, number>;
}): { xs: number[]; ys: number[]; zs: (number | null)[] }   // malla nx × ny; null = agujero

read_sheet(args: { path: string }): string
write_sheet(args: { path: string; contents: string; compress?: boolean }): void
write_binary(body: Uint8Array, header "x-path": encodeURIComponent(path)): void  // PNG; crea carpetas
export_pdf(args: { path: string; background?: string }): { direct: boolean }
```

Además hay comandos de memoria (`get_memory_config`, `set_memory_config`, `get_memory_usage`, `restart_app`), de configuración (`get_app_config`, `set_app_config`), del asistente (`ai_*`) y de actualizaciones (`update_channel`, `update_check`, `update_install`).

Los comandos devuelven `Result<_, String>` y el mensaje se muestra en la celda. Los diálogos de abrir y guardar vienen de `@tauri-apps/plugin-dialog`, desde el frontend. Los tipos compartidos están en `src/lib/types.ts` y los wrappers en `src/lib/api.ts`.

## Gráficos

`plot.rs` muestrea la función en `samples` puntos equiespaciados y luego **refina** donde la curva se dobla o se rompe (hasta 40 pasadas de subdivisión), de modo que las discontinuidades se detectan y las líneas se cortan donde la función no existe. El frontend dibuja con un `canvas` (`ui/plotRender.ts`); el mismo renderer produce los PNG de exportación.

Al hacer zoom o mover, el componente `Plot.svelte` vuelve a pedir el muestreo a Rust para el nuevo rango.

Los gráficos 3D (`plot3d`) usan `sample_surface`: una malla fija de 80 × 80 por superficie calculada en Rust. El componente `Plot3D.svelte` dibuja con three.js, que se carga con `import()` dinámico (`ui/plot3dScene.ts`) para no engordar el bundle inicial. Los cálculos puros (malla, recorte de picos por percentiles, ticks y degradado) están en `ui/plot3d.ts` y tienen tests propios.

## Integración numérica

`integrate.rs` usa cuadratura adaptativa Gauss–Kronrod G7-K15 (subdivisión guiada por el error) con hasta 2000 subdivisiones y tolerancias absoluta de $10^{-12}$ y relativa de $10^{-10}$. Los intervalos infinitos se transforman a $[0, 1)$ o $(-1, 1)$.

## Exportación

- **Markdown**: celdas de texto tal cual; celdas de cálculo como bloque <code>```nerdamer</code> seguido de los resultados en `$$...$$`. Los gráficos se escriben como PNG en `<nombre>_archivos/grafico-N.png`.
- **PDF**: estilos `@media print` más la clase `printing` en `<html>`; los canvas se reemplazan por `<img>` de alta resolución. Linux imprime directo con WebKitGTK; el resto abre el diálogo del sistema.
- **Importar Markdown**: el inverso.

## Límite de memoria

Campo `memoryLimitMb` de la configuración de la aplicación (`<app_config_dir>/config.json`, no de la hoja; ver `config.rs`). Ausente significa «nunca configurado» y rige 1024 MB; `null`, sin límite. La lógica está en `src-tauri/src/memory.rs`:

- `memory::startup()` corre antes de Tauri. Si el límite configurado difiere del marcador `JAIDEN_MEM_SCOPE` con el que se lanzó el proceso, hace `exec` de `systemd-run --user --scope …` con `MemoryHigh` al 90 % y `MemoryMax` al límite. Hay una guarda anti-bucle (`JAIDEN_MEM_HOPS`). La decisión es una función pura (`memory::decide`), cubierta por tests.
- Si falta `systemd-run`, la aplicación arranca normal e informa el motivo.
- Un hilo emite el evento `memory-usage` cada 2 s; el frontend avisa al 85 %.

## Actualizaciones

`updates.rs` decide quién actualiza según cómo se instaló Jaiden, para no chocar con el gestor de paquetes. El tipo de paquete lo graba el empaquetador de Tauri en el binario (`bundle_type()`).

| Instalación | Canal | Qué hace la app |
| --- | --- | --- |
| AppImage | `updater` | Descarga, verifica la firma e instala |
| `.deb` con `/etc/apt/sources.list.d/jaiden.list` (o `.sources`) | `apt` | Solo avisa; se actualiza con apt |
| `.deb` o `.rpm` sueltos, Arch, `.tar.gz`, compilado | `manual` | Solo avisa, con enlace a la descarga |

La comprobación lee `latest.json` de la última release de GitHub con el plugin updater; `update_install` solo instala en el canal `updater`, y esa decisión la toma Rust, no el webview. El AppImage se firma con minisign y la app exige que la firma corresponda a la versión anunciada. `JAIDEN_DISABLE_UPDATES=1` desactiva todo. Cómo se publica una versión está en [`docs/RELEASING.md`](https://github.com/beresiartejuan/jaiden/blob/main/docs/RELEASING.md).

## Pruebas e integración continua

- `checks.yml` (reutilizable, lo usan `ci.yml` en cada push y PR, y `release.yml` antes de empaquetar): `pnpm check`, `pnpm test` y `pnpm build`; `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings` y `cargo test`.
- `e2e.yml`: pruebas de extremo a extremo con el binario real, bajo Xvfb. Hoy no bloquean la release. Ver [Contribuir](/desarrollo/contribuir#pruebas-de-extremo-a-extremo-e2e).
- `docs-check.yml`: compila esta web en ramas distintas de `main` y en PR; `pages.yml` la despliega y arma el repositorio APT.
- `release.yml`: con un tag `v*`, compila los paquetes, publica la release y actualiza APT y `latest.json`.

## Decisiones de diseño

- **Sin lenguaje propio.** Las celdas son Nerdamer más tres atajos: menos que aprender y nada que mantener en un parser.
- **Rust solo para lo numérico.** Nerdamer es suficiente para el álgebra; el muestreo y la integración son costosos y se benefician de Rust.
- **Hojas sin resultados.** Guardar solo el código mantiene los archivos pequeños, legibles y sin diferencias espurias en Git.
