# Registro de cambios

Todos los cambios relevantes para quien usa Jaiden. El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y el proyecto usa [versionado semántico](https://semver.org/lang/es/). La versión con enlaces está en las [Novedades](https://beresiartejuan.github.io/jaiden/novedades) de la documentación.

## [0.10.0] - 2026-12-16

### Añadido

- Web y README: Jaiden para Linux y Windows. La descarga detecta el sistema y destaca el instalador `Jaiden_<versión>_x64-setup.exe`; la guía de descarga explica la instalación en Windows, el aviso de SmartScreen, la verificación con `Get-FileHash` y la desinstalación. Privacidad, ajustes y compilación documentan las rutas y diferencias de Windows.

- Windows: la app instalada con el instalador se actualiza sola (descarga y verifica la firma; el instalador se lanza al pulsar «Reiniciar ahora», después de ofrecer guardar). Un `.exe` suelto o compilado solo avisa.
- Windows: «Exportar PDF» escribe el archivo directamente con WebView2 (A4, márgenes de 8 mm, fondo oscuro completo en las hojas oscuras); si el WebView2 instalado no lo permite, se abre el diálogo de impresión como antes.
- Windows: «Informar un problema» rellena la versión de Windows (Windows 11 se reconoce aunque el sistema diga «Windows 10»), la arquitectura y si es el instalador o un exe portable. Los ajustes muestran el uso de memoria de Jaiden y su motor web.

### Cambiado

- Windows: el límite de memoria no se ofrece (solo Linux con systemd); el ajuste se oculta y solo se muestra el uso.
- Las rutas de Windows (unidades, barras mixtas, carpetas de red `\\servidor\carpeta`) se entienden en nombres, carpetas, títulos y recientes; la carpeta personal se abrevia a `~` sin distinguir mayúsculas en Windows. Los nombres propuestos al guardar evitan nombres reservados de Windows.
- Los textos sobre `keys.json` dicen que en Windows lo protegen los permisos del perfil de usuario, no `0600`.

### Corregido

- Windows: abrir una hoja con doble clic o desde «Abrir con» la recuerda con su ruta normal (sin el prefijo `\\?\`), y se aceptan rutas entre comillas y URI `file:///C:/...`.
- Windows: con dos ventanas de Jaiden abiertas, una ya no ofrece «recuperar» la hoja de la otra como si se hubiera cerrado inesperadamente.
- Repositorio APT: `apt upgrade` podía fallar (con la sugerencia `--fix-missing`) justo después de publicar una versión, porque la caché de GitHub Pages mezclaba un `InRelease` nuevo con un `Packages` viejo. Ahora el repositorio usa `Acquire-By-Hash` y conserva los índices del despliegue anterior.
- La línea del repositorio APT lleva `arch=amd64,arm64`, para que quien tiene i386 como arquitectura extra no vea el aviso «no admite la arquitectura i386» (inofensivo); la guía de descarga explica cómo quitarlo si ya añadiste el repositorio.

## [0.9.1] - 2026-12-16

### Añadido

- Álgebra lineal: `charpoly(M)`, `eigenvalues(M)` y `eigenvectors(M)`. Antes se convertían en silencio en un producto con la matriz. Dan resultados exactos cuando Nerdamer los resuelve de forma legible (con multiplicidades, complejos y matrices con símbolos); si no, valores numéricos marcados como aproximados con una nota. Una matriz no cuadrada o un argumento que no es una matriz dan un error claro.
- Inecuaciones de una variable: `solve(x^2 - 4 > 0, x)` o directamente `(x - 1)/(x + 2) >= 0`, con `<`, `<=`, `>`, `>=`, cadenas como `-1 < 2*x + 1 <= 5` y valores absolutos. La solución se muestra como `x < -2 ∨ x > 2` y excluye los polos; los extremos sin forma exacta salen en decimal con una nota. Antes daban error.
- Alias: `re`, `im`, `conj`, `ln`, `log2`, `sen`, `deg2rad` y `rad2deg` se traducen a `realpart`, `imagpart`, `conjugate`, `log`, `log(x, 2)`, `sin`, `radians` y `degrees`.
- `defint` busca la forma exacta (primitiva evaluada en los extremos, comprobada contra el valor numérico): `defint(sin(x)^2, x, 0, 2*pi)` da `pi` en lugar de `3.14159…`, y las integrales con extremos infinitos (`defint(e^(-x), x, 0, Infinity)`) ya se calculan. Sin forma exacta, el valor numérico se muestra con ≈ y una nota.
- Las sumas infinitas que Nerdamer no resuelve, como `sum(1/k^2, k, 1, Infinity)`, se estiman numéricamente cuando convergen (con ≈ y una nota).

### Corregido

- Llamar a una función que no existe ya no se convierte en silencio en una multiplicación (`re(3+4*i)` daba `re*(3+4*i)`, `normpdf(0)` daba 0): da un error en español con una sugerencia si hay un nombre parecido. `a(b+c)`, `x(x+1)` y los nombres con valor en la hoja siguen multiplicando.
- `defint(1/x, x, -1, 1)` daba 0: ahora avisa de que la integral no converge.
- Los límites se comprueban numéricamente: si el resultado de Nerdamer no concuerda (por ejemplo, `limit(x - log(cosh(x)), x, Infinity)` daba ∞), se muestra la estimación numérica marcada como aproximada; si Nerdamer no lo calcula y los valores se estabilizan, también. Si los límites laterales difieren, se avisa de que el límite no existe, y con parámetros un resultado contradicho da error (`limit((1 + x/n)^n, n, Infinity)` daba ∞).
- `nintegrate` y los rangos de `plot` aceptan fracciones como `1/2` en los extremos.
- Hoja de bienvenida: indica el menú correcto (**Más opciones → Hoja de bienvenida**) y describe los permisos reales del asistente.

## [0.9.0] - 2026-12-16

### Añadido

- Actualizaciones dentro de la app: Jaiden busca una versión nueva al iniciar (como mucho una vez al día, sin interrumpir; se desactiva en Ajustes → Actualizaciones) y desde Más → Buscar actualizaciones. El AppImage descarga la versión nueva, comprueba su firma y se reemplaza, con progreso y «Reiniciar ahora» (antes ofrece guardar la hoja). Con el repositorio APT el aviso da el comando `sudo apt update && sudo apt upgrade` para copiar; con los demás paquetes avisa y enlaza a la descarga, sin pedir contraseña. `JAIDEN_DISABLE_UPDATES=1` desactiva toda comprobación.
- Repositorio APT firmado para Debian, Ubuntu y derivadas (amd64 y arm64), en `https://beresiartejuan.github.io/jaiden/apt`: `sudo apt install jaiden` y las versiones nuevas llegan con `sudo apt upgrade`.
- Más → Acerca de Jaiden: versión, cómo está instalado y quién lo actualiza, enlaces a la web, la documentación y las novedades, «Informar un problema» con la versión y el sistema ya rellenados, y la licencia.

## [0.8.2] - 2026-12-15

### Corregido

- Ctrl+Z justo después de eliminar, insertar, mover, duplicar o convertir una celda (o cambiar su aislamiento) deshace esa acción aunque el foco haya quedado en otra celda donde habías escrito antes; antes deshacía el texto de esa celda. Lo mismo vale para rehacer (Ctrl+Shift+Z o Ctrl+Y) tras deshacer. En cuanto escribes, vuelve a deshacerse el texto como siempre.
- Los números de ejecución de las celdas empiezan en [1]: las celdas vacías ya no consumen número al abrir o crear una hoja (ahora no muestran ninguno).

## [0.8.1] - 2026-12-15

### Cambiado

- Logo oficial del cuervo integrado en la aplicación, la web y los iconos.
- El color de acento de la aplicación y de la web pasa del índigo al morado de la marca (`#7B3CC8` en el tema claro, `#A877EA` en el oscuro), con contraste de texto de 4,5:1 o más; los gráficos 3D y la paleta de series acompañan.

## [0.8.0] - 2026-12-15

### Añadido

- Celda de gráfico: un tercer tipo de celda («+ Gráfico») que dibuja funciones 2D o superficies 3D con un formulario, sin escribir `plot(...)`. Varias funciones con su color y leyenda, variables y rangos (aceptan `pi`, `-2*pi` o variables definidas más arriba), eje Y automático o fijo, errores en cada campo y gráfico que se actualiza solo. Usa las funciones de las celdas anteriores, participa en Ejecutar todo, se pliega para ver solo el gráfico y en el PDF sale solo el gráfico.
- Menú ⋯: **Convertir en cálculo** en una celda de gráfico (escribe el comando equivalente) y **Convertir en gráfico** en una celda de cálculo con un único `plot` o `plot3d`.
- El formato `.jaiden` v2 admite celdas `plot`, con el comando equivalente en `source` para otros programas; Jaiden 0.7 las muestra de solo lectura y las conserva. En Markdown se exportan como bloque ` ```jaiden-plot `.
- El asistente lee, inserta y edita celdas de gráfico.
- Constantes con deslizador en la celda de gráfico: los nombres de las funciones (o de un rango escrito como expresión) que la hoja no define son constantes ajustables. Cada una tiene un deslizador, un campo de valor, ▶ para animarla (unos 4 s por recorrido; se detiene con ⏸, al cambiar de ventana o al exportar) y ⚙ para su mínimo, máximo y paso (por defecto 1, de -5 a 5, paso 0.1). Mover un deslizador vuelve a muestrear el gráfico al momento sin ejecutar la celda, con el eje Y (o z) fijo mientras cambia; soltarlo es un paso de deshacer. Los deslizadores se ven también con la celda plegada y el PDF indica los valores. Se guardan en `plot.params` del `.jaiden` (y en el bloque `jaiden-plot` de Markdown); **Convertir en cálculo** sustituye las constantes por sus valores. El asistente las ve y las fija con `params`.
- La hoja de bienvenida y la chuleta presentan la celda de gráfico.

### Corregido

- Volver a ejecutar una celda con un `plot3d` visible ya no deja el gráfico 3D sin actualizar por un error interno.
- Los menús desplegables (como ⋯ de una celda) ya no se cierran solos al abrirlos justo después de desplazar la hoja: el aviso de desplazamiento llega un fotograma tarde y ahora solo los cierra si el botón se movió de verdad.

- Hacer zoom en un gráfico de una función que oscila muy rápido, como `plot(sin(1/x), x)` cerca de 0, ya no congela Jaiden. Donde la curva oscila más rápido de lo que se puede dibujar, se muestra su envolvente (una banda rellena) con un aviso. El zoom y el desplazamiento se redibujan una vez por fotograma, y cada gráfico hace como mucho un nuevo muestreo a la vez, con un número de muestras acotado por el ancho en píxeles.

## [0.7.1] - 2026-12-15

### Cambiado

- Mejoras internas de código y documentación.
- La documentación se revisó para que coincida con la interfaz de la 0.7.0 (menús Archivo y Más, menú de acciones de la celda) y se añadió la página de Novedades.

### Corregido

- Ctrl+Z justo después de eliminar (o insertar, mover, duplicar, convertir o aislar) una celda deshace esa acción aunque el cursor haya quedado en otra celda: el deshacer del editor gana mientras tenga algo que deshacer, y después actúa el de la hoja.
- Las fechas relativas («hace 3 días», «ayer», «hace 2 semanas», o la fecha completa si es antigua) son iguales en la pantalla de inicio y en el diálogo de recuperación.
- Las carpetas de los archivos recientes se abrevian igual en el menú Archivo y en la pantalla de inicio (con «~» para tu carpeta personal), también con rutas que mezclan «/» y «\».
- Los nombres de archivo con separador final ya no dan títulos distintos según dónde se muestren.
- El título de la ventana ya no se actualiza con cada tecla al escribir el título de la hoja.
- En los menús contextuales de la pantalla de inicio, la flecha arriba sin nada enfocado va al último elemento, y se añaden Inicio y Fin.

## [0.7.0] - 2026-12-15

### Añadido

- Celdas aisladas: contexto en blanco que no ve ni modifica las variables de las demás.
- Indicadores de carga al abrir, guardar y exportar.

### Cambiado

- Barra superior agrupada: menú **Archivo** (nueva, abrir, 6 recientes, guardar, guardar como, exportar PDF y Markdown), **Ejecutar todo** (pasa a **Detener** con contador) y menú **Más** (ajustes, tema, chuleta de funciones y hoja de bienvenida). Por debajo de 720 px, Deshacer y Rehacer pasan a **Más**.
- Celdas con menos elementos visibles: menú ⋯ con Convertir, Aislar, Duplicar y Eliminar.
- Asistente, ajustes, pantalla de inicio y diálogos con el mismo estilo visual.
- Al arrancar, la barra muestra la marca en lugar de los controles de una hoja vacía.

### Eliminado

- El botón **Ayuda** como menú aparte; sus opciones están en **Más**.

## [0.6.0] - 2026-12-14

### Añadido

- Asistente de IA con herramientas (insertar, editar, borrar y ejecutar celdas, evaluar, consultar la web) y permisos granulares.
- Pantalla de inicio con recientes, fijadas y grupos de hojas.
- Chuleta de funciones con ejemplos y buscador.

### Cambiado

- El PDF sigue el tema oscuro de la aplicación.

## [0.5.0] - 2026-12-14

### Añadido

- Formato `.jaiden` v2 estable y asociación de archivos en Linux.

### Cambiado

- «Aprende Nerdamer» se integra en la guía de uso; documentación con barra lateral unificada.

## [0.3.0] - 2026-12-14

No hubo versión 0.4.0.

### Añadido

- Gráficos 3D con `plot3d`.
- Cálculo en segundo plano con botón Detener, errores en español y ajuste «Nombres protegidos».
- Autoguardado y recuperación, deshacer y rehacer, archivos recientes y hoja de bienvenida.
- Hojas comprimidas con gzip y llaves del asistente en archivo local (opcional).

### Cambiado

- Más rendimiento en hojas largas y gráficos 3D.

## [0.2.0] - 2026-12-14

### Añadido

- Asistente de IA (servicios compatibles con OpenAI y Anthropic).
- Zoom vertical en los gráficos y diálogo de tres opciones al crear o abrir con cambios.

## [0.1.0] - 2026-12-14

### Añadido

- Primera versión: celdas de cálculo y de texto sobre Nerdamer, gráficos 2D, integración numérica en Rust, hojas `.jaiden`, exportación a Markdown y PDF, paquetes para Linux.

[0.10.0]: https://github.com/beresiartejuan/jaiden/compare/v0.9.1...v0.10.0
[0.9.1]: https://github.com/beresiartejuan/jaiden/compare/v0.9.0...v0.9.1
[0.9.0]: https://github.com/beresiartejuan/jaiden/compare/v0.8.2...v0.9.0
[0.8.2]: https://github.com/beresiartejuan/jaiden/compare/v0.8.1...v0.8.2
[0.8.1]: https://github.com/beresiartejuan/jaiden/compare/v0.8.0...v0.8.1
[0.8.0]: https://github.com/beresiartejuan/jaiden/compare/v0.7.1...v0.8.0
[0.7.1]: https://github.com/beresiartejuan/jaiden/compare/v0.7.0...v0.7.1
[0.7.0]: https://github.com/beresiartejuan/jaiden/compare/v0.6.0...v0.7.0
[0.6.0]: https://github.com/beresiartejuan/jaiden/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/beresiartejuan/jaiden/compare/v0.3.0...v0.5.0
[0.3.0]: https://github.com/beresiartejuan/jaiden/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/beresiartejuan/jaiden/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/beresiartejuan/jaiden/releases/tag/v0.1.0
