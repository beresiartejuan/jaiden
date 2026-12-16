# Descargar

Esta página explica cómo instalar Jaiden en Linux y cómo se actualiza cada tipo de instalación. Los paquetes están en [Releases](https://github.com/beresiartejuan/jaiden/releases/latest), para x86_64 y ARM64 (aarch64). También puedes elegir el paquete con los botones de la [portada](/#descargar).

Los paquetes se compilan sobre Ubuntu 22.04 y requieren glibc 2.35 o superior, algo que cumple cualquier distribución de 2022 en adelante.

| Si usas… | Instala con… | Se actualiza con… |
| --- | --- | --- |
| Debian, Ubuntu, Mint, Pop!_OS | [Repositorio APT](#instalar-con-apt-debian-ubuntu) (recomendado) | `sudo apt upgrade` |
| Debian, Ubuntu y derivadas, sin repositorio | [Archivo `.deb`](#deb-suelto) | Tú, descargando el nuevo `.deb` |
| Cualquier distribución | [AppImage](#appimage) | La propia app |
| Fedora, openSUSE | [`.rpm`](#fedora-y-opensuse) | Tú, descargando el nuevo `.rpm` |
| Arch Linux | [`PKGBUILD`](#arch-linux) | Tú, repitiendo `makepkg` |

En los comandos de abajo, `*` representa la versión y debes ejecutarlos en la carpeta donde descargaste el archivo. Para ARM64 cambia `amd64` por `arm64` y `x86_64` por `aarch64`.

## Instalar con apt (Debian/Ubuntu)

Añades el repositorio una vez y las versiones nuevas llegan con el resto del sistema. Sirve para amd64 y arm64; apt elige el paquete que corresponde.

1. Ejecuta estos comandos:

   ```bash
   sudo install -d -m 0755 /etc/apt/keyrings
   curl -fsSL https://beresiartejuan.github.io/jaiden/apt/jaiden.gpg | sudo tee /etc/apt/keyrings/jaiden.gpg >/dev/null
   echo "deb [arch=amd64,arm64 signed-by=/etc/apt/keyrings/jaiden.gpg] https://beresiartejuan.github.io/jaiden/apt stable main" | sudo tee /etc/apt/sources.list.d/jaiden.list
   sudo apt update && sudo apt install jaiden
   ```

   Las líneas, en orden: crean la carpeta de claves de apt, descargan la clave pública con la que se firma el repositorio, añaden el repositorio (esa clave solo vale para él) e instalan Jaiden. Si no tienes `curl`, instálalo antes con `sudo apt install curl`.

2. Abre Jaiden desde el menú de aplicaciones o con `jaiden` en una terminal. Debe aparecer la pantalla de inicio o, la primera vez, la hoja de bienvenida.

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

### Problemas con apt

**`apt upgrade` falla justo después de una versión nueva.** Si apt dice que no pudo descargar algo y sugiere `--fix-missing`, espera unos minutos y repite `sudo apt update && sudo apt upgrade`. Las páginas del repositorio se guardan en una caché durante unos 10 minutos tras publicarlo, y mientras tanto apt puede ver una lista de paquetes a medio actualizar. Se arregla solo.

**«N: Omitiendo el uso del fichero configurado `main/binary-i386/Packages` … no admite la arquitectura `i386`».** Es solo una nota y no afecta a nada: tu sistema tiene i386 como arquitectura extra (multiarch) y el repositorio solo publica amd64 y arm64. Para quitarla, edita `/etc/apt/sources.list.d/jaiden.list` y asegúrate de que la línea lleve `arch=amd64,arm64` (o solo la tuya):

```text
deb [arch=amd64,arm64 signed-by=/etc/apt/keyrings/jaiden.gpg] https://beresiartejuan.github.io/jaiden/apt stable main
```

## `.deb` suelto {#deb-suelto}

Si prefieres no añadir el repositorio, descarga `Jaiden_<versión>_amd64.deb` (o `_arm64.deb`) y ejecuta:

```bash
sudo apt install ./Jaiden_*_amd64.deb
```

Así instalado, Jaiden no se actualiza solo: te avisa cuando hay una versión nueva y tú descargas el `.deb` nuevo. Si más adelante añades el repositorio, apt sigue desde ahí sin desinstalar nada: el paquete es el mismo, `jaiden`.

## Fedora y openSUSE

Descarga `Jaiden-<versión>-1.x86_64.rpm` (o `.aarch64.rpm`) e instálalo.

Fedora:

```bash
sudo dnf install ./Jaiden-*.x86_64.rpm
```

openSUSE:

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

Funciona en cualquier distribución y no instala nada en el sistema. Desde la 0.9.0 se actualiza desde la propia app.

```bash
chmod +x Jaiden_*_amd64.AppImage && ./Jaiden_*_amd64.AppImage
```

Guarda el archivo en una carpeta donde tu usuario pueda escribir: al actualizar, Jaiden reemplaza el AppImage.

## Verificar la descarga

Cada release incluye `SHA256SUMS-x86_64.txt` y `SHA256SUMS-aarch64.txt`. Con los archivos y la lista en la misma carpeta:

```bash
sha256sum --ignore-missing -c SHA256SUMS-x86_64.txt
```

## Actualizaciones

Jaiden busca una versión nueva al iniciar, como mucho una vez al día y sin interrumpirte, y cuando eliges **Más → Buscar actualizaciones**. Puedes desactivar la búsqueda al iniciar en **Ajustes → Actualizaciones**. Lo que hace al encontrar una versión depende de cómo lo instalaste, para no chocar con tu gestor de paquetes:

| Cómo lo instalaste | Quién lo actualiza | Qué verás |
|---|---|---|
| AppImage | Jaiden | «Actualizar» descarga la versión nueva, comprueba su firma y reemplaza el AppImage; luego «Reiniciar ahora» (antes te ofrece guardar la hoja). |
| `.deb` desde el repositorio APT | apt | Un aviso con el comando `sudo apt update && sudo apt upgrade` y un botón para copiarlo. Jaiden nunca instala nada por su cuenta. |
| `.deb` o `.rpm` sueltos, Arch, `.tar.gz`, compilado | Tú | Un aviso con enlaces a las novedades y a la descarga. Nunca pide contraseña. |

**Más → Acerca de Jaiden** muestra la versión y cómo está instalado. Para desactivar toda comprobación, lanza Jaiden con la variable de entorno `JAIDEN_DISABLE_UPDATES=1`.

Las actualizaciones del AppImage están firmadas: Jaiden solo instala un archivo firmado con la clave del proyecto y para la versión anunciada. El repositorio APT está firmado con su propia clave GPG. La comprobación consulta un archivo público de GitHub; qué datos salen del equipo se explica en [Privacidad](/privacidad).

## Compilar desde el código fuente

Si tu sistema no tiene paquete, o quieres modificar Jaiden, [compílalo desde el código fuente](/guia/instalacion).
