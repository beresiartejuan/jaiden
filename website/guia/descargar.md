# Descargar

Esta página te lleva de la descarga a la primera ejecución. Jaiden publica paquetes para Linux en la sección [Releases](https://github.com/beresiartejuan/jaiden/releases/latest) del repositorio, para **x86_64** y **ARM64** (aarch64). También puedes elegir el paquete con los botones de la [portada](/#descargar).

::: warning Requisito
Los paquetes se compilan sobre Ubuntu 22.04, así que requieren **glibc ≥ 2.35**. Cualquier distribución de 2022 en adelante lo cumple.
:::

En los comandos, `*` representa la versión; ejecútalos en la carpeta donde descargaste el archivo. Para ARM64 cambia `amd64` por `arm64` y `x86_64` por `aarch64`.

## Debian, Ubuntu y derivados

Descarga `Jaiden_<versión>_amd64.deb` (o `_arm64.deb`) y ejecuta:

```bash
sudo apt install ./Jaiden_*_amd64.deb
```

## Fedora

Descarga `Jaiden-<versión>-1.x86_64.rpm` (o `.aarch64.rpm`):

```bash
sudo dnf install ./Jaiden-*.x86_64.rpm
```

## openSUSE

```bash
sudo zypper install ./Jaiden-*.x86_64.rpm
```

## Arch Linux

Descarga en una misma carpeta `Jaiden_<versión>_x86_64.tar.gz` y `PKGBUILD-x86_64` (o sus equivalentes `aarch64`). Luego:

```bash
mv PKGBUILD-x86_64 PKGBUILD && makepkg -si
```

Se instala como el paquete `jaiden-bin`.

## AppImage

Funciona en cualquier distribución, sin instalar nada:

```bash
chmod +x Jaiden_*_amd64.AppImage && ./Jaiden_*_amd64.AppImage
```

## Verificar la descarga

Cada release incluye `SHA256SUMS-x86_64.txt` y `SHA256SUMS-aarch64.txt`. Con los archivos y la lista en la misma carpeta:

```bash
sha256sum --ignore-missing -c SHA256SUMS-x86_64.txt
```

## Compilar desde el código fuente

Si tu sistema no está cubierto, o quieres modificar Jaiden, mira cómo [compilarlo desde el código fuente](/guia/instalacion).
