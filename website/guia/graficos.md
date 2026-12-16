---
description: Cómo graficar funciones 2D con plot, superficies 3D con plot3d y celdas de gráfico con deslizadores para constantes, y cómo guardar el resultado como imagen.
---

# Gráficos

Hay dos maneras de graficar: escribir `plot` (2D) o `plot3d` (3D) en una celda de cálculo, o rellenar una [celda de gráfico](#celda-de-grafico). Rust calcula los puntos (con refinamiento adaptativo en 2D y una malla fija en 3D) y el navegador integrado los dibuja: un `canvas` en 2D y three.js en 3D.

## Dibujar funciones en 2D {#graficos-2d}

`plot` dibuja la función en la salida de la celda, con una leyenda que escribe cada función en notación matemática.

```nerdamer
plot(x^2, x, -3, 3)
```

Para dibujar varias funciones a la vez, cada una con su color:

```nerdamer
plot(sin(x), cos(x), x, -pi, pi)
```

### Sintaxis

```text
plot(expr1, expr2, ..., variable, xMin, xMax)
```

```text
f(x) = x^3 - 3*x
plot(f(x), diff(f(x), x), x, -3, 3)
```

Este gráfico muestra $f$ y su derivada, para ver dónde crece y decrece.

- Cada expresión tiene su color y aparece en la leyenda.
- Los límites pueden ser expresiones numéricas, como `-pi` o `2*pi`.
- `variable`, `xMin` y `xMax` van al final. Si omites el rango, se usa el de los [ajustes](/guia/ajustes#graficos) (por defecto $[-10, 10]$); si omites la variable, es `x`.
- Las funciones definidas con `f(x) = ...` se expanden antes de muestrear, así que `f(x)` funciona dentro de `plot`.
- Otras variables que aparezcan (por ejemplo `a` en `a*sin(x)`) deben tener un valor numérico ya asignado, como `a = 2` en una línea anterior. Si prefieres moverlas con un deslizador, usa una [celda de gráfico](#constantes).
- Si una variable tiene el mismo nombre que la de graficación (por ejemplo, definiste `x = 3`), `plot(x^2, x)` igual grafica en función de `x`: el valor asignado se ignora solo para esa instrucción.

Con la variable asignada:

```nerdamer
a = 2
plot(a*sin(x), x, -pi, pi)
```

Ver todas las formas en la [sintaxis](/guia/sintaxis#plot).

### Interacción

| Gesto | Efecto |
| --- | --- |
| Rueda del mouse | Zoom horizontal (eje X), centrado en el puntero |
| Mayús + rueda | Zoom vertical (eje Y), centrado en el puntero |
| Ctrl + rueda (o pellizco en el touchpad) | Zoom en ambos ejes |
| Arrastrar | Mover la vista (en vertical, pasa el eje Y a modo manual) |
| Doble clic | Restablecer la vista inicial (X original e Y automático) |
| Botón «Y auto» | Vuelve a ajustar el eje Y automáticamente a los datos visibles |
| Pasar el puntero | Muestra la posición y los valores de las curvas |
| Botón «Restablecer vista» | Igual que el doble clic |

Al hacer zoom o mover, Jaiden **vuelve a muestrear** las curvas en Rust sobre el nuevo rango (con un margen del 25 % a cada lado), así que obtienes detalle real y no una imagen ampliada. El zoom o desplazamiento solo en el eje Y no vuelve a muestrear: redibuja con los puntos que ya hay. El nuevo muestreo ocurre unos instantes después de dejar de mover (con *debounce*).

### Discontinuidades y dominios

El muestreador de Rust detecta puntos donde la función no está definida o no es finita (`1/x` en $0$, `tan(x)` en $\pi/2$, `log(x)` para $x \le 0$, `sqrt` de negativos…). En esos puntos **corta la línea** en lugar de unir los lados con un trazo falso, y refina los bordes del dominio para que la curva llegue hasta donde existe.

```text
plot(1/x, tan(x), x, -5, 5)
```

### Funciones muy oscilantes {#funciones-muy-oscilantes}

Algunas funciones oscilan cada vez más rápido, como $\sin(1/x)$ cerca de $0$, donde hay infinitas oscilaciones. Una pantalla no puede dibujarlas una por una, porque varias caen en el mismo píxel.

```nerdamer
plot(sin(1/x), x, -1, 1)
```

Donde pasa eso, Jaiden dibuja la **envolvente**: una banda rellena entre el valor más bajo y el más alto que toma la curva en cada columna de píxeles. Si la banda ocupa una parte apreciable del gráfico, arriba a la derecha aparece el aviso «Oscila más rápido de lo que se puede dibujar: se muestra la envolvente». Al acercarte con la rueda, las oscilaciones que ya caben en la pantalla vuelven a verse como una línea.

El zoom sigue siendo fluido con estas funciones: el gráfico se redibuja como mucho una vez por fotograma, y el nuevo muestreo se pide al dejar de mover, con un número de muestras acotado por el ancho del gráfico en píxeles. Mientras llega, se sigue viendo la curva anterior. El acercamiento tiene un límite: la ventana no puede ser más estrecha que una billonésima parte ($10^{-12}$) del valor de $x$ (o de 1, cerca de $0$), porque por debajo de eso los números de coma flotante ya no distinguen los puntos.

## Dibujar una superficie en 3D {#graficos-3d}

```text
plot3d(expr1, expr2, ..., x, xmin, xmax, y, ymin, ymax)
plot3d(expr1, expr2, ..., x, y)
```

`plot3d` dibuja la superficie $z = f(x, y)$ para cada expresión, sobre el rectángulo que defines con `x` e `y`:

```text
plot3d(x^2 + y^2, x, -2, 2, y, -2, 2)
```

Verás un cuenco: $z$ crece al alejarte del centro.

- **Varias superficies**: sepáralas con comas (`plot3d(x^2 + y^2, x*y, x, -2, 2, y, -2, 2)`). Cada una tiene su color y aparece en la leyenda.
- **Forma corta**: `plot3d(sin(x)*cos(y), x, y)` usa el rango por defecto de los [ajustes](/guia/ajustes#graficos) (X mínimo y X máximo, por defecto de -10 a 10) en **los dos ejes**.
- Las dos variables deben ser distintas. Otras variables (como `a` en `a*x*y`) necesitan un valor numérico, igual que en `plot`. También puedes usar funciones tuyas de dos variables, como `f(x, y) = x^2 - y^2`.

Ver todas las formas en la [sintaxis](/guia/sintaxis#plot3d).

### Cómo se dibuja

- **Malla**: Rust calcula la función en una cuadrícula de **80 × 80** puntos por superficie. Ese número es fijo; el ajuste de muestras de los gráficos 2D no afecta a las superficies.
- **Color**: con una sola superficie, el color va de un tono en los valores bajos a otro en los altos, según $z$. Con varias, cada superficie tiene un color sólido, el mismo que su punto en la leyenda.
- **Huecos**: donde la función no está definida o no es finita (por ejemplo, la raíz de un número negativo), la superficie tiene un **agujero**. Así `plot3d(sqrt(4 - x^2 - y^2), x, -3, 3, y, -3, 3)` muestra una cúpula sin borde en la zona donde el radicando es negativo.
- **Recorte de picos**: si una función tiene valores enormes cerca de una asíntota (como `1/(x^2 + y^2)` junto al origen), el eje $z$ no se ajusta a esos picos. Jaiden toma los percentiles 2 y 98 de los valores, añade un margen y **recorta** lo que queda fuera. Así el resto de la superficie no se aplasta y se sigue viendo con detalle.

### Controles

| Gesto | Efecto |
| --- | --- |
| Arrastrar con el botón izquierdo | Girar la superficie |
| Rueda del mouse | Acercar o alejar (zoom) |
| Clic derecho y arrastrar | Desplazar la vista |
| Doble clic | Restablecer la vista inicial |

En la cabecera de cada gráfico 3D hay además:

- **Malla**: muestra u oculta la rejilla de alambre sobre la superficie.
- **Restablecer vista**: vuelve a la vista inicial (igual que el doble clic).
- **Copiar como imagen** y **Guardar PNG**: iguales que en los gráficos 2D, con la vista actual.

Bajo cada gráfico 3D hay además una pista con estos mismos gestos.

::: info Requisitos
El gráfico 3D necesita **WebGL**. Jaiden carga three.js solo la primera vez que aparece un `plot3d`. Si el navegador integrado no tiene WebGL, la celda muestra un aviso en lugar de la superficie.
:::

:::: tip Ejercicio
Dibuja la **silla de montar** $z = x^2 - y^2$ entre -2 y 2 en los dos ejes. ¿Sube o baja la superficie en el centro, $(0, 0)$, si te mueves en la dirección de $x$? ¿Y en la de $y$?

::: details Ver la solución
```nerdamer
plot3d(x^2 - y^2, x, -2, 2, y, -2, 2)
```

La superficie sube en la dirección de $x$ y baja en la de $y$. En el centro, $(0, 0)$, hay un **punto de silla**: ni máximo ni mínimo. Gira la vista con el ratón y prueba también el botón **Malla** para verlo mejor.
:::
::::

## Dibujar con un formulario: la celda de gráfico {#celda-de-grafico}

Pulsa **+ Gráfico** entre dos celdas (junto a **+ Cálculo** y **+ Texto**). La celda tiene un formulario en lugar de código:

- **2D / 3D**: curvas $y = f(x)$ o superficies $z = f(x, y)$.
- **Funciones**: una por fila, con autocompletado como en una celda de cálculo. Cada fila tiene su **color** (el círculo de la izquierda; por defecto, el mismo de `plot`), una **leyenda** opcional que reemplaza a la expresión en el gráfico y un botón para quitarla. **+ Añadir función** agrega otra. Una superficie 3D sola se colorea por altura hasta que le eliges un color.
- **Variable**, **desde** y **hasta**: la variable de cada eje (por defecto `x`, y también `y` en 3D) y su rango. Vacíos usan el rango por defecto de los [ajustes](/guia/ajustes#graficos), igual que `plot(f, x)`.
- **Eje Y automático** (solo 2D): desmárcalo para fijar el rango vertical con **mín.** y **máx.** El botón **Y auto** del gráfico vuelve a ajustarlo, como en cualquier gráfico.

El gráfico se **actualiza solo** una fracción de segundo después de cada cambio, sin pulsar ejecutar (<kbd>Ctrl</kbd>+<kbd>Enter</kbd> o <kbd>Enter</kbd> en una función lo ejecuta al momento). Si algo no es válido (una función vacía, paréntesis sin cerrar, un rango con «hasta» menor que «desde», un nombre de variable incorrecto…), el campo se marca en rojo con el motivo y el gráfico anterior queda atenuado. Los errores que solo se ven al calcular aparecen debajo, y la función afectada se marca.

Los rangos aceptan números, constantes y expresiones: `-2*pi`, `sqrt(2)` o una variable definida más arriba (`L`). El rango del eje Y solo acepta números y constantes, porque se aplica al dibujar.

Una celda de gráfico es como una celda de cálculo que solo tuviera su comando `plot`:

- Usa las funciones y variables de las celdas **anteriores** (por ejemplo, `f(x)` definida más arriba) y no ve lo que definen las [celdas aisladas](/guia/celdas#celdas-aisladas). Ella misma no define nada.
- Participa en **Ejecutar todo** en su lugar de la hoja, y se atenúa si cambias algo que no se volvió a dibujar.
- **Editar** muestra los controles y **Ocultar controles** los pliega para ver solo el gráfico. Al abrir una hoja aparecen plegados; una celda nueva aparece abierta. En el PDF solo sale el gráfico.

Desde el menú ⋯ puedes pasar de un lado a otro: **Convertir en cálculo** escribe el comando equivalente (`plot(sin(x), x, -2*pi, 2*pi)`), y una celda de cálculo que contiene solo un `plot` o `plot3d` ofrece **Convertir en gráfico**. Si el comando es ambiguo (como `plot(f(x), x, 0, L)`, donde `L` podría ser el límite o la variable), esa opción no aparece. Los colores, las leyendas y el rango Y fijo no tienen equivalente en el comando y se pierden al convertir en cálculo.

Cada cambio del formulario se deshace con <kbd>Ctrl</kbd>+<kbd>Z</kbd>: lo que escribes seguido en un campo cuenta como un paso, y añadir o quitar una función o cambiar entre 2D y 3D es otro.

### Ajustar constantes con deslizadores {#constantes}

En una celda de gráfico, una letra que la hoja no define es una constante ajustable. Para ver una onda cambiar de amplitud, frecuencia y fase:

1. Pulsa **+ Gráfico**.
2. En la primera función escribe `a*sin(b*x + c)`.
3. Pon la variable `x` y el rango de `-2*pi` a `2*pi`.

Aparecen tres deslizadores, `a`, `b` y `c`. Al moverlos, el gráfico cambia al momento, sin ejecutar la celda. Pulsa ▶ junto a `b` y la frecuencia recorre su rango sola. Los detalles:

- **Qué cuenta como constante**: cualquier nombre de las funciones (o de un rango escrito como expresión, como `2*L`) que no sea la variable del eje, `pi`, `e`, la unidad imaginaria ni una función llamada como `g(x)`, y que **ninguna celda anterior defina**. Si más arriba escribes `b = 3`, `b` usa ese valor y su deslizador desaparece; si borras la definición, vuelve con el valor que tenía. Funciona también dentro de funciones de la hoja: con `f(x) = k*x^2` arriba, la celda `f(x)` tiene el deslizador `k`.
- **Cada fila**: el nombre, el deslizador, el valor (puedes escribirlo; un valor fuera del rango lo amplía) y ▶, que lo anima de un extremo al otro (unos 4 segundos por recorrido) hasta que pulsas ⏸, cambias de ventana o exportas. En los controles, ⚙ muestra **mín.**, **máx.** y **paso** del deslizador. Por defecto: valor 1, de -5 a 5, paso 0.1.
- **Plegada**, la celda sigue mostrando los deslizadores (sin ⚙) debajo de su resumen: son la forma de usar un gráfico con constantes, y no hace falta abrir los controles para moverlos.
- **Deshacer**: soltar el deslizador guarda el valor como un solo paso de <kbd>Ctrl</kbd>+<kbd>Z</kbd>, por mucho que lo hayas arrastrado; detener la animación también.
- **El eje Y queda fijo** mientras mueves una constante (si no, `a*sin(x)` se reajustaría y se vería siempre igual); solo crece si la curva se sale. **Y auto** lo vuelve a ajustar. En 3D, la caja hace lo mismo con el eje z.
- Una constante que está en un **rango** (`hasta` = `2*L`) cambia el gráfico al soltar el deslizador, porque hay que recalcular el rango; por eso no tiene ▶.
- En el **PDF** y en el PNG el gráfico sale con los valores actuales, y en el PDF debajo se indica cuáles son (`a = 2, b = 0.5`).
- **Convertir en cálculo** escribe el comando con los valores en lugar de las letras (`plot(2*sin(0.5*x + 1), x)`): dibuja lo mismo y no define `a` ni `b` para las celdas de abajo. Al revés, una celda de cálculo como `plot(m*x + q, x)` (que daría «la variable no tiene valor») se convierte en un gráfico con los deslizadores `m` y `q`.

Las constantes y sus rangos se guardan en el archivo (ver el [formato](/referencia/formato-jaiden#celdas-de-grafico)).

## Guardar un gráfico como imagen

En la cabecera de cada gráfico (2D o 3D) hay dos botones:

- **Copiar como imagen**: copia el PNG al portapapeles.
- **Guardar PNG**: abre el diálogo de guardado (nombre sugerido `grafico.png`).

La imagen se renderiza a 1600×900 con el mismo dibujador de la pantalla y respeta la vista actual (zoom y posición, o el giro de una superficie 3D) y el tema activo.

Al [exportar la hoja a Markdown](/guia/hojas-y-exportacion#exportar-a-markdown), todos los gráficos, 2D y 3D, se guardan como PNG automáticamente (con el tema claro). En el PDF aparecen como imágenes de alta resolución, con los colores del tema activo.

## Qué funciones se pueden graficar

La expresión se expande con Nerdamer y se pasa a un evaluador numérico en Rust. Ese evaluador soporta números, variables, `+ - * / ^`, paréntesis, las constantes `pi` y `e`, y un conjunto de funciones elementales (trigonométricas, hiperbólicas, exponencial, logaritmos, raíces, redondeos, `gamma`, `erf`, `min`, `max`, `mod`, `atan2`, …). La lista completa está en la [referencia de funciones](/referencia/funciones#graficos-e-integracion-numerica).

Una expresión con funciones que solo existen en el motor simbólico (como `integrate` sin resolver) o con valores complejos **no se puede graficar**, y la celda muestra un error explicativo. Lo mismo vale para `plot3d`.

## Límites

- **2D**: el número de muestras por curva va de 2 a 100 000 (por defecto, 1000; se cambia en los [ajustes](/guia/ajustes#graficos)). Las curvas son funciones de **una variable** $y = f(x)$; no hay curvas paramétricas.
- **3D**: las superficies son $z = f(x, y)$ con una malla de 80 × 80. No hay superficies paramétricas ni implícitas, ni se puede cambiar la resolución de la malla.
- Los rangos deben cumplir mínimo < máximo y ser finitos. Si no, Jaiden muestra un error en español.
