---
description: Errores frecuentes al escribir en Jaiden (multiplicación implícita, nombres reservados, variables con valor, sintaxis de solve e integrate) y cómo corregirlos.
---

# Errores comunes

Cada sección parte de algo que no sale como esperabas y dice cómo corregirlo.

## Multiplicación implícita

Nerdamer entiende muchas multiplicaciones sin el signo `*`:

```nerdamer
2x
3x + 2x
2(x + 1)
(x + 1)(x - 1)
```

- `2x` → $2 \cdot x$
- `3x + 2x` → $5 \cdot x$
- `2(x + 1)` → $2 \cdot \left(x+1\right)$
- `(x + 1)(x - 1)` → $\left(x-1\right) \cdot \left(x+1\right)$

`xy`, en cambio, no es `x` por `y`: es una sola variable llamada `xy`:

```nerdamer
xy
x*y
x y
```

- `xy` → $xy$, una variable llamada `xy`
- `x*y` → $x \cdot y$
- `x y` → $x \cdot y$, porque el espacio sí separa las variables

Para multiplicar dos variables, escribe `*` entre ellas.

:::: tip Ejercicio
La línea `xy + 2x` quería decir $x \cdot y + 2 \cdot x$. Corrígela.

::: details Ver la solución
```nerdamer
x*y + 2*x
```

Resultado: $2 \cdot x+x \cdot y$
:::
::::

## Potencias negativas: `^-n`

Estas dos líneas son equivalentes:

```nerdamer
x^-2
1/x^2
```

Ambas dan $\frac{1}{x^{2}}$. Para `plot`, `plot3d` y `nintegrate`, Jaiden reescribe `x^-2` como `x^(-2)` antes de pasarla al motor numérico; no tienes que hacer nada.

## Factorial

El factorial se escribe de tres maneras equivalentes:

```nerdamer
5!
factorial(5)
fact(5)
7!/5!
```

- `5!` → $120$
- `factorial(5)` → $120$
- `fact(5)` → $120$
- `7!/5!` → $42$

## Nombres reservados

Algunos nombres no se pueden asignar:

```nerdamer
pi = 3
e = 3
```

Jaiden responde «No puedes usar 'pi' como nombre: es una constante reservada de Nerdamer.», y lo mismo con `e`. Estos nombres siempre están protegidos, igual que la unidad imaginaria (`i`, o `j` si la cambiaste en [Ajustes](/guia/ajustes#unidad-imaginaria)) y los comandos de Jaiden (`plot`, `nintegrate`, ...).

Las funciones de Nerdamer también están protegidas por defecto. `sin = 3` da el error «No puedes usar 'sin' como nombre: es una función de Nerdamer.». Si lo desactivas en [Ajustes → Nombres protegidos](/guia/ajustes#nombres-protegidos), `sin = 3` se acepta, pero después `sin + 1` da 4: la variable tapa a la función cuando la usas sin paréntesis. Conviene dejarlo activo. Usa nombres como `m`, `k` o `s0` y añade a la lista los que quieras reservar, como `g`.

## Variables que ya tienen valor

Una variable con valor asignado sustituye a la letra en las expresiones que escribes después:

```nerdamer
x = 3
x^2 - 5*x + 6
diff(x^2, x)
```

- `x = 3` → $x = 3$
- `x^2 - 5*x + 6` → $0$, porque con `x = 3` la expresión vale 9 − 15 + 6
- `diff(x^2, x)` → $2 \cdot x$

Las funciones que reciben la variable como argumento, como `diff`, `integrate` o `limit`, siguen tratando `x` como símbolo.

Para volver a usar `x` como símbolo, quita la línea `x = 3` y ejecuta **toda la hoja** con <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Enter</kbd>. Al ejecutar toda la hoja, Jaiden borra las variables y las funciones y vuelve a calcular desde cero.

## Derivadas sin variable

`diff(x^2)` funciona porque Nerdamer supone que la variable es `x`. Escribe siempre la variable (`diff(x^2, x)`) para que no falle cuando la expresión tenga otra letra.

## Funciones que no existen

Si escribes una función que Nerdamer no conoce, Jaiden te dice que no está definida. Por ejemplo, no existe `solveSystem`: para sistemas usa `solveEquations`, como en [Álgebra](/guia/algebra#sistemas-de-ecuaciones).

Tampoco existe `re(z)`: Nerdamer lo lee como la variable `re` multiplicada por `(3+4*i)`. Usa `realpart(z)` para la parte real e `imagpart(z)` para la imaginaria.

## Sistemas e integrales con la sintaxis equivocada

- `solve([x + y = 3, x - y = 1], [x, y])` da error. Para sistemas usa `solveEquations` con una sola lista de ecuaciones.
- `integrate(x^2, x, 0, 1)` da error, porque `integrate` solo acepta la expresión y la variable. Para una integral definida usa `defint(x^2, x, 0, 1)`.
- Un sistema sin solución, como `solveEquations([x + y = 3, x + y = 4])`, devuelve una lista vacía `[]`. Si la ves, revisa que las ecuaciones sean compatibles.

## Mensajes en inglés

Jaiden traduce los errores más comunes, como `1/0`, que muestra «División por cero.». Otros llegan directamente desde Nerdamer en inglés. Por ejemplo, `invert(matrix([1, 2], [2, 4]))` responde «The provided matrix is singular!»: la matriz no tiene inversa, porque su determinante es 0.

Si nada de esto explica el problema, revisa en este orden los paréntesis, si alguna variable ya tiene valor y la sintaxis de la función en la [guía de sintaxis](/guia/sintaxis) o en la [referencia de funciones](/referencia/funciones).
