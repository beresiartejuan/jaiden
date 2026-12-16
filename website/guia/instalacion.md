# Compilar desde el código

Esta página explica cómo compilar Jaiden desde el código fuente. Si solo quieres usarlo en Linux, instala un paquete ya compilado desde [Descargar](/guia/descargar). Para compilar necesitas Node.js, pnpm, Rust y las dependencias de sistema que Tauri 2 pide para tu sistema operativo. Los paquetes publicados son solo para Linux; en macOS y Windows compilar es la única vía por ahora.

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
La función de [límite de memoria](/guia/ajustes#limite-de-memoria) es solo para Linux y requiere `systemd` con cgroup v2 y una sesión de usuario (`systemd-run --user`). No hace falta instalar nada extra en una distribución de escritorio actual.
:::

### macOS

Instala las herramientas de línea de comandos de Xcode:

```bash
xcode-select --install
```

Si solo vas a compilar para escritorio, con eso alcanza. Detalles en los [prerrequisitos de Tauri para macOS](https://v2.tauri.app/start/prerequisites/#macos).

### Windows

1. Instala las **Microsoft C++ Build Tools** (carga de trabajo «Desarrollo para el escritorio con C++»).
2. **WebView2**: viene incluido en Windows 10 (versión reciente) y Windows 11; si no lo tienes, instálalo desde Microsoft.
3. Instala Rust con `rustup` y asegúrate de usar el toolchain MSVC.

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

Compila en modo *release* y deja los paquetes de tu sistema en `src-tauri/target/release/bundle/`. El `--config` desactiva la firma de actualizaciones, que necesita la clave privada del proyecto: sin él, `pnpm tauri build` termina con «A public key has been found, but no private key». Un Jaiden compilado por ti avisa de las versiones nuevas, pero no se actualiza solo.

## Solo el frontend (sin Rust)

`pnpm dev` levanta solo la interfaz en el navegador. Sirve para tocar la UI, pero los comandos de Rust (gráficos, integración numérica, archivos) no están disponibles fuera de la aplicación de escritorio.

## Siguiente paso

Con la aplicación abierta, sigue los [primeros pasos](/guia/primeros-pasos). Si vas a modificar el código, lee [Contribuir](/desarrollo/contribuir).
