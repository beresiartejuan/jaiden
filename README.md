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

## Descargas / Instalación

Los paquetes para Linux se publican en la [última release](https://github.com/beresiartejuan/jaiden/releases/latest) (x86_64 y aarch64):

| Formato | Distribuciones | Archivo |
|---|---|---|
| `.deb` | Debian, Ubuntu, Linux Mint y derivadas | `Jaiden_<versión>_amd64.deb` |
| `.rpm` | Fedora, openSUSE, RHEL y derivadas | `Jaiden-<versión>-1.x86_64.rpm` |
| AppImage | Cualquiera (portable, sin instalación) | `Jaiden_<versión>_amd64.AppImage` |
| `.tar.gz` + `PKGBUILD` | Arch Linux y derivadas (`makepkg`) | `Jaiden_<versión>_x86_64.tar.gz` y `PKGBUILD-x86_64` |

En Debian/Ubuntu:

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

Para comprobar la integridad de los archivos descargados, usa el `SHA256SUMS-<arquitectura>.txt` de la misma release: `sha256sum -c SHA256SUMS-x86_64.txt`.

En las versiones `aarch64` (ARM de 64 bits) los nombres de archivo cambian a la arquitectura correspondiente.

## Compilar desde el código

Requisitos: Node.js 24, [pnpm](https://pnpm.io), [Rust](https://www.rust-lang.org/tools/install) y las [dependencias de sistema de Tauri 2](https://v2.tauri.app/start/prerequisites/). En Debian/Ubuntu:

```bash
sudo apt install pkg-config build-essential libwebkit2gtk-4.1-dev \
  libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev
```

```bash
pnpm install
pnpm tauri dev      # modo desarrollo
pnpm tauri build    # genera los paquetes (por defecto, todos los formatos configurados)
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

Jaiden es software libre distribuido bajo la [GNU General Public License v3.0 o posterior](LICENSE) (GPL-3.0-or-later).
