<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="branding/jaiden-mark-dark.svg">
    <img src="branding/jaiden-mark-light.svg" alt="Logo de Jaiden: un cuervo con el ala morada" width="120">
  </picture>
</p>

<h1 align="center">Jaiden</h1>

<p align="center">Un cuaderno de matemáticas de escritorio, ligero y rápido: una especie de «Mathematica lite» construida sobre <a href="https://nerdamer.com">Nerdamer</a>.</p>

<p align="center">
  <a href="https://github.com/beresiartejuan/jaiden/releases/latest"><img src="https://img.shields.io/github/v/release/beresiartejuan/jaiden?label=release&color=7B3CC8" alt="Última release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/licencia-GPL--3.0--or--later-7B3CC8" alt="Licencia GPL-3.0-or-later"></a>
  <img src="https://img.shields.io/badge/plataformas-Linux%20%7C%20Windows-7B3CC8" alt="Plataformas: Linux y Windows">
  <a href="https://github.com/beresiartejuan/jaiden/releases"><img src="https://img.shields.io/github/downloads/beresiartejuan/jaiden/total?color=7B3CC8" alt="Descargas"></a>
  [![CI](https://github.com/beresiartejuan/jaiden/actions/workflows/ci.yml/badge.svg)](https://github.com/beresiartejuan/jaiden/actions/workflows/ci.yml)
</p>

<p align="center">
  <img src="docs/assets/hoja-grafico.png" alt="Una hoja de Jaiden con una celda de gráfico en tema oscuro" width="800">
</p>

> **English:** Jaiden is a lightweight desktop math notebook (Tauri 2 + Svelte 5 + Rust, symbolic engine: Nerdamer) with exact LaTeX results, 2D/3D plots, numeric integration and an optional AI assistant. A Windows 10/11 installer (x64) and Linux packages (.deb, .rpm, AppImage, Arch) on the [releases page](https://github.com/beresiartejuan/jaiden/releases/latest). The UI and docs are in Spanish. GPL-3.0-or-later.

**Documentación:** <https://beresiartejuan.github.io/jaiden/> · [Primeros pasos](https://beresiartejuan.github.io/jaiden/guia/primeros-pasos) · [Novedades](https://beresiartejuan.github.io/jaiden/novedades) · [Registro de cambios](CHANGELOG.md)

## Características

- **Cálculo simbólico** con Nerdamer 2.1: derivadas, integrales, límites, sumatorias, ecuaciones, matrices y más, con resultados exactos en LaTeX y aproximación decimal.
- **Celdas de cálculo y de texto** (Markdown con LaTeX), con estado compartido y autocompletado. Una celda de cálculo puede **aislarse** para correr en un contexto en blanco.
- **Gráficos 2D y 3D** (`plot`, `plot3d`) muestreados en Rust: zoom, desplazamiento, superficies que se giran y exportación a PNG.
- **Integración numérica** (`nintegrate`) en Rust, con límites infinitos y estimación del error.
- **Asistente de IA** lateral, con tu propio servicio (OpenAI, Anthropic, Ollama…): lee la hoja y, con **permisos** que tú decides, inserta, edita y ejecuta celdas.
- **Pantalla de inicio** con hojas recientes, fijadas y grupos.
- **Hojas `.jaiden`**: archivos JSON simples y legibles; autoguardado, recuperación y deshacer/rehacer.
- **Exportar a Markdown** (con los gráficos como PNG) y **a PDF** (claro u oscuro); importar Markdown.
- **Chuleta de funciones** con ejemplos, tema claro/oscuro y unidad imaginaria configurable.
- **Límite de memoria** de la aplicación (Linux con cgroups de systemd; Windows con un objeto de trabajo). <!-- WINDOWS-PENDIENTE: asume límite implementado en Windows; si se oculta, volver a «(Linux, cgroups de systemd)». -->

## Descargar

**Windows 10 y 11 (64 bits):** descarga `Jaiden_<versión>_x64-setup.exe` de la [última release](https://github.com/beresiartejuan/jaiden/releases/latest) y ejecútalo. Se instala para tu usuario, sin permisos de administrador, y se actualiza desde la propia app. El instalador no tiene firma de código, así que Windows puede mostrar «Windows protegió tu PC»: pulsa **Más información → Ejecutar de todas formas**. Para comprobar la descarga, en PowerShell: `Get-FileHash .\Jaiden_*_x64-setup.exe -Algorithm SHA256` y compara con `SHA256SUMS-windows-x86_64.txt` de la release. Más detalles en la [guía de descarga](https://beresiartejuan.github.io/jaiden/guia/descargar#windows).

**Linux.** En Debian, Ubuntu y derivadas, lo más cómodo es el repositorio APT de Jaiden (x86_64 y arm64); las versiones nuevas llegan con `sudo apt upgrade`:

```bash
sudo install -d -m 0755 /etc/apt/keyrings
curl -fsSL https://beresiartejuan.github.io/jaiden/apt/jaiden.gpg | sudo tee /etc/apt/keyrings/jaiden.gpg >/dev/null
echo "deb [arch=amd64,arm64 signed-by=/etc/apt/keyrings/jaiden.gpg] https://beresiartejuan.github.io/jaiden/apt stable main" | sudo tee /etc/apt/sources.list.d/jaiden.list
sudo apt update && sudo apt install jaiden
```

Si no, descarga el paquete de tu distribución desde la [última release](https://github.com/beresiartejuan/jaiden/releases/latest) (Linux, x86_64 y aarch64):

| Formato | Distribuciones | Archivo |
|---|---|---|
| `.deb` | Debian, Ubuntu, Linux Mint y derivadas | `Jaiden_<versión>_amd64.deb` |
| `.rpm` | Fedora, openSUSE, RHEL y derivadas | `Jaiden-<versión>-1.x86_64.rpm` |
| AppImage | Cualquiera (portable, sin instalación) | `Jaiden_<versión>_amd64.AppImage` |
| `.tar.gz` + `PKGBUILD` | Arch Linux y derivadas (`makepkg`) | `Jaiden_<versión>_x86_64.tar.gz` y `PKGBUILD-x86_64` |

En Debian/Ubuntu, sin el repositorio:

```bash
sudo apt install ./Jaiden_*_amd64.deb
```

En Fedora:

```bash
sudo dnf install ./Jaiden-*.x86_64.rpm
```

En openSUSE:

```bash
sudo zypper install ./Jaiden-*.x86_64.rpm
```

En Arch Linux (el paquete se llama `jaiden-bin`; descarga `Jaiden_<versión>_x86_64.tar.gz` y `PKGBUILD-x86_64` en la misma carpeta):

```bash
mv PKGBUILD-x86_64 PKGBUILD
makepkg -si
```

AppImage (no requiere instalación; en distribuciones sin FUSE 2 usa `--appimage-extract-and-run`):

```bash
chmod +x Jaiden_*_amd64.AppImage
./Jaiden_*_amd64.AppImage
```

Para comprobar la integridad de los archivos de Linux, usa el `SHA256SUMS-<arquitectura>.txt` de la misma release: `sha256sum -c SHA256SUMS-x86_64.txt`.

En las versiones `aarch64` (ARM de 64 bits) los nombres de archivo cambian a la arquitectura correspondiente.

**Actualizaciones.** Jaiden avisa cuando hay una versión nueva (al iniciar, como mucho una vez al día; se desactiva en Ajustes). El AppImage y el instalador de Windows se actualizan desde la propia app (descarga firmada y verificada); con el repositorio APT se actualiza con `sudo apt update && sudo apt upgrade`; con los demás paquetes, la app solo avisa. Detalles en [Descargar → Actualizaciones](https://beresiartejuan.github.io/jaiden/guia/descargar#actualizaciones).

## Compilar desde el código

Requisitos: Node.js 24, [pnpm](https://pnpm.io), [Rust](https://www.rust-lang.org/tools/install) y las [dependencias de sistema de Tauri 2](https://v2.tauri.app/start/prerequisites/). En Windows: Rust con el toolchain MSVC, Visual Studio Build Tools con la carga «Desarrollo para el escritorio con C++» y WebView2 (viene con Windows 11 y las versiones recientes de 10). En Debian/Ubuntu:

```bash
sudo apt install pkg-config build-essential libwebkit2gtk-4.1-dev \
  libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev
```

```bash
pnpm install
pnpm tauri dev      # modo desarrollo
pnpm tauri build --config '{"bundle":{"createUpdaterArtifacts":false}}'   # genera los paquetes
```

Sin ese `--config`, `pnpm tauri build` firma el AppImage para el updater y pide la clave privada del proyecto (`TAURI_SIGNING_PRIVATE_KEY`); ver [docs/RELEASING.md](docs/RELEASING.md). En Windows, las comillas de ese JSON se interpretan distinto según el terminal: guárdalo en un archivo (`sin-updater.json`) y usa `pnpm tauri build --bundles nsis --config sin-updater.json`.

Otros scripts: `pnpm test` (Vitest), `pnpm check` (svelte-check) y, en `src-tauri/`, `cargo test` y `cargo clippy`. Más detalle en [Compilar desde el código](https://beresiartejuan.github.io/jaiden/guia/instalacion) y en [Contribuir](https://beresiartejuan.github.io/jaiden/desarrollo/contribuir).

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
.github/         Workflows, plantillas de issues y de pull requests
```

## Hoja de ruta

Camino hacia la 1.0 (consulta los [hitos](https://github.com/beresiartejuan/jaiden/milestones)):

- **0.9 (beta):** integración continua, pruebas de extremo a extremo y repositorio APT.
- **0.10:** primera versión para Windows 10 y 11, con actualizaciones automáticas.
- **1.0:** macOS y estabilización.

## Contribuir

Las contribuciones son bienvenidas: lee [CONTRIBUTING.md](CONTRIBUTING.md) y el [Código de conducta](CODE_OF_CONDUCT.md). Para dudas de uso, mira [SUPPORT.md](SUPPORT.md); para vulnerabilidades, [SECURITY.md](SECURITY.md).

## Licencia

Jaiden es software libre distribuido bajo la [GNU General Public License v3.0 o posterior](LICENSE) (GPL-3.0-or-later).
