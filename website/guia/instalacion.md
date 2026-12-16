# Compilar desde el código

Esta página explica cómo compilar Jaiden desde el código fuente. Si solo quieres usarlo en Linux o Windows, instala un paquete ya compilado desde [Descargar](/guia/descargar). Para compilar necesitas Node.js, pnpm, Rust y las dependencias de sistema que Tauri 2 pide para tu sistema operativo. Los paquetes publicados son para Linux y Windows; en macOS compilar es la única vía por ahora.

## Requisitos generales

| Herramienta | Versión | Notas |
| --- | --- | --- |
| [Node.js](https://nodejs.org) | 24 | El proyecto se desarrolla con Node 24. |
| [pnpm](https://pnpm.io/installation) | reciente | Gestor de paquetes del frontend. |
| [Rust](https://www.rust-lang.org/tools/install) | estable | Se instala con `rustup`. |

Además, Tauri necesita librerías del sistema. Según tu sistema operativo:

### Linux

Estos son los paquetes para Debian y Ubuntu:

```bash
sudo apt update
sudo apt install pkg-config build-essential libwebkit2gtk-4.1-dev \
  libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev
```

Para otras distribuciones (Fedora, Arch, openSUSE…) consulta la [lista de prerrequisitos de Tauri 2](https://v2.tauri.app/start/prerequisites/#linux).

::: info Sobre el límite de memoria
En Linux, el [límite de memoria](/guia/ajustes#limite-de-memoria) requiere `systemd` con cgroup v2 y una sesión de usuario (`systemd-run --user`). No hace falta instalar nada extra en una distribución de escritorio actual. <!-- WINDOWS-PENDIENTE: la frase asume que en Windows el límite se implementa aparte (Job Objects), sin requisitos extra. -->
:::

### macOS

Instala las herramientas de línea de comandos de Xcode:

```bash
xcode-select --install
```

Si solo vas a compilar para escritorio, con eso alcanza. Detalles en los [prerrequisitos de Tauri para macOS](https://v2.tauri.app/start/prerequisites/#macos).

### Windows

Necesitas Windows 10 u 11 de 64 bits y, en una terminal normal (sin administrador), estas herramientas:

1. **Visual Studio Build Tools** con la carga de trabajo «Desarrollo para el escritorio con C++» (incluye el compilador MSVC y el SDK de Windows).
2. **WebView2**: viene incluido en Windows 11 y en las versiones recientes de Windows 10; si no lo tienes, instálalo desde Microsoft.
3. **Rust** con `rustup`, usando el toolchain MSVC (`stable-x86_64-pc-windows-msvc`, el predeterminado en Windows).
4. **Node.js 24** y **pnpm**, como en las demás plataformas.

Más información en los [prerrequisitos de Tauri para Windows](https://v2.tauri.app/start/prerequisites/#windows).

## Compilar y ejecutar

Clona el repositorio e instala las dependencias del frontend:

```bash
git clone https://github.com/beresiartejuan/jaiden.git
cd jaiden
pnpm install
```

### Modo desarrollo

```bash
pnpm tauri dev
```

Abre la aplicación con recarga en caliente del frontend. La primera vez tarda más porque compila las dependencias de Rust.

### Generar el instalador

```bash
pnpm tauri build --config '{"bundle":{"createUpdaterArtifacts":false}}'
```

En Windows, las comillas de ese JSON se interpretan distinto según el terminal. Guarda `{"bundle":{"createUpdaterArtifacts":false}}` en un archivo, por ejemplo `sin-updater.json`, y pásalo por su ruta. `--bundles nsis` genera solo el instalador:

```powershell
pnpm tauri build --bundles nsis --config sin-updater.json
```

Compila en modo *release* y deja los paquetes de tu sistema en `src-tauri/target/release/bundle/` (en Windows, el instalador queda en `bundle\nsis\`). El `--config` desactiva la firma de actualizaciones, que necesita la clave privada del proyecto: sin él, `pnpm tauri build` termina con «A public key has been found, but no private key». Un Jaiden compilado por ti avisa de las versiones nuevas, pero no se actualiza solo.

## Solo el frontend (sin Rust)

`pnpm dev` levanta solo la interfaz en el navegador. Sirve para tocar la UI, pero los comandos de Rust (gráficos, integración numérica, archivos) no están disponibles fuera de la aplicación de escritorio.

## Siguiente paso

Con la aplicación abierta, sigue los [primeros pasos](/guia/primeros-pasos). Si vas a modificar el código, lee [Contribuir](/desarrollo/contribuir).
