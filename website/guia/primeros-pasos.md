---
description: "Tutorial para hacer tu primera hoja en Jaiden: definir una función, derivarla, resolver, graficar con un deslizador, integrar y guardar."
---

# Primeros pasos

En este tutorial haces una hoja completa con una función, su derivada, sus puntos críticos, un gráfico con un deslizador y una integral numérica. Dura unos diez minutos y necesitas Jaiden instalado (si no, ve a [Descargar](/guia/descargar)). Cada paso termina con algo que ves en pantalla.

Si prefieres leer la versión hecha, la hoja de bienvenida (**Más → Hoja de bienvenida**) tiene los mismos pasos.

## 1. Crea una hoja y define una función

Pulsa <kbd>Ctrl</kbd>+<kbd>N</kbd>. Aparece una hoja con una celda de cálculo vacía. Haz clic en la celda y escribe:

```text
f(x) = x^3 - 3*x
```

Pulsa <kbd>Shift</kbd>+<kbd>Enter</kbd>. Debajo del código aparece la definición con formato matemático:

<SampleCell code="f(x) = x^3 - 3*x">

$$f\left(x\right) = x^{3}-3x$$

</SampleCell>

Definir una función no calcula nada: la guarda para las celdas siguientes. Como <kbd>Shift</kbd>+<kbd>Enter</kbd> ejecuta y pasa a la celda siguiente, y esta era la última, Jaiden creó otra celda de cálculo debajo.

## 2. Deriva e integra

En la celda nueva escribe estas dos líneas y ejecútala con <kbd>Shift</kbd>+<kbd>Enter</kbd>. Cada línea produce su propio resultado:

<SampleCell code="diff(f(x), x)
integrate(f(x), x)">

$$\frac{d}{dx} f\left(x\right) = 3 \cdot x^{2}-3$$

$$\int f\left(x\right)\, dx = \frac{x^{4}}{4}-\frac{3 \cdot x^{2}}{2}$$

</SampleCell>

`f` está definida en otra celda y aquí funciona porque las celdas comparten variables y funciones.

## 3. Busca los puntos críticos

En la celda siguiente:

<SampleCell code="solve(diff(f(x), x), x)">

$$\operatorname{solve}\left(\frac{d}{dx} f\left(x\right),x\right) = \left\{-1,1\right\}$$

</SampleCell>

La derivada se anula en $x = -1$ y en $x = 1$. Nerdamer devuelve las soluciones como un conjunto, y Jaiden lo muestra con llaves.

## 4. Grafica la función y su derivada

En otra celda de cálculo escribe:

```text
plot(f(x), diff(f(x), x), x, -3, 3)
```

Al ejecutarla aparece un gráfico con dos curvas, cada una con su color y su leyenda. Prueba la rueda del ratón para acercar, arrastra para mover la vista y haz doble clic para volver a la vista inicial. Verás que la derivada cruza el eje X justo en los puntos que encontraste en el paso 3. Todos los gestos están en [Gráficos](/guia/graficos#interaccion).

## 5. Añade un deslizador

Pasa el cursor entre dos celdas y pulsa **+ Gráfico**. La celda nueva es un formulario. En la primera fila de funciones escribe:

```text
f(x) + a*x
```

Deja la variable como `x` y pon el rango de `-3` a `3`. Una fracción de segundo después de escribir, el gráfico se dibuja solo. Debajo del formulario aparece un deslizador llamado `a`: Jaiden lo crea porque ninguna celda define `a`. Arrástralo y la curva se inclina al momento. Pulsa ▶ para que `a` recorra su rango sola.

Más sobre esta celda en [Celda de gráfico](/guia/graficos#celda-de-grafico).

## 6. Calcula una integral numérica

Algunas integrales no tienen forma cerrada. Para esas, en una celda de cálculo:

<SampleCell code="nintegrate(e^(-x^2), x, -inf, inf)" decimal="1.77245385091">

$$\int_{-\infty}^{\infty} e^{-x^{2}}\, dx \approx$$

</SampleCell>

Es la integral de Gauss. Jaiden muestra el valor junto a una estimación del error (`± …`), y coincide con $\sqrt{\pi} \approx 1.77245385091$.

## 7. Guarda la hoja

Pulsa <kbd>Ctrl</kbd>+<kbd>S</kbd> y elige un nombre. Se crea un archivo `.jaiden`. A partir de ahí aparece entre tus recientes en la [pantalla de inicio](/guia/inicio) (<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>H</kbd>). Para llevarte la hoja en otro formato, **Archivo → Exportar Markdown…**, o <kbd>Ctrl</kbd>+<kbd>P</kbd> para un PDF. Ver [Hojas y exportación](/guia/hojas-y-exportacion).

## Qué sigue

- Qué más puedes escribir en una celda de cálculo: [Sintaxis](/guia/sintaxis).
- Cómo se ejecutan las celdas y qué tipos hay: [Celdas](/guia/celdas).
- Cuando una función no te acuerdas: **Más → Chuleta de funciones** tiene ejemplos buscables; al pulsar uno, se copia.
- Si algo no sale como esperabas: [Errores comunes](/guia/errores-comunes).
