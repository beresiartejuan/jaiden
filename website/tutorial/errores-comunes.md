# Errores comunes

Estas son las trampas en las que caemos casi todos al empezar. Ninguna es grave: Jaiden te avisa cuando algo no encaja, y aquí tienes cómo evitarlo.

## Multiplicación implícita

Nerdamer entiende muchas multiplicaciones sin escribir el signo `*`:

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

Pero hay una trampa: **`xy` no es `x` por `y`**. Es un único nombre de variable, `xy`:

```nerdamer
xy
x*y
x y
```

- `xy` → $xy$, una variable llamada `xy`
- `x*y` → $x \cdot y$
- `x y` → $x \cdot y$, porque el espacio sí separa las variables

Para multiplicar dos variables, escribe `*` entre ellas o deja un espacio.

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

Ambas dan $\frac{1}{x^{2}}$. Nerdamer entiende `x^-2` en cualquier celda. Jaiden lo convierte por dentro a `x^(-2)` solo cuando la expresión va a `plot`, `plot3d` o `nintegrate`, para que su motor numérico la lea bien. Tú no tienes que hacer nada.

## Factorial

Hay tres formas de escribir el factorial, y dan lo mismo:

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

Jaiden te responde «No puedes usar 'pi' como nombre: es una constante reservada de Nerdamer.», y lo mismo con `e`. Estos nombres siempre están protegidos, como la unidad imaginaria (`i`, o `j` si la cambiaste en [Ajustes](/guia/ajustes#unidad-imaginaria)) y los comandos de Jaiden (`plot`, `nintegrate`, ...).

Las funciones de Nerdamer también están protegidas por defecto. `sin = 3` da el error «No puedes usar 'sin' como nombre: es una función de Nerdamer.». Si lo desactivas en [Ajustes → Nombres protegidos](/guia/ajustes#nombres-protegidos), `sin = 3` se acepta, pero después `sin + 1` da 4: la variable tapa a la función cuando la usas sin paréntesis. Por eso conviene dejarlo activo. Elige nombres como `m`, `k` o `s0` para tus variables, y añade a tu lista los que quieras reservar, como `g`.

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

`diff(x^2)` funciona, pero Nerdamer supone que la variable es `x`. Escribe siempre la variable para no sorprenderte cuando la expresión tenga otra letra.

## Funciones que no existen

Si escribes una función que Nerdamer no conoce, Jaiden te dice que no está definida. Por ejemplo, no existe `solveSystem`: para sistemas usa `solveEquations`, como en [Álgebra](/tutorial/algebra#sistemas-de-ecuaciones).

También hay que tener cuidado con `re(z)`, que **no existe**. Nerdamer lo lee como una variable llamada `re` multiplicada por `(3+4*i)`. Para la parte real usa `realpart(z)`, y para la imaginaria, `imagpart(z)`.

## Sistemas e integrales con la sintaxis equivocada

- `solve([x + y = 3, x - y = 1], [x, y])` da error. Para sistemas usa `solveEquations` con **una sola lista** de ecuaciones.
- `integrate(x^2, x, 0, 1)` da error, porque `integrate` solo acepta la expresión y la variable. Para una integral definida usa `defint(x^2, x, 0, 1)`.
- Un sistema sin solución, como `solveEquations([x + y = 3, x + y = 4])`, puede dar un error poco claro. Si ves un mensaje así, revisa que las ecuaciones sean compatibles.

## Mensajes en inglés

Jaiden traduce los errores más comunes, como `1/0`, que muestra «División por cero.». Otros llegan directamente desde Nerdamer en inglés. Por ejemplo, `invert(matrix([1, 2], [2, 4]))` responde «The provided matrix is singular!»: la matriz no tiene inversa, porque su determinante es 0.

::: tip Si algo no funciona
Revisa en este orden: los paréntesis, los nombres de las variables (¿tienes alguna con valor?) y la sintaxis de la función en la [guía de sintaxis](/guia/sintaxis) o en la [referencia de funciones](/referencia/funciones).
:::
