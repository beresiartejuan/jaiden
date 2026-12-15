# Celdas

Una hoja de Jaiden es una lista de **celdas**. En esta página verás los tres tipos, cómo se ejecutan, cómo comparten estado y qué puedes hacer con cada una.

| Tipo | Para qué sirve | Se ejecuta |
| --- | --- | --- |
| **Cálculo** (`math`) | Expresiones, definiciones, gráficos e integrales numéricas | Sí |
| **Texto** (`markdown`) | Títulos, explicaciones y fórmulas en LaTeX | No: se renderiza |
| **Gráfico** (`plot`) | Gráficos 2D y 3D con un formulario, sin escribir `plot(...)` | Sí: se redibuja solo |

Para agregar una celda, pasa el cursor entre dos celdas: aparecen los botones **+ Cálculo**, **+ Texto** y **+ Gráfico**. Para pasar una celda de cálculo a texto (o al revés), abre su menú ⋯ y elige **Convertir en texto** o **Convertir en cálculo**; al convertir en texto se descarta el resultado calculado. Una celda de gráfico se convierte en cálculo con su comando `plot(...)`, y una celda de cálculo con un único `plot` o `plot3d` se puede **Convertir en gráfico**.

## Celdas de cálculo

El código se escribe en un editor con resaltado de sintaxis y **autocompletado** de funciones, constantes y de las variables y funciones que ya definiste. Cada línea no vacía es una instrucción; mira la [sintaxis](/guia/sintaxis).

A la izquierda de cada celda hay un contador `[n]` con el orden de ejecución, y un botón de ejecutar. Si editas una celda después de ejecutarla, su resultado se ve atenuado (desactualizado) hasta que la vuelvas a ejecutar.

Debajo del código aparece la salida, con el tiempo que tardó. Un error en una línea **no detiene** las siguientes: se muestra el mensaje en rojo con el número de línea y la celda sigue.

### Orden de ejecución y estado compartido

Las celdas **comparten estado**: las variables y funciones que defines en una están disponibles en todas las que se ejecuten después.

```text
# Celda 1
a = 3
g(t) = a*t^2
```

```text
# Celda 2 (usa a y g de la celda 1)
g(2)
```

Algunos detalles importantes:

- El estado vive en el motor, no en la posición de la celda. Si ejecutas una celda suelta, usa lo que haya definido hasta ese momento.
- Los resultados no se guardan en el archivo. Al **abrir** una hoja, Jaiden la ejecuta entera, en orden, para recalcularlos.
- **Ejecutar todo** (<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Enter</kbd>) **reinicia** el estado del motor y ejecuta todas las celdas de cálculo de arriba abajo. Úsalo si dudas de qué quedó definido.
- Si cambias la [unidad imaginaria](/guia/ajustes#unidad-imaginaria), vuelve a ejecutar para que se aplique al código ya escrito.

### Celdas aisladas

Si quieres probar algo sin tocar el resto de la hoja, marca la celda como **aislada** (menú ⋯ de la celda → **Aislar celda**; para revertirlo, **Dejar de aislar**). Una celda aislada corre en un contexto **totalmente en blanco**:

- No ve las variables ni funciones de las demás celdas (solo las constantes y funciones de Nerdamer).
- Lo que define dentro no sale: las celdas siguientes no lo ven y ejecutarla nunca cambia sus resultados.
- Sus propias líneas sí se ven entre sí: `a = 2` y luego `a^2` da 4, aunque `a` valga otra cosa en otra celda.

Las celdas aisladas llevan una insignia «Aislada» y un borde discontinuo. Se guardan en el archivo y el asistente sabe cuáles son.

## Celdas de texto (Markdown)

Escriben [Markdown](https://commonmark.org) con extensiones de GitHub (tablas, listas de tareas, etc.). Doble clic para editar; **Esc** o <kbd>Ctrl</kbd>+<kbd>Enter</kbd> para renderizar, <kbd>Shift</kbd>+<kbd>Enter</kbd> para renderizar y pasar a la celda siguiente (si es la última, crea una celda de cálculo).

Algunas cosas a tener en cuenta:

- El HTML crudo se **escapa** (se muestra como texto), porque una hoja puede venir de terceros.
- Los enlaces `http(s)` se abren en tu navegador.

### LaTeX en el texto

Usa `$...$` para fórmulas en línea y `$$...$$` para fórmulas en bloque. Se renderizan con KaTeX.

```markdown
La derivada de $x^2$ es $2x$, y

$$\int_0^1 x^2\,dx = \frac{1}{3}$$
```

Para que `$` se interprete como dinero y no como fórmula, escápalo con una barra: `\$5`. Un `$` seguido de un dígito justo después del cierre (como en `$a$5`) tampoco se toma como fórmula.

El código dentro de bloques o de comillas invertidas no se interpreta como matemáticas.

## Celdas de gráfico

Un formulario para dibujar funciones: eliges 2D o 3D, escribes una o varias funciones (con su color y una leyenda opcional), la variable y el rango, y el gráfico se actualiza solo. Usan las funciones y variables de las celdas anteriores, como una celda de cálculo, y participan en **Ejecutar todo**. Los controles se pliegan con **Ocultar controles** para ver solo el gráfico. Todos los detalles están en [Gráficos → Celda de gráfico](/guia/graficos#celda-de-grafico).

## Operaciones sobre celdas

Al pasar el cursor por una celda aparece una barra pequeña con **Subir**, **Bajar** y el menú ⋯ (**Acciones de la celda**). El menú ofrece:

- **Convertir en texto** / **Convertir en cálculo** / **Convertir en gráfico** (este último, solo en una celda de cálculo con un único `plot` o `plot3d`).
- **Aislar celda** / **Dejar de aislar** (solo celdas de cálculo).
- **Duplicar**.
- **Eliminar**.

## Atajos

| Dónde | Atajo | Acción |
| --- | --- | --- |
| Celda de cálculo | <kbd>Shift</kbd>+<kbd>Enter</kbd> | Ejecuta y pasa a la siguiente (crea una nueva si era la última) |
| Celda de cálculo | <kbd>Ctrl</kbd>+<kbd>Enter</kbd> | Ejecuta y permanece en la celda |
| Celda de cálculo | <kbd>Alt</kbd>+<kbd>Enter</kbd> | Ejecuta e inserta una celda de cálculo debajo |
| Celda de cálculo | <kbd>Esc</kbd> | Sale del editor y deja la celda seleccionada |
| Celda de texto | Doble clic | Editar |
| Celda de texto | <kbd>Esc</kbd> / <kbd>Ctrl</kbd>+<kbd>Enter</kbd> | Renderizar |
| Celda de texto | <kbd>Shift</kbd>+<kbd>Enter</kbd> | Renderizar y pasar a la siguiente |
| Celda de gráfico | <kbd>Enter</kbd> / <kbd>Ctrl</kbd>+<kbd>Enter</kbd> | Dibujar ya (sin esperar a la actualización automática) |
| Celda de gráfico | <kbd>Esc</kbd> | Sale del formulario y deja la celda seleccionada |
| Toda la hoja | <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Enter</kbd> | Ejecutar todo |

En macOS, <kbd>Ctrl</kbd> se reemplaza por <kbd>⌘</kbd> en los atajos de archivo y de ejecución. La tabla completa, con los atajos de archivo, está en [Atajos de teclado](/referencia/atajos).

::: tip Ejecución automática
Si activas **Ejecución automática** en los [ajustes](/guia/ajustes), una celda con cambios se ejecuta sola al perder el foco.
:::

## Siguiente paso

- Qué escribir en una celda de cálculo: [Sintaxis](/guia/sintaxis).
- Todos los atajos: [Atajos de teclado](/referencia/atajos).
- Guardar y exportar la hoja: [Hojas y exportación](/guia/hojas-y-exportacion).
