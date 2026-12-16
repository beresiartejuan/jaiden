---
description: Qué cambió en cada versión de Jaiden, de la más reciente a la más antigua.
---

# Novedades

Aquí tienes los cambios de cada versión de Jaiden, escritos desde el punto de vista de quien lo usa. La más reciente va primero. La lista completa de cambios técnicos está en el [historial del repositorio](https://github.com/beresiartejuan/jaiden/commits/main).

## 0.9.1

Jaiden cubre varios huecos de Nerdamer, su motor de cálculo. Cuando Nerdamer da un resultado correcto, nada cambia; los añadidos actúan cuando falla o no tiene la función, y todo valor numérico se marca con ≈.

Añadido:

- **Autovalores y autovectores**: `charpoly(M)`, `eigenvalues(M)` y `eigenvectors(M)`, exactos cuando se puede y aproximados si no. Ver [Matrices y complejos](/guia/matrices-y-complejos).
- **Inecuaciones** de una variable: `solve(x^2 - 4 > 0, x)` da `x < -2 ∨ x > 2`. También funcionan sin `solve`, con fracciones, cadenas como `-1 < 2*x + 1 <= 5` y valores absolutos.
- **Integrales definidas exactas**: `defint(sin(x)^2, x, 0, 2*pi)` da `pi`, y las integrales con extremos infinitos se calculan.
- **Sumas infinitas** que Nerdamer no resuelve, como `sum(1/k^2, k, 1, Infinity)`, se estiman cuando convergen.
- **Alias**: `re`, `im`, `conj`, `ln`, `log2`, `sen`, `deg2rad` y `rad2deg`.

Corregido:

- Escribir una función que no existe daba un resultado falso sin aviso (`re(3+4*i)` se convertía en una multiplicación). Ahora da un error con una sugerencia («¿Quisiste decir…?»).
- `defint(1/x, x, -1, 1)` daba 0; ahora avisa de que la integral no converge.
- Los límites se comprueban numéricamente: si el resultado no cuadra, ves la estimación con ≈ en lugar de un valor incorrecto.
- `nintegrate` y los rangos de `plot` aceptan fracciones como `1/2`.
- La hoja de bienvenida indica el menú correcto y los permisos reales del asistente.

## 0.9.0

Añadido:

- **Actualizaciones dentro de la app**: Jaiden te avisa cuando hay una versión nueva, al iniciar (como mucho una vez al día y sin interrumpir) o cuando eliges **Más → Buscar actualizaciones**. Con el AppImage, **Actualizar** la descarga, comprueba su firma y la instala; luego **Reiniciar ahora**, ofreciéndote antes guardar la hoja. Con apt, el aviso te da el comando para copiar; con otros paquetes, el enlace de descarga. Se desactiva en [Ajustes → Actualizaciones](/guia/ajustes#actualizaciones). Ver [Descargar → Actualizaciones](/guia/descargar#actualizaciones).
- **Repositorio APT** para Debian, Ubuntu y derivadas: lo añades una vez y Jaiden se instala con `sudo apt install jaiden` y se actualiza con el resto del sistema. Ver [Instalar con apt](/guia/descargar#instalar-con-apt-debian-ubuntu).
- **Acerca de Jaiden** (menú **Más**): la versión, cómo está instalado, enlaces a esta web y a las novedades, **Informar un problema** con la versión y el sistema ya rellenados, y la licencia.

## 0.8.2

Corregido:

- **Ctrl+Z tras una acción sobre una celda**: justo después de eliminar, insertar, mover, duplicar o convertir una celda (o cambiar su aislamiento), Ctrl+Z deshace esa acción aunque el cursor haya quedado en otra celda en la que escribiste antes; antes deshacía el texto de esa celda. Igual con rehacer. En cuanto escribes, Ctrl+Z vuelve a deshacer tu texto.
- **Números de ejecución**: ahora empiezan en [1]. Las celdas vacías ya no gastan un número al abrir o crear una hoja (no muestran ninguno).

## 0.8.1

- **Logo oficial** del cuervo en la aplicación, la web y los iconos.
- **Color de acento unificado** con el morado de la marca (antes era índigo) en la aplicación y en esta web, en tema claro y oscuro.

## 0.8.0

Novedades:

- **Celda de gráfico**: un tercer tipo de celda, con el botón **+ Gráfico**, para dibujar funciones 2D o superficies 3D desde un formulario, sin escribir `plot(...)`. Escribes una o varias funciones (cada una con su color y una leyenda opcional), la variable y el rango —que aceptan `pi`, `-2*pi` o variables definidas más arriba—, y si quieres fijas el eje Y. El gráfico se actualiza solo y cada campo te avisa si algo no es válido. Usa las funciones de las celdas anteriores, como una celda de cálculo, y los controles se pliegan para ver solo el gráfico. Ver [Celda de gráfico](/guia/graficos#celda-de-grafico).
- Desde el menú ⋯ conviertes una celda de gráfico en su comando `plot(...)` y una celda de cálculo con un solo `plot` o `plot3d` en celda de gráfico.
- El [formato .jaiden](/referencia/formato-jaiden#celdas-de-grafico) guarda el formulario junto con el comando equivalente; Jaiden 0.7 muestra estas celdas de solo lectura y no las pierde. Al exportar a Markdown van como bloque `jaiden-plot` y se vuelven a importar.
- El asistente también lee, inserta y edita celdas de gráfico.
- **Constantes con deslizador** en la celda de gráfico: una letra que la hoja no define, como `a` en `a*sin(x)`, se vuelve una constante con su deslizador. Al moverlo el gráfico cambia al momento (también en 3D), ▶ la anima de un extremo al otro y ⚙ cambia su rango y su paso. Los deslizadores siguen a la vista con la celda plegada, soltar uno es un solo paso de deshacer, y el PDF indica los valores debajo del gráfico. **Convertir en cálculo** escribe el comando con los valores. Ver [Constantes con deslizador](/guia/graficos#constantes).

Correcciones:

- Volver a ejecutar una celda con un `plot3d` visible ya no deja el gráfico 3D sin actualizar por un error interno.
- El menú ⋯ de una celda (y los demás menús) ya no se cierra solo cuando lo abres justo después de desplazar la hoja.
- Hacer zoom en un gráfico de una función que oscila muy rápido, como `plot(sin(1/x), x)` cerca de 0, ya no congela Jaiden. Donde la curva oscila más rápido de lo que se puede dibujar, ves su envolvente, una banda rellena, con un aviso. Ver [Funciones muy oscilantes](/guia/graficos#funciones-muy-oscilantes).

## 0.7.1

Mejoras internas de código y documentación. La documentación se revisó entera para que coincida con la interfaz de la 0.7.0 y se añadió esta página.

Correcciones:

- Ctrl+Z justo después de eliminar (o insertar, mover, duplicar, convertir o aislar) una celda deshace esa acción aunque el cursor haya quedado en otra celda: el deshacer del editor gana mientras tenga algo que deshacer, y después actúa el de la hoja.
- Las fechas relativas («hace 3 días», «ayer», «hace 2 semanas», o la fecha completa si es antigua) son iguales en la pantalla de inicio y en el diálogo de recuperación.
- Las carpetas de los archivos recientes se abrevian igual en el menú Archivo y en la pantalla de inicio (con «~» para tu carpeta personal), también con rutas que mezclan «/» y «\».
- Los nombres de archivo con separador final ya no dan títulos distintos según dónde se muestren.
- El título de la ventana ya no se actualiza con cada tecla al escribir el título de la hoja.
- En los menús contextuales de la pantalla de inicio, la flecha arriba sin nada enfocado va al último elemento, y se añaden Inicio y Fin.

## 0.7.0

Rediseño de la interfaz.

- **Barra superior agrupada**: Inicio, título de la hoja con un punto de cambios sin guardar, menú **Archivo** (nueva, abrir, las 6 hojas recientes, guardar, guardar como y exportar a PDF o Markdown), **Guardar**, **Deshacer** y **Rehacer**, **Ejecutar todo**, **Asistente** y el menú **Más** (ajustes, tema, chuleta de funciones y hoja de bienvenida). Ver [Hojas y exportación](/guia/hojas-y-exportacion#barra-superior).
- **Menús accesibles** con teclado y nombres que se ocultan en ventanas estrechas; por debajo de 720 px, Deshacer y Rehacer pasan a **Más**.
- **Celdas con menos ruido visual**: al pasar el cursor aparecen **Subir**, **Bajar** y un menú ⋯ con **Convertir**, **Aislar celda**, **Duplicar** y **Eliminar**.
- **Celdas aisladas**: una celda de cálculo puede correr en un contexto en blanco, sin ver ni modificar las variables de las demás. Se marcan con la insignia «Aislada». Ver [Celdas](/guia/celdas#celdas-aisladas).
- **Indicadores de carga** al abrir, guardar y exportar («Exportando PDF…»).
- El **Asistente**, los **ajustes**, la **pantalla de inicio** y los diálogos comparten el mismo estilo visual.
- Al arrancar, la barra muestra la marca Jaiden en lugar de los controles de una hoja vacía.
- El menú **Ayuda** desaparece como botón aparte: la **Chuleta de funciones** y la **Hoja de bienvenida** están ahora en **Más**.

## 0.6.0

- **Asistente con herramientas**: puede insertar, editar, borrar y ejecutar celdas, evaluar expresiones y consultar páginas web, con **permisos** que decides tú (permitir, preguntar o bloquear cada herramienta). Ver [Asistente de IA](/guia/asistente).
- **Pantalla de inicio**: hojas recientes con vista previa, hojas fijadas y grupos para reunir hojas de distintas carpetas. Ver [Pantalla de inicio](/guia/inicio).
- **Chuleta de funciones** con ejemplos verificados y buscador.
- **PDF en modo oscuro**: el PDF sigue el tema de la aplicación.

## 0.5.0

- **Formato `.jaiden` 2**: especificación estable, hojas más pequeñas y asociación de archivos para abrirlas con doble clic en Linux. Ver [Formato .jaiden](/referencia/formato-jaiden).
- «Aprende Nerdamer» pasa a formar parte de la guía de uso.
- La web tiene un único acceso a la documentación, con índice y barra lateral unificada.

## 0.3.0

(No hubo versión 0.4.0.)

- **El cálculo ya no congela la ventana**: corre en segundo plano y puedes **detenerlo** en cualquier momento.
- **Errores en español** y notas cuando un resultado no se pudo evaluar del todo.
- Ajuste **Nombres protegidos**, para evitar que un nombre de función de Nerdamer o una letra suelta se confundan con tus variables.
- **Autoguardado y recuperación** de hojas, **deshacer y rehacer** en la hoja, **archivos recientes** y **hoja de bienvenida**.
- Más fluidez en hojas largas y gráficos 3D.
- Ajustes de la aplicación estables, hojas comprimidas con gzip y llaves del asistente en archivo local como opción.

## 0.2.0

- **Gráficos 3D** con `plot3d`: superficies `z = f(x, y)` que puedes girar.
- **Asistente de IA**: un chat lateral que lee tu hoja, compatible con servicios tipo OpenAI y Anthropic. Ver [Conectar un servicio de IA](/guia/asistente-configuracion).
- **Zoom vertical** en los gráficos.
- Diálogo de tres opciones (guardar, no guardar, cancelar) al crear o abrir una hoja con cambios.
- Nueva portada de la web con descargas.

## 0.1.0

Primera versión pública.

- Cuaderno de escritorio con celdas de cálculo y de texto sobre **Nerdamer**.
- **Gráficos 2D** y **integración numérica** calculados en Rust.
- Hojas `.jaiden`, exportación a **Markdown** y **PDF**.
- Paquetes para Linux (`.deb`, `.rpm`, AppImage y Arch).
- Licencia GPL-3.0-or-later.
