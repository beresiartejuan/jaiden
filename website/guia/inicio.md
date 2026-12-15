# Pantalla de inicio

La **pantalla de inicio** (Inicio) reúne tus hojas en un solo sitio: las **fijadas**, las **recientes** y tus **grupos**. Desde ahí abres, creas y organizas hojas sin buscarlas en el disco.

## Cuándo aparece y cómo volver a la hoja

**Inicio** es la pantalla desde la que encuentras tus hojas: recientes, fijadas y grupos. Aquí verás cómo usarla.

Inicio aparece al abrir Jaiden cuando no hay nada que recuperar ni ningún archivo que abrir desde fuera. La primera vez que abres la aplicación verás la [hoja de bienvenida](/guia/primeros-pasos) en su lugar.

Para ir a Inicio, pulsa **Inicio** (el icono de casa, a la izquierda de la barra superior) o usa <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>H</kbd>. Pulsarlo otra vez vuelve a la hoja.

- **Ir a Inicio nunca descarta nada.** La hoja sigue en memoria con sus cambios sin guardar. Para volver, usa el botón **Volver a «título»** de la cabecera (lleva un punto • si hay cambios sin guardar) o <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>H</kbd>.
- El botón de volver solo aparece cuando hay una hoja que conservar: una con cambios sin guardar, una abierta desde un archivo o la hoja de bienvenida.
- Mientras estás en Inicio, la hoja queda oculta y la barra superior muestra la marca Jaiden en lugar de los controles de la hoja: **Guardar**, **Exportar**, **Deshacer** y **Ejecutar todo** no están disponibles. Sí funcionan **Nueva hoja** (<kbd>Ctrl</kbd>+<kbd>N</kbd>) y **Abrir** (<kbd>Ctrl</kbd>+<kbd>O</kbd>), tanto en la cabecera de Inicio como en el menú **Archivo**.

## Fijadas y recientes

- **Fijadas** aparecen arriba del todo. Para fijar una hoja, abre su menú y elige **Fijar**. Puedes tener hasta 200.
- **Recientes** son las hojas que abriste o guardaste últimamente, hasta 30. Las fijadas no se repiten en recientes.

## Grupos

Un grupo es una colección de hojas, por ejemplo por asignatura o por proyecto. Lo importante:

- **Los grupos son virtuales.** Un grupo es solo una lista de accesos: los archivos **no se mueven** de su carpeta.
- **Eliminar un grupo nunca borra hojas.** Las que contenía siguen en su sitio, y sus archivos no se tocan.
- **Una hoja puede estar en varios grupos** a la vez.
- Puedes tener hasta 50 grupos y hasta 500 hojas en cada uno.

### Crear y llenar un grupo

- Pulsa **Nuevo grupo** en la sección Grupos. Le das un nombre (hasta 60 caracteres) y un color.
- Desde el menú de una hoja, elige **Añadir a grupo**: verás la lista de grupos, con una marca en los que ya la contienen (pulsar en uno la añade o la quita). **Nuevo grupo…** crea un grupo que ya incluye esa hoja.
- Arrastra una tarjeta hasta la cabecera de un grupo.

Cada grupo tiene su menú (el botón ⋯ de su cabecera) con **Renombrar…**, un color y **Eliminar grupo…**. Pulsar el nombre de un grupo lo pliega o lo despliega.

## El menú de una hoja

Abre el menú con el botón ⋯ de la tarjeta, con el clic derecho o con la tecla del menú contextual (o <kbd>Shift</kbd>+<kbd>F10</kbd>). Según dónde esté la hoja, verás:

- **Abrir**: abre la hoja (si el archivo falta, aparece **Buscar…**).
- **Fijar** o **Desfijar**.
- **Añadir a grupo**: ver [Crear y llenar un grupo](#crear-y-llenar-un-grupo).
- **Quitar de este grupo**: solo dentro de un grupo. El archivo no se toca.
- **Quitar de recientes**: la olvida de la lista. No borra el archivo.
- **Mostrar en carpeta**: abre el explorador de archivos en su sitio.

## Buscar

El campo **Buscar por nombre o carpeta** filtra las tres secciones a la vez. Busca en el nombre del archivo, en su carpeta y en el título de la hoja; sin importar mayúsculas ni acentos. Si escribes varias palabras, la hoja tiene que contenerlas todas. Si el nombre de un grupo coincide, se muestran todas sus hojas. <kbd>Esc</kbd> borra la búsqueda.

## Hojas que ya no están

Si un archivo se ha movido o borrado, su tarjeta aparece atenuada con la etiqueta **No encontrado**. Tienes dos opciones:

- **Buscar…** (en la tarjeta, en el menú o al pulsarla): eliges dónde está ahora el archivo. Jaiden actualiza la hoja en recientes, fijadas y grupos, sin perder su sitio en ellos.
- **Quitar**: la saca de la sección o del grupo donde aparece. Fuera de un grupo, la quita de recientes y de fijadas.

## Dónde se guarda

Recientes, fijadas y grupos se guardan en la configuración de la aplicación (`config.json`), no dentro de tus hojas. Por eso puedes reorganizarlas sin tocar los archivos `.jaiden`. Ver [Ajustes](/guia/ajustes#archivos-de-configuracion).
