# Hojas y exportación

Una hoja es el documento completo: título, celdas y algunos ajustes. Se guarda como un archivo `.jaiden`. Esta página cubre los controles de la barra superior y cómo abrir, guardar, exportar e importar hojas.

## La barra superior {#barra-superior}

De izquierda a derecha:

| Control | Qué hace |
| --- | --- |
| **Inicio** (icono de casa) | Abre la [pantalla de inicio](/guia/inicio). |
| **Título** y punto | El título de la hoja se edita ahí mismo; el punto indica **cambios sin guardar**. |
| **Archivo** | Menú con **Nueva hoja**, **Abrir…**, tus hojas **recientes** (las 6 últimas, con **Limpiar lista de recientes**), **Guardar**, **Guardar como…**, **Exportar PDF…** y **Exportar Markdown…**. Cada entrada muestra su atajo. |
| **Guardar** | Atajo directo a guardar. |
| **Deshacer** / **Rehacer** | Revierten o repiten cambios de la hoja. En ventanas de menos de 720 px pasan al menú **Más**. |
| **Ejecutar todo** | Reinicia el estado y ejecuta todas las celdas de cálculo. Mientras corre se convierte en **Detener** y muestra cuántas celdas van (por ejemplo `3/8`). |
| **Asistente** | Abre o cierra el [Asistente de IA](/guia/asistente). |
| **Más** (⋯) | **Ajustes…**, **Tema claro / Tema oscuro**, **Chuleta de funciones**, **Hoja de bienvenida**, **Buscar actualizaciones** y **Acerca de Jaiden** (versión, cómo está instalado, enlaces y licencia). |

En ventanas estrechas, los nombres de **Archivo** y **Ejecutar todo** se ocultan y solo quedan los iconos. Mientras exportas o abres una hoja, un indicador de carga (por ejemplo «Exportando PDF…») muestra que Jaiden sigue trabajando.

## Abrir y guardar

| Acción | Atajo |
| --- | --- |
| Nueva hoja | <kbd>Ctrl</kbd>+<kbd>N</kbd> |
| Abrir | <kbd>Ctrl</kbd>+<kbd>O</kbd> |
| Guardar | <kbd>Ctrl</kbd>+<kbd>S</kbd> |
| Guardar como | <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd> |

(En macOS, <kbd>⌘</kbd> en lugar de <kbd>Ctrl</kbd>.)

Para volver a tus hojas recientes, fijadas o agrupadas, usa la [pantalla de inicio](/guia/inicio) (<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>H</kbd>).

- El **título** de la hoja se edita en la [barra superior](#barra-superior); el punto junto a él indica que hay **cambios sin guardar**. El título también aparece en la ventana.
- Si la hoja tiene cambios y abres otra, creas una nueva o cierras la ventana, Jaiden pregunta antes de descartar. Al cerrar ofrece *Guardar*, *No guardar* o *Cancelar*.
- **Guardar** sobre una hoja que nunca se guardó equivale a *Guardar como*. La extensión `.jaiden` se agrega sola.
- Una hoja importada desde Markdown no se puede sobrescribir como `.md`: al guardar se te pide un nombre `.jaiden`.
- Al abrir una hoja, se **ejecuta completa** para recalcular los resultados, que nunca se guardan en el archivo.

El contenido de una hoja es JSON, aunque el archivo esté comprimido (ver [Compresión](#compresion)). El formato está descrito en [Formato .jaiden](/referencia/formato-jaiden).

## Compresión {#compresion}

Por defecto, las hojas `.jaiden` se guardan comprimidas con gzip: el archivo pesa mucho menos (por ejemplo, de 22 KB a unos 2 KB), pero un editor de texto ya no lo puede leer. La extensión sigue siendo `.jaiden` y se abre igual.

- **Hojas antiguas**: un `.jaiden` en JSON plano sigue abriéndose sin cambios. Al guardarlo se comprime (si la opción está activa).
- **Recuperar el JSON**: en una terminal, `zcat hoja.jaiden` lo muestra por pantalla, o `gunzip -c hoja.jaiden > hoja.json` lo guarda en un archivo.
- **Versionar con Git**: desactiva **Comprimir las hojas al guardar** en **Ajustes → Aplicación**. La hoja se guarda como JSON con sangría y `git diff` muestra los cambios línea a línea.

Desactivarla no cambia las hojas ya comprimidas, solo los guardados siguientes. Para pasar una hoja a JSON plano, ábrela, desactiva la opción y guárdala.

::: info Límites
Jaiden no abre archivos de más de 20 MB y acepta como máximo 50 MB al descomprimir una hoja.
:::

## Exportar a Markdown {#exportar-a-markdown}

Menú **Archivo → Exportar Markdown…** de la barra superior. Genera un archivo `.md` con:

- Las celdas de **texto** tal cual.
- Cada celda de **cálculo** como un bloque de código <code>```nerdamer</code>, seguido de sus resultados entre las marcas `<!-- output -->` y `<!-- /output -->`, con las fórmulas en `$$...$$`.
- Cada celda de **gráfico** como un bloque <code>```jaiden-plot</code> con su formulario en JSON (el mismo objeto `plot` del [formato .jaiden](/referencia/formato-jaiden#celdas-de-grafico)), seguido de su imagen.
- Una cabecera `<!-- jaiden v1 -->` al principio.
- Los **gráficos**, 2D y 3D, como imágenes PNG, guardadas en una carpeta junto al archivo, con el nombre `<nombre>_archivos/grafico-N.png` (numerados desde 1), y enlazadas con rutas relativas. Las carpetas se crean si no existen.
- Los errores como citas (`> ⚠️ Línea N: mensaje`).

Los gráficos del Markdown se exportan siempre con el tema claro, aunque la hoja esté en tema oscuro.

Un ejemplo de lo que se escribe:

````markdown
<!-- jaiden v1 -->

# Mi hoja

```nerdamer
f(x) = x^3 - 3*x
diff(f(x), x)
plot(f(x), x, -3, 3)
```

<!-- output -->
$$ f\left(x\right) = x^{3}-3 \cdot x $$

$$ \frac{d}{dx} f\left(x\right) = 3 \cdot x^{2}-3 $$

![Gráfico de f(x)](mi-hoja_archivos/grafico-1.png)
<!-- /output -->
````

::: tip Compartir el resultado
Lleva el `.md` junto con la carpeta `_archivos`; sin ella las imágenes no se ven.
:::

### Importar Markdown

Con **Abrir** puedes elegir un archivo `.md` o `.markdown`. Jaiden hace la operación inversa:

- Cada bloque <code>```nerdamer</code> (o <code>```math-cell</code>) pasa a ser una celda de **cálculo**.
- Cada bloque <code>```jaiden-plot</code> pasa a ser una celda de **gráfico**. Además del JSON acepta un comando `plot(...)` o `plot3d(...)` escrito a mano; si no se puede leer, queda como celda de cálculo.
- Los bloques `<!-- output -->…<!-- /output -->` se descartan (los resultados se recalculan).
- El resto del texto pasa a celdas de **texto**; los demás bloques de código se conservan tal cual.
- El título de la hoja es el nombre del archivo.

Así puedes escribir una hoja entera en tu editor y abrirla en Jaiden. Se abre como una hoja sin ruta: al guardar eliges un archivo `.jaiden`.

## Exportar a PDF

<kbd>Ctrl</kbd>+<kbd>P</kbd> o **Archivo → Exportar PDF…**. Primero eliges dónde guardarlo (la extensión `.pdf` se agrega sola).

Al exportar, la hoja se imprime con estilos de impresión y sus gráficos se reemplazan por imágenes de alta resolución. El PDF sigue el tema de la aplicación:

- Con el **tema claro**, el PDF sale con fondo blanco, como siempre.
- Con el **tema oscuro**, el PDF sale oscuro: el fondo de la hoja, el texto y los gráficos usan los colores del tema. En Linux y Windows, el fondo cubre toda la página, también los márgenes. En macOS, el color de los márgenes lo decide el diálogo de impresión del sistema. <!-- WINDOWS-PENDIENTE: asume PDF directo con fondo oscuro en Windows (WebView2 PrintToPdf). Si cae al diálogo del sistema, volver a «En Linux… En macOS y Windows…». -->

El comportamiento depende del sistema:

| Sistema | Qué ocurre |
| --- | --- |
| **Linux** | El PDF se escribe **directo** en la ruta elegida, sin diálogos, usando la impresión de WebKitGTK («Print to File», papel A4, márgenes de 8 mm). Aparece un aviso con la ruta. |
| **Windows** | El PDF se escribe **directo** en la ruta elegida, sin diálogos, con la impresión a PDF de WebView2 (papel A4). Aparece un aviso con la ruta. <!-- WINDOWS-PENDIENTE: confirmar tamaño de papel y márgenes reales. --> |
| **macOS** | Se abre el **diálogo de impresión del sistema**; elige «Guardar como PDF». Jaiden te lo recuerda con un aviso. |

::: warning Rutas
En Linux y Windows, la ruta de exportación debe ser absoluta (en Windows, con letra de unidad, como `C:\Users\Ana\hoja.pdf`, o una ruta de red `\\servidor\carpeta`); el diálogo de guardado ya lo garantiza.
:::

## Ver también

- [Atajos de teclado](/referencia/atajos) y [Ajustes](/guia/ajustes) (tema, compresión).
- [Formato .jaiden](/referencia/formato-jaiden), si quieres leer o generar hojas con otras herramientas.
