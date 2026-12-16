# Contribuir

Cómo preparar el entorno, qué comandos usar, cómo probar un cambio y dónde está cada parte del código. El resumen de la política de contribuciones está en [`CONTRIBUTING.md`](https://github.com/beresiartejuan/jaiden/blob/main/CONTRIBUTING.md).

## Preparar el entorno

Instala lo que pide [compilar desde el código](/guia/instalacion) (Node 24, pnpm, Rust y las dependencias de Tauri) y luego:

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
| `pnpm tauri build --config '{"bundle":{"createUpdaterArtifacts":false}}'` | Compila los paquetes sin firmar el AppImage para el updater. Sin el `--config`, el build falla porque la firma necesita la clave privada del proyecto (ver `docs/RELEASING.md`) |
| `pnpm dev` | Solo el frontend en el navegador (sin comandos de Rust) |
| `pnpm build` | Comprueba tipos (`tsc`) y compila el frontend con Vite |
| `pnpm test` | Tests del frontend con Vitest |
| `pnpm check` | `svelte-check` sobre todo el proyecto |
| `pnpm e2e` | Pruebas de extremo a extremo con la app real (solo Linux; ver más abajo) |

Para el backend, dentro de `src-tauri/`:

```bash
cargo test                                # tests unitarios (evaluador, muestreo, integración, memoria, PDF…)
cargo clippy --all-targets -- -D warnings # lints: cualquier aviso falla
cargo fmt                                 # formato (rustfmt por defecto, sin configuración propia)
```

### Tests

- **Frontend** (`pnpm test`, Vitest): cada test vive junto a su módulo (`*.test.ts`). El motor se
  puede usar en el mismo hilo (`src/lib/engine/local.ts`), sin Worker, y el asistente tiene un host en
  memoria (`src/lib/ai/testHost.ts`). Los ejemplos de la chuleta (`cheatsheet.ts`) y de la hoja de
  bienvenida (`sheet/welcome.ts`) se ejecutan de verdad en sus tests: deben seguir siendo válidos en
  Nerdamer.
- **Rust** (`cargo test`): los tests están en el mismo archivo que el código que prueban.
- **Benchmarks** (ignorados por defecto, en `plot.rs` y `surface.rs`):
  `cargo test --release bench_ -- --ignored --nocapture`.
- **Caracterización bit a bit**: `characterisation_exact_samples` (`plot.rs`),
  `characterisation_exact_surface` (`surface.rs`) y `characterisation_exact_bits` (`integrate.rs`)
  comparan el resultado con valores esperados, bit a bit (`f64::to_bits` o un hash de esos bits). Si
  uno falla, el resultado numérico ha cambiado: en una refactorización es un error.
- **De extremo a extremo** (`pnpm e2e`, solo Linux): ver la sección siguiente.

### Pruebas de extremo a extremo (E2E)

Manejan el **binario real** de Jaiden (no el frontend en un navegador) con
[WebdriverIO](https://webdriver.io), a través de
[tauri-driver](https://v2.tauri.app/develop/tests/webdriver/) y `WebKitWebDriver`. Viven en `e2e/`,
un paquete aparte con su propio `package.json` y lockfile, para no tocar las dependencias de la app.

Requisitos (una sola vez):

```bash
cargo install tauri-driver --locked
sudo apt install webkit2gtk-driver   # WebKitWebDriver (Debian/Ubuntu)
sudo apt install xvfb                # solo si no hay pantalla (CI, SSH)
```

Ejecutarlas:

```bash
pnpm e2e                                     # compila (debug, sin empaquetar) y ejecuta todo
pnpm e2e --no-build                          # reutiliza el binario ya compilado
pnpm e2e --release                           # prueba el perfil release
pnpm e2e -- --spec specs/calculo.e2e.js      # un solo archivo de pruebas
```

`pnpm e2e` ejecuta `scripts/e2e.sh`, que comprueba los requisitos, compila con `pnpm tauri build --debug --no-bundle`, crea
una carpeta temporal y ejecuta la suite; si no hay `DISPLAY` usa `xvfb-run`. Si `WebKitWebDriver`
no está en el `PATH`, indica su ruta con `WEBKIT_WEBDRIVER=/ruta/WebKitWebDriver`.
`JAIDEN_E2E_KEEP=1` conserva la carpeta temporal para revisarla.

**Aislamiento.** Cada archivo de pruebas arranca la app con su propio `tauri-driver` y su propia
carpeta (`XDG_CONFIG_HOME`, `XDG_DATA_HOME`, `XDG_CACHE_HOME`, `XDG_STATE_HOME` y `HOME`), con un
`config.json` sembrado (`e2e/scenarios.js`): nunca se tocan tu configuración, tus hojas recientes
ni tus instantáneas de recuperación. Sin bus de sesión D-Bus no se accede al llavero del sistema, y
ninguna prueba usa el asistente ni la red, y `JAIDEN_DISABLE_UPDATES=1` evita la comprobación de actualizaciones. El `config.json` sembrado pone `memoryLimitMb: null`
para que la app no se relance bajo `systemd-run`.

**Qué cubren:** arranque en Inicio y primer arranque con la hoja de bienvenida (y `welcomeShown`);
título de la ventana; celdas de cálculo con Ctrl+Enter (derivada, decimal aproximado, error en
español, celda aislada); `plot(...)` y una celda «Gráfico» (se leen los píxeles del canvas);
eliminar una celda desde su menú ⋯ y deshacer con Ctrl+Z; abrir una hoja pasada como argumento
(como la asociación de archivos), guardarla con Ctrl+S y leer el archivo desde la prueba; Ajustes
y el cambio de tema.

**Qué no cubren:** los diálogos nativos (Abrir…, Guardar como…, Exportar PDF/Markdown) no se pueden
manejar con WebDriver, así que no se prueban; tampoco el asistente de IA (necesitaría un proveedor).

### Integración continua

- `ci.yml` corre en cada push y PR (menos los que solo tocan `website/`, `branding/` o archivos `.md`) y llama a `checks.yml`: `pnpm check`, `pnpm test`, `pnpm build`, `cargo fmt --check`, `cargo clippy` y `cargo test`. `release.yml` repite esas comprobaciones antes de empaquetar.
- `e2e.yml` corre las E2E en push a `main` y en PR que toquen `src/`, `src-tauri/` o `e2e/`, o a mano, bajo Xvfb. Por ahora no bloquean la release.
- `docs-check.yml` compila esta web en PR y en ramas distintas de `main`.

Cómo se publica una versión (tag, claves, APT, `latest.json`) está en [`docs/RELEASING.md`](https://github.com/beresiartejuan/jaiden/blob/main/docs/RELEASING.md).

Para escribir pruebas nuevas: los selectores usan roles, `aria-label` y textos de la interfaz (no
hay `data-testid`); los ayudantes están en `e2e/helpers.js`. Escribe en los editores tecla a tecla
(`typeMath`): enviado de golpe, WebKitWebDriver pierde letras repetidas.

### Convenciones

- Un refactor que no cambia el comportamiento deja los tests en verde sin tocar sus expectativas.
- La interfaz y los mensajes de error están en español, tuteando al usuario («tú»); la documentación
  también. Los comentarios de código mezclan español e inglés: sigue el estilo del archivo que editas.

## Antes de abrir un pull request

1. `pnpm check` y `pnpm test` sin errores; si tocaste la interfaz o los flujos de archivos, también `pnpm e2e` en Linux.
2. Si tocaste Rust: `cargo test`, `cargo clippy --all-targets -- -D warnings` y `cargo fmt` sin errores ni avisos nuevos.
3. Prueba el cambio en la aplicación (`pnpm tauri dev`), no solo con los tests.
4. Si cambias el contrato entre frontend y Rust, actualiza `src/lib/types.ts`, `src/lib/api.ts`, la
   sección de contrato de `docs/ARCHITECTURE.md` y la de [arquitectura](/desarrollo/arquitectura).

## Dónde está cada cosa

| Quiero cambiar… | Mira en… |
| --- | --- |
| Cómo se interpreta una línea de una celda | `src/lib/engine/` (`runner.ts`, `parse.ts`) |
| El autocompletado | `src/lib/engine/completions.ts` |
| Editar, deshacer o ejecutar celdas | `src/lib/sheet/session.svelte.ts`, `runs.svelte.ts`, `editHistory.svelte.ts` |
| El formato `.jaiden` o el Markdown | `src/lib/sheet/model.ts`, `markdown.ts` |
| Guardar, abrir, cerrar o los avisos de cambios sin guardar | `src/lib/app/fileActions.svelte.ts` |
| Atajos de teclado | `src/lib/app/shortcuts.ts` (y `src/lib/ui/editor.ts` dentro de una celda) |
| La recuperación tras un cierre inesperado | `src/lib/app/recovery.ts`, `src-tauri/src/recovery.rs` |
| La pantalla de inicio | `src/lib/home/`, `src/lib/components/Home.svelte` |
| El asistente de IA | `src/lib/ai/` y `src-tauri/src/ai/` |
| La interfaz | `src/lib/components/` y `src/App.svelte` (composición y vistas) |
| Colores y temas | `src/styles.css` |
| El dibujado de gráficos | `src/lib/ui/plotRender.ts` y `components/Plot.svelte` |
| Funciones soportadas en gráficos e integrales | `src-tauri/src/expr/funcs.rs` |
| El muestreo o la integración | `src-tauri/src/plot.rs`, `surface.rs`, `integrate.rs` |
| El PDF o el límite de memoria | `src-tauri/src/pdf.rs`, `pdf_background.rs`, `memory.rs` |
| Las actualizaciones dentro de la app | `src-tauri/src/updates.rs`, `src/lib/app/updates.ts`, `updater.svelte.ts` |
| El repositorio APT y la publicación de versiones | `scripts/build-apt-repo.sh`, `.github/workflows/release.yml`, `pages.yml`, `docs/RELEASING.md` |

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

`pages.yml` lo publica en GitHub Pages con cada push a `main` que toque `website/`. Un push que sube la versión en `package.json` no se despliega hasta que exista su release: esa web la publica `release.yml`. Las páginas están en español y usan LaTeX con `$...$` y `$$...$$`.

## Licencia

Jaiden se distribuye bajo la licencia **GPL-3.0-or-later**. Al contribuir aceptas que tu aporte se publique bajo esa misma licencia. Si planeas contribuir de forma sustancial, conviene abrir un *issue* para conversarlo.
