---
description: Qué cambió en cada versión de Jaiden, de la más reciente a la más antigua, con un resumen y el detalle completo de cada una.
---

# Novedades

Cada versión de Jaiden, de la más reciente a la más antigua, con un resumen de lo que trae. **Ver todos los cambios** abre la lista completa: lo añadido, lo cambiado, lo corregido y los cambios internos. El mismo registro, en texto plano, está en [CHANGELOG.md](https://github.com/beresiartejuan/jaiden/blob/main/CHANGELOG.md).

## 0.10.0 <Badge type="tip" text="16 dic 2026" /> {#_0-10-0}

Jaiden llega a Windows 10 y 11.

- Instalador `.exe` para Windows de 64 bits, por usuario y sin permisos de administrador.
- Se actualiza solo desde la app, con la misma firma que el AppImage.
- Las rutas de Windows (`C:\Users\Ana\hoja.jaiden`, mezcla de barras y carpetas de red) funcionan en toda la interfaz.
- `apt upgrade` ya no falla justo después de publicarse una versión nueva, y desaparece el aviso de i386.

<ReleaseNotes version="0.10.0" date="16 de diciembre de 2026">

El instalador de Windows no tiene firma de código, así que Windows puede mostrar «Windows protegió tu PC». La guía de [Descargar](/guia/descargar#windows) explica el motivo y cómo comprobar la descarga con `Get-FileHash`.

### Añadido {.ignore-header}

- **Jaiden para Windows 10 y 11 (x64)**: instalador `Jaiden_<versión>_x64-setup.exe`, que se instala para tu usuario, asocia los archivos `.jaiden` y descarga WebView2 si tu sistema no lo tiene. Cada release incluye `SHA256SUMS-windows-x86_64.txt` para verificarlo. Ver [Descargar → Windows](/guia/descargar#windows).
- **Actualizaciones automáticas en Windows**: **Actualizar** descarga el instalador nuevo, comprueba su firma con la clave del proyecto. La instalación ocurre al pulsar **Reiniciar ahora**: Jaiden se cierra, el instalador corre en modo pasivo y Jaiden se vuelve a abrir. Solo con el instalador; un `.exe` suelto avisa y no instala.
- La portada y la descarga detectan tu sistema y destacan el instalador de Windows o los paquetes de Linux.
- Guía para compilar en Windows (Rust MSVC, Visual Studio Build Tools, WebView2) y para generar el instalador sin la clave del updater. Ver [Compilar desde el código](/guia/instalacion).
- **PDF directo en Windows**, con fondo oscuro como en Linux; si tu WebView2 no lo admite, se abre el diálogo de impresión. Ver [Hojas y exportación](/guia/hojas-y-exportacion#exportar-a-pdf).
- **Uso de memoria en Windows**: Ajustes muestra lo que usan Jaiden y su motor web. El límite de memoria sigue siendo solo de Linux. Ver [Ajustes](/guia/ajustes#limite-de-memoria).

### Cambiado {.ignore-header}

- Los nombres de archivo, carpetas, títulos de ventana y listas de recientes entienden rutas de Windows: letras de unidad, barras mixtas y rutas de red (`\\servidor\carpeta`). La carpeta personal se muestra como `~` sin distinguir mayúsculas, como hace Windows.
- Al proponer un nombre para guardar, Jaiden evita nombres que Windows no admite (`CON`, `NUL`, nombres que terminan en punto o espacio).
- Los textos sobre `keys.json` dicen que en Windows lo protegen los permisos de tu perfil de usuario, no `0600`.
- La web y el README presentan Jaiden para Linux y Windows. [Privacidad](/privacidad) añade las carpetas de Windows, el Administrador de credenciales y qué datos incluye «Informar un problema» en Windows.

### Corregido {.ignore-header}

- `apt upgrade` podía fallar, sugiriendo `--fix-missing`, justo después de publicarse una versión. GitHub Pages guarda cada archivo en caché unos 10 minutos y apt podía recibir un `InRelease` nuevo junto a un `Packages` viejo. Ahora los índices se publican también por su hash (`Acquire-By-Hash`, con SHA512 y SHA256) y se conservan los del despliegue anterior.
- La línea del repositorio lleva `arch=amd64,arm64`, así que en sistemas con i386 como arquitectura extra ya no aparece el aviso «no admite la arquitectura i386», que era inofensivo. Si ya habías añadido el repositorio, [Problemas con apt](/guia/descargar#problemas-con-apt) explica cómo quitarlo.

[Comparar en GitHub](https://github.com/beresiartejuan/jaiden/compare/v0.9.1...v0.10.0)

</ReleaseNotes>

## 0.9.1 <Badge type="tip" text="16 dic 2026" /> {#_0-9-1}

La nueva versión de Jaiden cubre varios huecos de Nerdamer, su motor de cálculo.

- Autovalores, autovectores y polinomio característico de una matriz.
- Inecuaciones de una variable, como `x^2 - 4 > 0`.
- `defint` da la forma exacta cuando existe y calcula integrales con extremos infinitos.
- Una función mal escrita da un error con una sugerencia, en lugar de un resultado falso.
- Los resultados aproximados se marcan con ≈ en lugar de =.

<ReleaseNotes version="0.9.1" date="16 de diciembre de 2026">

Los añadidos de Jaiden solo actúan cuando Nerdamer falla o no tiene la función. Si Nerdamer da un resultado correcto, ves ese resultado, como antes.

### Añadido {.ignore-header}

- **Álgebra lineal**: `charpoly(M)`, `eigenvalues(M)` y `eigenvectors(M)`. Antes se convertían sin aviso en un producto con la matriz. Dan resultados exactos cuando Nerdamer los resuelve de forma legible (con multiplicidades, complejos y matrices con símbolos) y, si no, valores numéricos marcados como aproximados con una nota. Una matriz que no es cuadrada, o un argumento que no es una matriz, da un error claro. Ver [Matrices y complejos](/guia/matrices-y-complejos).
- **Inecuaciones de una variable**: `solve(x^2 - 4 > 0, x)` o directamente `(x - 1)/(x + 2) >= 0`, con `<`, `<=`, `>` y `>=`, cadenas como `-1 < 2*x + 1 <= 5` y valores absolutos. La solución se muestra como `x < -2 ∨ x > 2` y excluye los polos. Los extremos sin forma exacta salen en decimal con una nota. Antes daban error.
- **Integrales definidas exactas**: `defint` evalúa la primitiva en los extremos y comprueba el resultado contra el valor numérico. `defint(sin(x)^2, x, 0, 2*pi)` da `pi` en lugar de `3.14159…`, y las integrales con extremos infinitos, como `defint(e^(-x), x, 0, Infinity)`, ya se calculan. Si no hay forma exacta, ves el valor numérico con ≈ y una nota.
- **Sumas infinitas**: las que Nerdamer no resuelve, como `sum(1/k^2, k, 1, Infinity)`, se estiman numéricamente cuando convergen, con ≈ y una nota.
- **Alias**: `re`, `im`, `conj`, `ln`, `log2`, `sen`, `deg2rad` y `rad2deg` se traducen a `realpart`, `imagpart`, `conjugate`, `log`, `log(x, 2)`, `sin`, `radians` y `degrees`.

### Corregido {.ignore-header}

- Llamar a una función que no existe se convertía sin aviso en una multiplicación: `re(3+4*i)` daba `re*(3+4*i)` y `normpdf(0)` daba 0. Ahora da un error en español, con una sugerencia si hay un nombre parecido. `a(b+c)`, `x(x+1)` y los nombres que tienen valor en la hoja siguen multiplicando.
- `defint(1/x, x, -1, 1)` daba 0. Ahora avisa de que la integral no converge.
- Los límites se comprueban numéricamente. Si el resultado de Nerdamer no concuerda (`limit(x - log(cosh(x)), x, Infinity)` daba ∞), ves la estimación numérica marcada como aproximada. Si Nerdamer no lo calcula y los valores se estabilizan, también. Si los límites laterales difieren, Jaiden avisa de que el límite no existe, y con parámetros un resultado contradicho da error (`limit((1 + x/n)^n, n, Infinity)` daba ∞).
- `nintegrate` y los rangos de `plot` aceptan fracciones como `1/2` en los extremos.
- La hoja de bienvenida indica el menú correcto (**Más opciones → Hoja de bienvenida**) y describe los permisos reales del asistente.

### Cambiado {.ignore-header}

- Esta web tiene una página de [Privacidad](/privacidad): qué datos salen de tu equipo, adónde van y cómo evitarlo, comprobado contra el código.
- Portada nueva, con una demo de gráfica con deslizadores, una sección sobre el asistente y sus permisos, y la descarga con su canal de actualización.
- La documentación se reordenó en tutorial, guías por tarea, referencia y explicaciones. Los ejemplos se comprobaron con Nerdamer y se documentaron las funciones recientes.

### Interno {.ignore-header}

- Los autovalores numéricos se calculan con la biblioteca ml-matrix, las inecuaciones con una tabla de signos, y `defint` tiene un respaldo numérico en Rust.
- Pruebas de extremo a extremo para estos complementos.
- La web ya no se despliega con el push de una versión que todavía no tiene release. GitHub Pages ignora un segundo despliegue del mismo commit, y el del push publicaba el repositorio APT sin la versión nueva.

[Comparar en GitHub](https://github.com/beresiartejuan/jaiden/compare/v0.9.0...v0.9.1) · [Release 0.9.1](https://github.com/beresiartejuan/jaiden/releases/tag/v0.9.1)

</ReleaseNotes>

## 0.9.0 <Badge type="tip" text="16 dic 2026" /> {#_0-9-0}

Jaiden avisa cuando hay una versión nueva y ya se puede instalar con apt. Es la primera versión beta.

- El AppImage se actualiza desde la propia app y comprueba la firma de la descarga.
- Repositorio APT para Debian, Ubuntu y derivadas: `sudo apt install jaiden`.
- **Más → Acerca de Jaiden** muestra la versión y cómo está instalado.

<ReleaseNotes version="0.9.0" date="16 de diciembre de 2026">

### Añadido {.ignore-header}

- **Actualizaciones dentro de la app**: Jaiden busca una versión nueva al iniciar, como mucho una vez al día y sin interrumpirte, y cuando eliges **Más → Buscar actualizaciones**. Lo que hace después depende de cómo lo instalaste:
  - Con el AppImage, **Actualizar** descarga la versión nueva, comprueba su firma y reemplaza el archivo, mostrando el progreso. Luego **Reiniciar ahora**, que antes te ofrece guardar la hoja.
  - Con el repositorio APT, el aviso te da el comando `sudo apt update && sudo apt upgrade` para copiar.
  - Con los demás paquetes, avisa y enlaza a la descarga. Nunca pide contraseña.

  La búsqueda al iniciar se desactiva en [Ajustes → Actualizaciones](/guia/ajustes#actualizaciones), y la variable de entorno `JAIDEN_DISABLE_UPDATES=1` desactiva toda comprobación. Ver [Descargar → Actualizaciones](/guia/descargar#actualizaciones).
- **Repositorio APT** firmado para Debian, Ubuntu y derivadas (amd64 y arm64), en `https://beresiartejuan.github.io/jaiden/apt`. Lo añades una vez, instalas con `sudo apt install jaiden` y las versiones nuevas llegan con `sudo apt upgrade`. Guarda las tres últimas versiones. Ver [Instalar con apt](/guia/descargar#instalar-con-apt-debian-ubuntu).
- **Acerca de Jaiden** (menú **Más**): la versión, cómo está instalado y quién lo actualiza, enlaces a la web, la documentación y las novedades, **Informar un problema** con la versión y el sistema ya rellenados, y la licencia.

### Cambiado {.ignore-header}

- [Descargar](/guia/descargar) explica cómo instalar, actualizar y quitar Jaiden con apt, y qué hace cada tipo de instalación con las actualizaciones. La portada y el README también ofrecen apt.
- [Compilar desde el código](/guia/instalacion) explica cómo empaquetar sin la clave de firma del actualizador.

### Interno {.ignore-header}

- La release firma el AppImage para el actualizador, publica la web junto con el repositorio APT y sube al final el manifiesto `latest.json`, que comprueba que cada firma corresponda al archivo y la versión correctos. Antes de empaquetar verifica los secretos de firma y la clave pública.
- Guía para publicar una versión en `docs/RELEASING.md` y sección de actualizaciones en `docs/ARCHITECTURE.md`.
- Las pruebas de extremo a extremo no hacen comprobaciones reales de actualizaciones; prueban el ajuste y el diálogo.

[Comparar en GitHub](https://github.com/beresiartejuan/jaiden/compare/v0.8.2...v0.9.0) · [Release 0.9.0](https://github.com/beresiartejuan/jaiden/releases/tag/v0.9.0)

</ReleaseNotes>

## 0.8.2 <Badge type="tip" text="15 dic 2026" /> {#_0-8-2}

Arregla Ctrl+Z después de tocar una celda y la numeración de las celdas.

- Ctrl+Z justo después de eliminar, mover o duplicar una celda deshace esa acción.
- Los números de ejecución empiezan en [1] y las celdas vacías no gastan número.

<ReleaseNotes version="0.8.2" date="15 de diciembre de 2026">

### Corregido {.ignore-header}

- Justo después de eliminar, insertar, mover, duplicar o convertir una celda (o cambiar su aislamiento), Ctrl+Z deshace esa acción aunque el cursor haya quedado en otra celda donde escribiste antes. Antes deshacía el texto de esa celda. Lo mismo vale para rehacer (Ctrl+Shift+Z o Ctrl+Y). En cuanto escribes o haces clic en un editor, Ctrl+Z vuelve a deshacer tu texto.
- Los números de ejecución empiezan en [1]. Las celdas vacías ya no gastan un número al abrir o crear una hoja, y no muestran ninguno.

### Interno {.ignore-header}

- Integración continua: las comprobaciones del frontend y de Rust corren en cada push y pull request, la web tiene su propia comprobación, y la release no empaqueta si fallan.
- Pruebas de extremo a extremo del binario real con tauri-driver y WebdriverIO: pantalla de inicio, bienvenida, cálculo, gráficos, abrir y guardar, ajustes y tema. Corren en un flujo opcional que no bloquea la release.
- Plantillas de issues y pull requests, guías de comunidad y README con insignias y una captura.

[Comparar en GitHub](https://github.com/beresiartejuan/jaiden/compare/v0.8.1...v0.8.2) · [Release 0.8.2](https://github.com/beresiartejuan/jaiden/releases/tag/v0.8.2)

</ReleaseNotes>

## 0.8.1 <Badge type="tip" text="15 dic 2026" /> {#_0-8-1}

Jaiden estrena logo y color.

- Logo oficial del cuervo en la app, en esta web y en los iconos.
- El acento pasa del índigo al morado de la marca, en tema claro y oscuro.

<ReleaseNotes version="0.8.1" date="15 de diciembre de 2026">

### Cambiado {.ignore-header}

- **Logo oficial del cuervo**: los iconos de la aplicación se regeneraron a partir de él (de 16 a 48 px usan una variante con el cuervo aclarado), la barra superior lo muestra como marca y la web tiene favicon, logo para tema claro y oscuro, icono para la pantalla de inicio de iOS e imagen para compartir en redes.
- **Color de acento**: la aplicación y la web pasan del índigo al morado del logo, `#7B3CC8` en el tema claro y `#A877EA` en el oscuro, con un contraste de texto de 4,5:1 o más. El degradado de los gráficos 3D, la paleta de series, el resaltado de sintaxis y la portada acompañan el cambio.

### Interno {.ignore-header}

- El logo original y sus variantes SVG (icono, icono pequeño y marca) están en el repositorio, con una nota sobre el uso de los activos de marca y el logo en el README.

[Comparar en GitHub](https://github.com/beresiartejuan/jaiden/compare/v0.8.0...v0.8.1) · [Release 0.8.1](https://github.com/beresiartejuan/jaiden/releases/tag/v0.8.1)

</ReleaseNotes>

## 0.8.0 <Badge type="tip" text="15 dic 2026" /> {#_0-8-0}

Llega la celda de gráfico: dibujas desde un formulario y ajustas constantes con deslizadores.

- Nueva celda **Gráfico** para funciones 2D y superficies 3D, sin escribir `plot(...)`.
- Constantes con deslizador: la `a` de `a*sin(x)` se mueve y se anima.
- Hacer zoom en funciones que oscilan muy rápido, como `sin(1/x)`, ya no congela Jaiden.
- El asistente también lee y edita celdas de gráfico.

<ReleaseNotes version="0.8.0" date="15 de diciembre de 2026">

### Añadido {.ignore-header}

- **Celda de gráfico**: un tercer tipo de celda, con el botón **+ Gráfico**, que dibuja funciones 2D o superficies 3D desde un formulario. Escribes una o varias funciones, cada una con su color y una leyenda opcional, la variable y el rango (aceptan `pi`, `-2*pi` o variables definidas más arriba), y eliges si el eje Y es automático o fijo. Cada campo avisa si algo no es válido y el gráfico se redibuja solo poco después de cada cambio; Enter en un campo o Ctrl+Enter lo dibujan al momento. Usa las funciones de las celdas anteriores, participa en **Ejecutar todo** y no define nada para las celdas de abajo. Los controles se pliegan para ver solo el gráfico (al abrir una hoja aparecen plegados) y en el PDF sale solo el gráfico. Ver [Celda de gráfico](/guia/graficos#celda-de-grafico).
- **Constantes con deslizador**: en una celda de gráfico, un nombre que la hoja no define, como `a` en `a*sin(x)`, se vuelve una constante ajustable (también si aparece en un rango escrito como expresión). Cada una tiene un deslizador, un campo de valor, ▶ para animarla (unos 4 s por recorrido; se detiene con ⏸, al cambiar de ventana o al exportar) y ⚙ para su mínimo, máximo y paso (por defecto vale 1, va de -5 a 5 con paso 0.1). Mover un deslizador vuelve a dibujar el gráfico al momento sin ejecutar la celda, también en 3D, con el eje Y (o z) fijo mientras cambia. Soltarlo es un solo paso de deshacer. Los deslizadores siguen a la vista con la celda plegada y el PDF indica los valores debajo del gráfico. Ver [Constantes con deslizador](/guia/graficos#constantes).
- **Convertir** desde el menú ⋯: **Convertir en cálculo** escribe el comando `plot` o `plot3d` equivalente, con las constantes sustituidas por su valor, y **Convertir en gráfico** pasa a formulario una celda de cálculo con un único `plot` o `plot3d`.
- El [formato .jaiden](/referencia/formato-jaiden#celdas-de-grafico) guarda las celdas de gráfico con su formulario, sus constantes (`plot.params`) y el comando equivalente en `source` para otros programas. Jaiden 0.7 las muestra de solo lectura y las conserva. En Markdown se exportan como bloque `jaiden-plot` y se vuelven a importar.
- El asistente lee, inserta y edita celdas de gráfico, ve sus constantes y las fija.
- La hoja de bienvenida y la chuleta de funciones presentan la celda de gráfico y las constantes.

### Corregido {.ignore-header}

- Hacer zoom en un gráfico de una función que oscila muy rápido, como `plot(sin(1/x), x)` cerca de 0, ya no congela Jaiden. Donde la curva oscila más rápido de lo que se puede dibujar, ves su envolvente (una banda rellena) con el aviso «Oscila más rápido de lo que se puede dibujar». Un fotograma de `sin(1/x)` a pantalla completa pasó de 108 ms a 7 ms. Ver [Funciones muy oscilantes](/guia/graficos#funciones-muy-oscilantes).
- El zoom y el desplazamiento se redibujan como mucho una vez por fotograma, y cada gráfico hace un solo muestreo a la vez. Mientras llega el nuevo sigues viendo la curva anterior.
- Con muchas muestras en los ajustes, el gráfico dejaba de actualizarse al hacer zoom porque pedía más puntos de los que el cálculo acepta. Ahora el número de muestras depende del ancho del gráfico en píxeles.
- Volver a ejecutar una celda con un `plot3d` visible ya no deja el gráfico 3D sin actualizar por un error interno.
- Los menús desplegables, como ⋯ de una celda, ya no se cierran solos cuando los abres justo después de desplazar la hoja.

### Interno {.ignore-header}

- Los gráficos 2D se dibujan en tiempo lineal: en cada columna de píxeles se conservan el primer punto, el más alto, el más bajo y el último, y solo se recorre el tramo visible de los datos.
- Un benchmark del muestreo de `sin(1/x)` en ventanas de zoom hacia 0 (mostró que el cuello de botella era el dibujo, no el muestreo).
- Especificación del formato y esquemas JSON al día con la celda de gráfico.

[Comparar en GitHub](https://github.com/beresiartejuan/jaiden/compare/v0.7.1...v0.8.0) · [Release 0.8.0](https://github.com/beresiartejuan/jaiden/releases/tag/v0.8.0)

</ReleaseNotes>

## 0.7.1 <Badge type="tip" text="15 dic 2026" /> {#_0-7-1}

Versión de mantenimiento: arregla el deshacer y varios detalles, y ordena el código por dentro.

- Ctrl+Z justo después de eliminar o mover una celda deshace esa acción.
- Las fechas y las carpetas de los archivos recientes se muestran igual en todas partes.
- La documentación coincide con la interfaz de la 0.7.0 y estrena esta página.

<ReleaseNotes version="0.7.1" date="15 de diciembre de 2026">

### Corregido {.ignore-header}

- Ctrl+Z justo después de eliminar (o insertar, mover, duplicar, convertir o aislar) una celda deshace esa acción aunque el cursor haya quedado en otra celda. El deshacer del editor tiene prioridad mientras tenga algo que deshacer, y después actúa el de la hoja.
- Las fechas relativas («hace 3 días», «ayer», «hace 2 semanas», o la fecha completa si es antigua) son iguales en la pantalla de inicio y en el diálogo de recuperación.
- Las carpetas de los archivos recientes se abrevian igual en el menú **Archivo** y en la pantalla de inicio (con «~» para tu carpeta personal), también con rutas que mezclan «/» y «\».
- Los nombres de archivo con separador final ya no dan títulos distintos según dónde se muestren.
- El título de la ventana ya no se actualiza con cada tecla mientras escribes el título de la hoja.
- En los menús contextuales de la pantalla de inicio, la flecha arriba sin nada enfocado va al último elemento, e Inicio y Fin funcionan.

### Cambiado {.ignore-header}

- La documentación se revisó para que coincida con la interfaz de la 0.7.0 (menús **Archivo** y **Más**, menú de acciones de la celda), con introducciones y enlaces entre páginas.
- Nueva página de Novedades y archivo `CHANGELOG.md`, enlazados desde la barra lateral y el pie de la web. README renovado.

### Interno {.ignore-header}

- La ventana principal se separó en módulos con pruebas propias: sesión de la hoja, ejecución de celdas, deshacer agrupado, flujos de archivo, recuperación, atajos, PDF y asistente. El comportamiento es el mismo.
- Código compartido para copiar o guardar gráficos como PNG y para abrir enlaces externos; fuera código muerto y una dependencia sin usar.
- Rust: pruebas que fijan el resultado bit a bit del muestreo de gráficos, de superficies y de la integración numérica, benchmarks opcionales y formato uniforme del código.
- Las compilaciones de desarrollo ocupan mucho menos disco.

[Comparar en GitHub](https://github.com/beresiartejuan/jaiden/compare/v0.7.0...v0.7.1) · [Release 0.7.1](https://github.com/beresiartejuan/jaiden/releases/tag/v0.7.1)

</ReleaseNotes>

## 0.7.0 <Badge type="tip" text="15 dic 2026" /> {#_0-7-0}

Rediseño de la interfaz: menos botones a la vista y los mismos comandos agrupados.

- Barra superior con los menús **Archivo** y **Más**.
- Cada celda tiene un menú ⋯ para convertir, aislar, duplicar y eliminar.
- Celdas aisladas, que no ven ni tocan las variables del resto de la hoja.
- Indicadores de carga al abrir, guardar y exportar.

<ReleaseNotes version="0.7.0" date="15 de diciembre de 2026">

### Añadido {.ignore-header}

- **Celdas aisladas**: una celda de cálculo puede correr en un contexto en blanco, sin ver ni modificar las variables de las demás. Llevan la insignia «Aislada», se guardan en el `.jaiden` y en Markdown (` ```nerdamer isolated `), y el asistente también las entiende. Ver [Celdas](/guia/celdas#celdas-aisladas).
- **Indicadores de carga** al abrir, guardar y exportar («Exportando PDF…»). Aparecen con un pequeño retraso para no parpadear en operaciones rápidas.
- **Ejecutar todo** muestra el progreso (n/m) junto a **Detener**.
- Un aviso con spinner mientras se prepara un gráfico 3D.

### Cambiado {.ignore-header}

- **Barra superior agrupada**: Inicio, el título de la hoja con un punto si hay cambios sin guardar, el menú **Archivo** (nueva, abrir, las 6 hojas recientes, guardar, guardar como y exportar a PDF o Markdown), **Guardar**, **Deshacer** y **Rehacer**, **Ejecutar todo**, **Asistente** y el menú **Más** (ajustes, tema, chuleta de funciones y hoja de bienvenida). Por debajo de 720 px, Deshacer y Rehacer pasan a **Más**. Ver [Hojas y exportación](/guia/hojas-y-exportacion#barra-superior).
- **Menús accesibles con teclado**: flechas, Inicio y Fin para moverse, y Esc cierra el menú y devuelve el foco al botón.
- **Celdas con menos ruido visual**: al pasar el cursor aparecen **Subir**, **Bajar** y el menú ⋯ con **Convertir**, **Aislar celda**, **Duplicar** y **Eliminar** (separado, en rojo). El margen izquierdo es más estrecho y el icono de texto y la duración solo se ven al pasar el cursor o con la celda seleccionada.
- Los mensajes de error usan la fuente de la interfaz, más fácil de leer cuando ocupan varias líneas.
- El asistente, los ajustes, la pantalla de inicio y los diálogos comparten el mismo estilo de botones. En el asistente, los permisos y el aviso de privacidad van en una sola franja y «Pensando…» se anima; en Inicio, las vistas previas pendientes muestran un esqueleto; los diálogos tienen cabecera y pie fijos y solo se desplaza el contenido.
- Al arrancar, la barra muestra la marca Jaiden en lugar de los controles de una hoja vacía.
- La columna de la hoja es algo más ancha en pantallas grandes y tiene menos margen en las estrechas.

### Corregido {.ignore-header}

- Una celda vacía ya no deja debajo una franja de salida vacía con «<1 ms».
- En ventanas estrechas, la barra superior ya no se superpone al título.
- El texto atenuado tiene contraste suficiente (AA) en ambos temas.

### Eliminado {.ignore-header}

- El botón **Ayuda** como menú aparte: la chuleta de funciones y la hoja de bienvenida están en **Más**.

[Comparar en GitHub](https://github.com/beresiartejuan/jaiden/compare/v0.6.0...v0.7.0) · [Release 0.7.0](https://github.com/beresiartejuan/jaiden/releases/tag/v0.7.0)

</ReleaseNotes>

## 0.6.0 <Badge type="tip" text="14 dic 2026" /> {#_0-6-0}

El asistente de IA pasa de sugerir a actuar sobre la hoja, con los permisos que tú decides.

- El asistente inserta, edita, borra y ejecuta celdas, y consulta páginas web.
- Pantalla de inicio con hojas recientes, fijadas y grupos.
- Chuleta de funciones con ejemplos y buscador.
- El PDF sigue el tema oscuro de la aplicación.

<ReleaseNotes version="0.6.0" date="14 de diciembre de 2026">

### Añadido {.ignore-header}

- **Asistente con herramientas**: puede leer, insertar, editar, borrar y ejecutar celdas, evaluar una expresión sin tocar la hoja y consultar páginas web, con servicios compatibles con OpenAI y con Anthropic. Encadena hasta 8 rondas de herramientas por respuesta y puedes cancelarlo. Ver [Asistente de IA](/guia/asistente).
- **Permisos**: para cada herramienta eliges permitir, preguntar o bloquear. Cuando pregunta, el chat muestra una tarjeta para aprobar. Cada perfil de conexión tiene el ajuste «Usar herramientas»; sin él, el asistente funciona como antes.
- **Pantalla de inicio**: hojas recientes con vista previa (hasta 30), hojas fijadas y grupos para reunir hojas de distintas carpetas. Se abre con el botón Inicio o Ctrl+Shift+H, y la hoja abierta sigue en memoria. Ver [Pantalla de inicio](/guia/inicio).
- **Chuleta de funciones** con ejemplos comprobados y buscador.

### Cambiado {.ignore-header}

- El PDF sigue el tema oscuro de la aplicación, gráficos y fondo de página incluidos.
- La hoja de bienvenida ya no muestra los archivos recientes, que ahora están en la pantalla de inicio.

[Comparar en GitHub](https://github.com/beresiartejuan/jaiden/compare/v0.5.0...v0.6.0) · [Release 0.6.0](https://github.com/beresiartejuan/jaiden/releases/tag/v0.6.0)

</ReleaseNotes>

## 0.5.0 <Badge type="tip" text="14 dic 2026" /> {#_0-5-0}

El formato `.jaiden` queda estable y las hojas se abren con doble clic.

- Formato `.jaiden` 2, con especificación pública.
- En Linux, un doble clic en un `.jaiden` lo abre en Jaiden.
- La documentación se reorganizó en una sola sección.

<ReleaseNotes version="0.5.0" date="14 de diciembre de 2026">

### Añadido {.ignore-header}

- **Formato `.jaiden` 2**, con especificación y esquema JSON públicos. Las hojas ocupan menos: sin identificadores de celda y solo con los ajustes que difieren del valor por defecto. Las claves y los tipos de celda que Jaiden no conoce se conservan; esas celdas se muestran de solo lectura y en Markdown salen como un comentario HTML. Las hojas comprimidas dan siempre los mismos bytes para el mismo contenido, y Jaiden lee también las que empiezan con una marca BOM. Ver [Formato .jaiden](/referencia/formato-jaiden).
- **Asociación de archivos** en Linux: los paquetes registran el tipo `.jaiden`, así que un doble clic abre la hoja en Jaiden, igual que pasarle la ruta al arrancar.

### Cambiado {.ignore-header}

- La web tiene un único acceso a la documentación, con página índice y barra lateral unificada. «Aprende Nerdamer» pasa a formar parte de la guía de uso; sus direcciones antiguas redirigen a las nuevas.

### Interno {.ignore-header}

- Hojas de ejemplo de las versiones 1 y 2 y pruebas de conformidad con la especificación.

[Comparar en GitHub](https://github.com/beresiartejuan/jaiden/compare/v0.3.0...v0.5.0) · [Release 0.5.0](https://github.com/beresiartejuan/jaiden/releases/tag/v0.5.0)

</ReleaseNotes>

## 0.3.0 <Badge type="tip" text="14 dic 2026" /> {#_0-3-0}

Llegan los gráficos 3D, y el cálculo deja de congelar la ventana. No hubo versión 0.4.0: después de esta vino la 0.5.0.

- Superficies 3D con `plot3d`.
- El cálculo corre en segundo plano y se puede detener.
- Errores en español.
- Autoguardado, deshacer y rehacer, y archivos recientes.

<ReleaseNotes version="0.3.0" date="14 de diciembre de 2026">

### Añadido {.ignore-header}

- **Gráficos 3D** con `plot3d(expr, x, y)` o `plot3d(expr, x, xmin, xmax, y, ymin, ymax)`: superficies `z = f(x, y)` coloreadas por altura, con malla opcional y ejes con etiquetas, que puedes girar, acercar y desplazar. Se exportan a PNG, Markdown y PDF. Ver [Gráficos 3D](/guia/graficos#graficos-3d).
- **Cálculo en segundo plano**: la ventana ya no se congela mientras Nerdamer calcula. El botón **Detener** aparece en la celda en ejecución y en la barra, con un aviso a los 5 segundos; detener descarta lo pendiente y marca las salidas como desactualizadas.
- **Errores en español** y una nota cuando un límite, una integral, una suma o un `solve` quedan sin evaluar.
- Ajuste **[Nombres protegidos](/guia/ajustes#nombres-protegidos)**: evita asignar por error un nombre de función de Nerdamer, una letra suelta o los nombres de tu propia lista.
- **Autoguardado y recuperación**: cada 5 segundos se guarda una copia, y si Jaiden se cierra de golpe te ofrece recuperarla al arrancar.
- **Deshacer y rehacer** en la hoja, con un aviso para deshacer al eliminar una celda.
- **Abrir reciente**, con los archivos que ya no existen atenuados.
- **Hoja de bienvenida**: un tutorial que se abre en el primer arranque.
- Hojas comprimidas con gzip (Jaiden detecta solo si una hoja está comprimida) y, como opción, llaves del asistente en un archivo local o en la variable `JAIDEN_AI_KEY`.

### Cambiado {.ignore-header}

- Más rendimiento en hojas largas: solo los gráficos 3D cercanos a la vista están activos (como mucho 6) y el resto muestra una imagen con «Haz clic para activar»; los editores se cargan al usarlos.
- La configuración de la aplicación lleva versión: se migra sola, valida cada campo y, si un archivo está dañado, lo recupera con un aviso y guarda una copia.
- El tema, la compresión y los valores por defecto de las hojas nuevas pasan a ser ajustes de la aplicación.
- El límite de memoria por defecto es de 1 GB.
- El asistente te trata de tú.
- Esta web suma el tutorial «Aprende Nerdamer» y las versiones para IA (`llms.txt` y `llms-full.txt`).

### Corregido {.ignore-header}

- El autocompletado ofrecía `solveSystem`, que no existe en Nerdamer; ahora ofrece `solveEquations`.

### Interno {.ignore-header}

- Banco de pruebas de rendimiento con Chromium sin interfaz.

[Comparar en GitHub](https://github.com/beresiartejuan/jaiden/compare/v0.2.0...v0.3.0) · [Release 0.3.0](https://github.com/beresiartejuan/jaiden/releases/tag/v0.3.0)

</ReleaseNotes>

## 0.2.0 <Badge type="tip" text="14 dic 2026" /> {#_0-2-0}

Llega el asistente de IA, un chat al lado de la hoja.

- Asistente compatible con servicios tipo OpenAI y Anthropic, también locales.
- Zoom vertical en los gráficos.
- Al crear o abrir una hoja con cambios sin guardar, puedes guardar, descartar o cancelar.

<ReleaseNotes version="0.2.0" date="14 de diciembre de 2026">

### Añadido {.ignore-header}

- **Asistente de IA**: un panel lateral de chat (Ctrl+Shift+A) que responde a partir de tu hoja. Se conecta a servicios compatibles con OpenAI o con Anthropic y trae plantillas para OpenRouter, OpenAI, Anthropic, Ollama, LM Studio, DeepSeek, Groq, Mistral, Gemini, Kimi y GLM. Las llaves se guardan en el llavero del sistema. En esta versión el asistente no ejecuta nada: propone bloques que insertas con un clic. Ver [Conectar un servicio de IA](/guia/asistente-configuracion).
- **Zoom vertical** en los gráficos: Mayús+rueda acerca en Y y Ctrl+rueda (o pellizcar) en ambos ejes. Arrastrar en vertical fija el eje Y, y el botón «Y auto» vuelve al ajuste automático. El PNG, la copia y la impresión respetan el rango elegido.
- **Diálogo de tres opciones** (Guardar, No guardar, Cancelar) al crear o abrir una hoja, cerrar la ventana o reiniciar con cambios sin guardar.
- Esta web estrena portada con una superficie 3D animada y descargas por distribución y arquitectura, y la página [Descargar](/guia/descargar).

### Interno {.ignore-header}

- El flujo de publicación le indica a `gh` el repositorio, que no encontraba al crear la release.

[Comparar en GitHub](https://github.com/beresiartejuan/jaiden/compare/v0.1.0...v0.2.0) · [Release 0.2.0](https://github.com/beresiartejuan/jaiden/releases/tag/v0.2.0)

</ReleaseNotes>

## 0.1.0 <Badge type="tip" text="14 dic 2026" /> {#_0-1-0}

Primera versión pública.

- Cuaderno de escritorio con celdas de cálculo y de texto sobre Nerdamer.
- Gráficos 2D e integración numérica calculados en Rust.
- Hojas `.jaiden` y exportación a Markdown y PDF.
- Paquetes para Linux, con licencia GPL-3.0-or-later.

<ReleaseNotes version="0.1.0" date="14 de diciembre de 2026">

### Añadido {.ignore-header}

- Celdas de texto en Markdown, con LaTeX, y celdas de cálculo sobre Nerdamer 2.1: derivadas, integrales, `solve`, definición de funciones con `f(x) = ...`, `plot` y `nintegrate`.
- Gráficos 2D con muestreo adaptativo y detección de discontinuidades, e integración numérica Gauss-Kronrod con límites infinitos, calculados en Rust.
- Hojas `.jaiden`, importación y exportación a Markdown (con los gráficos en PNG) y exportación a PDF, que funciona también con el sistema en otro idioma que el inglés.
- Unidad imaginaria configurable, límite de memoria y confirmación al cerrar con cambios sin guardar.
- Paquetes `.deb`, `.rpm`, AppImage y Arch (`jaiden-bin`) para x86_64 y aarch64, con sumas SHA-256.
- Esta web de documentación.
- Licencia GPL-3.0-or-later.

[Release 0.1.0](https://github.com/beresiartejuan/jaiden/releases/tag/v0.1.0)

</ReleaseNotes>
