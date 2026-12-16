# Descargar

Esta página te lleva de la descarga a la primera ejecución. En Debian y Ubuntu lo más cómodo es [instalarlo con apt](#instalar-con-apt-debian-ubuntu). Jaiden publica paquetes para Linux en la sección [Releases](https://github.com/beresiartejuan/jaiden/releases/latest) del repositorio, para **x86_64** y **ARM64** (aarch64). También puedes elegir el paquete con los botones de la [portada](/#descargar).

::: warning Requisito
Los paquetes se compilan sobre Ubuntu 22.04, así que requieren **glibc ≥ 2.35**. Cualquier distribución de 2022 en adelante lo cumple.
:::

En los comandos, `*` representa la versión; ejecútalos en la carpeta donde descargaste el archivo. Para ARM64 cambia `amd64` por `arm64` y `x86_64` por `aarch64`.

## Instalar con apt (Debian/Ubuntu)

La forma recomendada en Debian, Ubuntu, Linux Mint, Pop!_OS y demás derivados: añades una vez el repositorio de Jaiden y las versiones nuevas llegan con el resto del sistema (`sudo apt upgrade`). Sirve para x86_64 (amd64) y ARM64 (arm64); apt elige el paquete solo.

```bash
sudo install -d -m 0755 /etc/apt/keyrings
curl -fsSL https://beresiartejuan.github.io/jaiden/apt/jaiden.gpg | sudo tee /etc/apt/keyrings/jaiden.gpg >/dev/null
echo "deb [signed-by=/etc/apt/keyrings/jaiden.gpg] https://beresiartejuan.github.io/jaiden/apt stable main" | sudo tee /etc/apt/sources.list.d/jaiden.list
sudo apt update && sudo apt install jaiden
```

Qué hace cada línea: crea la carpeta de claves de apt, descarga la clave pública con la que se firma el repositorio, añade el repositorio (solo se confía en esa clave para él) e instala Jaiden. Si no tienes `curl`, instálalo antes con `sudo apt install curl`.

Para actualizar, como cualquier otro paquete:

```bash
sudo apt update && sudo apt upgrade
```

Para desinstalar Jaiden y quitar el repositorio:

```bash
sudo apt remove jaiden
sudo rm /etc/apt/sources.list.d/jaiden.list /etc/apt/keyrings/jaiden.gpg
sudo apt update
```

Tus hojas no se borran: son archivos tuyos. La configuración queda en `~/.config/com.jaiden.app/` por si vuelves a instalarlo; bórrala a mano si no la quieres.

## Debian, Ubuntu y derivados: paquete suelto

Si prefieres no añadir el repositorio, descarga `Jaiden_<versión>_amd64.deb` (o `_arm64.deb`) y ejecuta:

```bash
sudo apt install ./Jaiden_*_amd64.deb
```

Así instalado, Jaiden no se actualiza solo: te avisa cuando hay una versión nueva y la descargas igual. Si más adelante añades el repositorio, apt toma el relevo sin desinstalar nada (el paquete es el mismo, `jaiden`).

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

## Actualizaciones

Jaiden busca una versión nueva al iniciar, como mucho una vez al día y sin interrumpirte (puedes desactivarlo en **Ajustes → Actualizaciones**), y también cuando eliges **Más → Buscar actualizaciones**. Lo que hace cuando la encuentra depende de cómo lo instalaste, para no pisarse nunca con tu gestor de paquetes:

| Cómo lo instalaste | Quién lo actualiza | Qué verás |
|---|---|---|
| AppImage | Jaiden | «Actualizar» descarga la versión nueva, comprueba su firma y reemplaza el AppImage; luego «Reiniciar ahora» (antes te ofrece guardar la hoja). |
| `.deb` desde el repositorio APT | apt | Un aviso con el comando `sudo apt update && sudo apt upgrade` y un botón para copiarlo. Jaiden nunca instala nada por su cuenta. |
| `.deb` o `.rpm` sueltos, Arch, compilado | Tú | Un aviso con enlaces a las novedades y a la descarga. Sin pedirte contraseña. |

En **Más → Acerca de Jaiden** ves la versión y cómo está instalado. Para desactivar toda comprobación (por ejemplo, en un equipo sin red o en un paquete de una distribución), lanza Jaiden con la variable de entorno `JAIDEN_DISABLE_UPDATES=1`.

Las actualizaciones del AppImage están firmadas: Jaiden solo instala un archivo firmado con la clave del proyecto y para la versión anunciada. El repositorio APT también está firmado, con su propia clave GPG.

## Compilar desde el código fuente

Si tu sistema no está cubierto, o quieres modificar Jaiden, mira cómo [compilarlo desde el código fuente](/guia/instalacion).
