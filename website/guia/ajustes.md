# Ajustes

Esta página describe cada opción del diálogo de ajustes: **Más** (⋯ en la barra superior) → **Ajustes…**. Las opciones de Cálculo, Gráficos y Nombres protegidos son **de la hoja** y se guardan en el archivo `.jaiden`. Las de Aplicación, Actualizaciones y Asistente de IA valen para todo Jaiden y se guardan en la carpeta de configuración (`config.json`, `ai.json`).

**Restablecer**, en el pie del diálogo, devuelve los ajustes de la hoja a los valores de fábrica. No toca los de la aplicación ni el límite de memoria. **Listo** cierra el diálogo; los cambios se aplican al momento, salvo el límite de memoria, que pide reiniciar.

## Cálculo

| Ajuste | Por defecto | Descripción |
| --- | --- | --- |
| Mostrar aproximación decimal | Sí | Junto al resultado exacto se muestra su valor decimal (la píldora `≈ …`), cuando el resultado no tiene variables libres. |
| Precisión | 10 | Dígitos **significativos** de las aproximaciones decimales (de 1 a 50). |
| Unidad imaginaria | `i` | Símbolo para $\sqrt{-1}$. Ver más abajo. |
| Ejecución automática | No | Ejecuta la celda al salir de ella (pierde el foco) si cambió. |

### Unidad imaginaria {#unidad-imaginaria}

Por defecto $\sqrt{-1}$ se escribe `i`. Si trabajas en ingeniería eléctrica, donde `i` es la corriente, cambia a `j`: así `i` queda libre como variable. Hay un selector rápido `i` / `j` y un campo de texto para usar cualquier otro símbolo.

<SampleCell code="# con la unidad imaginaria j
solve(y^2 + 1, y)">

$$\operatorname{solve}\left(y^{2}+1,y\right) = \left\{j,-j\right\}$$

</SampleCell>

Reglas y límites:

- Debe empezar con una **letra** y contener solo letras, números o guion bajo (máximo 16 caracteres en el campo).
- No puede coincidir con un nombre reservado: `e`, `pi`, `inf`, `infinity`, `plot`, `plot3d`, `nintegrate`, ni con el de una función de Nerdamer, una función tuya o una función de la [referencia](/referencia/funciones). Si no es válido, se mantiene la unidad anterior y se avisa en la celda.
- Si ya tenías una variable con el nombre de la nueva unidad, **se elimina** (con un aviso), porque habría tapado a la unidad.
- Es un ajuste **de la hoja**: se guarda en el `.jaiden`.
- Las expresiones con valores complejos no se pueden [graficar](/guia/graficos) (ni en 2D ni en 3D) ni integrar con `nintegrate`.

### Predeterminados para hojas nuevas {#predeterminados}

El botón **Usar como predeterminado** (al final de la sección de cálculo) guarda los ajustes de cálculo y gráficos de arriba como punto de partida de **cada hoja nueva**. No cambia las hojas que ya existen. Se guarda en `config.json`, en el campo `sheetDefaults`, y no incluye el tema, que es de la aplicación.

**Restablecer** vuelve a los valores de fábrica, no a tus predeterminados.

## Nombres protegidos {#nombres-protegidos}

Algunos nombres no se pueden asignar, porque taparían una función o una constante que usas después. Estos ajustes controlan cuáles:

| Ajuste | Por defecto | Descripción |
| --- | --- | --- |
| Proteger funciones de Nerdamer | Sí | Bloquea los nombres de las funciones de Nerdamer (`sin`, `diff`, `integrate`, ...) como variables y como funciones. Evita escribir cosas como `sin = 3`, que rompen los cálculos siguientes. |
| Proteger también letras sueltas (C, S) | No | Nerdamer usa `C` y `S` en las integrales de Fresnel. Por defecto puedes usarlas como variables, por ejemplo `C` como constante de integración. Actívalo para bloquearlas también. Solo tiene efecto si la protección de funciones está activa. |
| Tu lista | Vacía | Nombres extra que no puedes asignar, por ejemplo `g` o `c`. Hasta 50. |

Escribe un nombre en **Tu lista** y pulsa **Enter** o **Añadir**; la **×** de cada nombre lo quita. Solo se admiten identificadores: empiezan por letra o guion bajo y siguen con letras, números o guion bajo. La lista se aplica aunque desactives la protección de funciones.

```nerdamer
# con g en tu lista
g = 9.8
```

Jaiden responde «No puedes usar 'g' como nombre: está en tu lista de nombres protegidos (Ajustes → Nombres protegidos).»

Estos nombres están **siempre protegidos**, sin opción para desactivarlos: la unidad imaginaria actual, `e`, `pi`, las constantes reservadas de Nerdamer y los comandos de Jaiden (`plot`, `plot3d`, `nintegrate`, `inf`, `infinity`).

Los nombres protegidos son un ajuste **de la hoja**. **Usar como predeterminado** los guarda también para las hojas nuevas, y **Restablecer** vuelve a los de fábrica (la lista queda vacía).

## Gráficos {#graficos}

| Ajuste | Por defecto | Descripción |
| --- | --- | --- |
| Muestras por serie | 1000 | Puntos que se calculan por curva en los gráficos 2D (de 10 a 100 000 en la interfaz). Las superficies 3D no lo usan: su malla es siempre de 80 × 80. |
| X mínimo | −10 | Extremo izquierdo cuando `plot` no indica un rango, y el mínimo de los dos ejes en la forma corta de `plot3d`. |
| X máximo | 10 | Extremo derecho del rango por defecto (y el máximo de los dos ejes en la forma corta de `plot3d`). |

## Aplicación

Estos ajustes valen para toda la aplicación. Se guardan en `config.json` (ver [Archivos de configuración](#archivos-de-configuracion)) y **no** viajan con la hoja.

### Tema {#tema}

| Opción | Efecto |
| --- | --- |
| Oscuro | Interfaz oscura (por defecto). |
| Claro | Interfaz clara. |
| Sistema | Sigue la apariencia de tu sistema operativo y cambia con ella. |

El tema es de la aplicación. Antes se guardaba dentro de cada hoja; ahora una hoja `.jaiden` que aún lo trae lo lee pero lo **ignora**. También puedes alternar entre claro y oscuro desde **Más → Tema claro / Tema oscuro**, en la barra superior.

### Comprimir las hojas {#comprimir}

Activado por defecto. Las hojas `.jaiden` se guardan en **gzip**, así que pesan mucho menos (por ejemplo, de 22 KB a unos 2 KB). Se abren igual, y las hojas antiguas en JSON plano siguen funcionando.

Desactívalo si versionas tus hojas con **Git**: sin comprimir, el archivo es JSON con sangría y los `diff` se leen bien. Detalles y cómo recuperar el JSON de una hoja comprimida están en [Hojas y exportación](/guia/hojas-y-exportacion#compresion).

### Límite de memoria {#limite-de-memoria}

Permite poner un **tope de RAM** a Jaiden y a su motor web. Se aplica en **Linux** y **Windows**; en macOS el control aparece deshabilitado («No disponible en este sistema»). <!-- WINDOWS-PENDIENTE: asume límite implementado en Windows (Job Objects). Si se oculta, volver a «Solo se aplica en Linux; en macOS y Windows…». -->

El límite por defecto es de 1 GB (1024 MB) y se aplica sin que hagas nada, salvo en equipos con menos de 1,5 GB de RAM total, donde no hay límite.

Si lo desactivas, Jaiden lo respeta: **sin límite** y no vuelve a ponerlo por su cuenta. El mínimo que puedes elegir es 512 MB, el máximo es la RAM total del equipo, y hay atajos de 1, 2, 4 y 8 GB (los que quepan en tu RAM). Debajo se muestra una barra con el **uso actual**.

#### Cómo funciona

En **Linux**, cuando hay un límite configurado, Jaiden se relanza a sí mismo dentro de un *scope* de systemd:

```text
systemd-run --user --scope --quiet -p MemoryHigh=<90 %> -p MemoryMax=<límite> -- jaiden
```

Esto necesita `systemd` con cgroup v2 y sesión de usuario. Los procesos hijos (el motor web, WebKit) heredan ese cgroup. `MemoryHigh` está al 90 % del máximo, por lo que el sistema empieza a frenar antes de llegar al tope.

El uso que ves se lee del propio cgroup cuando hay límite; sin límite, es la suma de la memoria residente del proceso y sus descendientes. Se actualiza cada 2 segundos y Jaiden te avisa **una vez al 85 %** del límite (y se rearma si baja del 75 %).

En **Windows**, Jaiden se asigna a sí mismo y a sus procesos hijos (el motor web, WebView2) a un objeto de trabajo (*Job Object*) con ese tope de memoria, sin relanzarse y sin necesitar nada extra. El uso que ves es la memoria del propio grupo de procesos. <!-- WINDOWS-PENDIENTE: describir el mecanismo real que implemente el agente de Rust (Job Objects) y si pide reinicio o se aplica al momento. -->

#### Cosas a tener en cuenta

::: warning Guarda a menudo
Si se alcanza el límite, el sistema puede cerrar el proceso del motor web y la pantalla quedaría en **blanco**. El límite es duro: no es un aviso, es un tope del kernel.
:::

- **Hay que reiniciar para aplicarlo.** Al cambiar el valor, el diálogo dice «Pendiente: reinicia para aplicar» y ofrece **Reiniciar ahora**. Si la hoja tiene cambios te pregunta si guardar, descartar o cancelar.
- Si quitas el límite, también se necesita reiniciar: Jaiden se relanza en un scope sin límite.
- Si falta `systemd-run` o `systemctl --user` no funciona, Jaiden arranca normalmente y el diálogo muestra el motivo.
- El límite vale para toda la aplicación, no por hoja.

### Actualizaciones {#actualizaciones}

**Buscar actualizaciones al iniciar** (activado por defecto): al abrir Jaiden, como mucho una vez cada 24 horas y unos segundos después de que aparezca la ventana, Jaiden consulta si hay una versión nueva. Si la hay, aparece un aviso abajo a la izquierda; sin red, no dice nada. Qué ofrece el aviso depende de cómo instalaste Jaiden: con el AppImage o el instalador de Windows, **Actualizar** desde la app; con el repositorio APT, el comando de apt; con otros paquetes, los enlaces de descarga. Ver [Descargar → Actualizaciones](/guia/descargar#actualizaciones).

Para buscar a mano, usa **Más → Buscar actualizaciones**. **Más → Acerca de Jaiden** muestra la versión y cómo está instalado. La variable de entorno `JAIDEN_DISABLE_UPDATES=1` desactiva toda comprobación.

La consulta pide un archivo público de GitHub y no envía el contenido de tus hojas. Qué datos salen del equipo, en este y otros casos, está en [Privacidad](/privacidad).

### Asistente de IA

Al final del diálogo. Aquí eliges el servicio de IA del [asistente](/guia/asistente), guardas sus perfiles y su llave de API, y decides qué puede hacer con tu hoja (**Permisos**). No se guarda en la hoja. Con un servicio en la nube, la hoja y tus preguntas salen de tu equipo hacia ese proveedor; ver [Privacidad](/privacidad). Los pasos están en [Conectar un servicio de IA](/guia/asistente-configuracion).

## Archivos de configuración {#archivos-de-configuracion}

La configuración de la aplicación vive en la carpeta de configuración de Jaiden:

| Sistema | Carpeta |
| --- | --- |
| Linux | `~/.config/com.jaiden.app/` (o `$XDG_CONFIG_HOME/com.jaiden.app/` si lo tienes definido) |
| macOS | `~/Library/Application Support/com.jaiden.app/` |
| Windows | `%APPDATA%\com.jaiden.app\` (normalmente `C:\Users\<tu usuario>\AppData\Roaming\com.jaiden.app\`) |

Dentro hay varios archivos:

- **`config.json`**: los ajustes de la aplicación (tema, compresión, límite de memoria, predeterminados para hojas nuevas, las hojas recientes, fijadas y grupos de la [pantalla de inicio](/guia/inicio), y si buscar actualizaciones al iniciar: `checkUpdates`, con la fecha de la última comprobación en `lastUpdateCheck`).
- **`ai.json`**: los perfiles del asistente. No contiene llaves.
- **`keys.json`**: solo existe si activas «Guardar en archivo local» para las llaves de IA. Ver [Conectar un servicio de IA](/guia/asistente-configuracion#seguridad-y-privacidad).

No hace falta editarlos a mano, pero puedes hacerlo si sabes lo que haces.

### Copias de seguridad y recuperación

- Antes de cada cambio, Jaiden guarda una copia de la última versión buena en `config.json.bak` (y `ai.json.bak` para el asistente). La escritura es atómica: un corte de luz a mitad de guardar no deja el archivo a medias.
- Si un archivo no se puede leer (por ejemplo, un JSON roto), Jaiden lo **aparta** como `config.json.corrupt-<marca de tiempo>` y carga la copia `.bak`. Si tampoco sirve, usa los valores por defecto.
- Verás un aviso una sola vez: «La configuración estaba dañada; se restauró la última copia buena.» o «…se restablecieron los valores por defecto.». El archivo apartado se conserva por si quieres revisarlo.
- Un campo inválido vuelve solo a su valor por defecto; el resto de la configuración se respeta.
- Si vienes de una versión anterior, el archivo se reescribe automáticamente con el formato nuevo y la versión antigua queda en `config.json.bak`.

## Ver también

- [Hojas y exportación](/guia/hojas-y-exportacion): dónde está cada control de la barra superior.
- [Conectar un servicio de IA](/guia/asistente-configuracion): perfiles y llaves del Asistente.
