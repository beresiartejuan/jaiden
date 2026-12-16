---
description: Cómo expandir, factorizar y simplificar expresiones, resolver ecuaciones y sistemas, y trabajar con polinomios en Jaiden.
---

# Álgebra

Guías cortas para las tareas de álgebra más comunes. Todos los ejemplos se pueden pegar en una celda de cálculo.

## Expandir un producto

`expand` multiplica lo que está entre paréntesis:

```nerdamer
expand((x + 1)^3)
expand((x + 1)*(x - 2))
```

- `expand((x + 1)^3)` → $x^{3}+3 \cdot x^{2}+3 \cdot x+1$
- `expand((x + 1)*(x - 2))` → $x^{2}-x-2$

## Factorizar un polinomio

`factor` escribe la expresión como un producto.

```nerdamer
factor(x^2 - 5*x + 6)
factor(x^2 - y^2)
factor(x^2 + 1)
```

- `factor(x^2 - 5*x + 6)` → $\left(x-2\right) \cdot \left(x-3\right)$
- `factor(x^2 - y^2)` → $\left(x-y\right) \cdot \left(x+y\right)$
- `factor(x^2 + 1)` → $x^{2}+1$

El último no tiene factores con coeficientes reales, así que Nerdamer lo deja igual.

:::: tip Ejercicio
Factoriza `x^2 + 2*x + 1`. ¿Qué forma obtienes?

::: details Ver la solución
```nerdamer
factor(x^2 + 2*x + 1)
```

Resultado: $\left(x+1\right)^{2}$, un cuadrado perfecto.
:::
::::

## Simplificar una expresión

`simplify` busca la forma más corta:

```nerdamer
simplify((x^2 - 4)/(x - 2))
simplify(sin(x)^2 + cos(x)^2)
```

- `simplify((x^2 - 4)/(x - 2))` → $x+2$
- `simplify(sin(x)^2 + cos(x)^2)` → $1$

Si el resultado no es el que esperabas, prueba con `expand` o con `factor`: a veces una de las dos formas es más clara.

## Resolver una ecuación

`solve(ecuación, variable)` devuelve los valores de la variable que la cumplen. Escribe la ecuación con `=`; si escribes solo una expresión, Nerdamer la iguala a cero.

```nerdamer
solve(x^2 - 5*x + 6, x)
solve(x^2 - 4 = 0, x)
solve(2*x + 3 = 7, x)
solve(x^3 - x, x)
```

- `solve(x^2 - 5*x + 6, x)` → $\left\{3,2\right\}$
- `solve(x^2 - 4 = 0, x)` → $\left\{2,-2\right\}$
- `solve(2*x + 3 = 7, x)` → $\left\{2\right\}$
- `solve(x^3 - x, x)` → $\left\{0,-1,1\right\}$

Las llaves `{ }` indican un conjunto de soluciones. Con coeficientes simbólicos obtienes la fórmula general de la ecuación de segundo grado:

```nerdamer
solve(a*x^2 + b*x + c, x)
```

Resultado: $\left\{\left(\frac{1}{2}\right) \cdot \frac{1}{a} \cdot \left(-b+\left(b^{2}-4 \cdot a \cdot c\right)^{\left(\frac{1}{2}\right)}\right),\left(\frac{1}{2}\right) \cdot \frac{1}{a} \cdot \left(-b-\left(b^{2}-4 \cdot a \cdot c\right)^{\left(\frac{1}{2}\right)}\right)\right\}$

:::: tip Ejercicio
Resuelve $x^2 - 9 = 0$.

::: details Ver la solución
```nerdamer
solve(x^2 - 9 = 0, x)
```

Resultado: $\left\{3,-3\right\}$
:::
::::

::: warning El signo = fuera de solve
Una línea como `x = 2` define la variable `x`, y `x^2 + 1 = 0` solo se muestra como igualdad, sin resolverla. Para resolver, usa `solve(...)`.
:::

## Resolver una inecuación {#inecuaciones}

Con `<`, `<=`, `>` o `>=`, `solve` resuelve inecuaciones de una variable. También puedes escribir la inecuación sola, sin `solve`:

```nerdamer
solve(x^2 - 4 > 0, x)
(x - 1)/(x + 2) >= 0
abs(x) < 3
-1 < 2*x + 1 <= 5
```

- `solve(x^2 - 4 > 0, x)` → $x < -2 \lor x > 2$
- `(x - 1)/(x + 2) >= 0` → $x < -2 \lor x \ge 1$ (el $-2$ queda fuera: ahí el denominador vale 0)
- `abs(x) < 3` → $-3 < x < 3$
- `-1 < 2*x + 1 <= 5` → $-1 < x \le 2$

Jaiden busca las raíces del numerador y del denominador y estudia el signo entre ellas. Funciona con polinomios, cocientes de polinomios y valores absolutos de ellos, con coeficientes numéricos. Si una raíz no tiene forma exacta, el extremo sale en decimal y una nota avisa de que es aproximado. `\lor` significa «o»; sin solución verás $\varnothing$, y si se cumple siempre, $x \in \mathbb{R}$.

## Resolver un sistema de ecuaciones {#sistemas-de-ecuaciones}

`solveEquations` recibe una sola lista con todas las ecuaciones:

```nerdamer
solveEquations([x + y = 10, x - y = 4])
solveEquations([x + 2*y = 4, 3*x - y = 5])
```

- `solveEquations([x + y = 10, x - y = 4])` → $\left[\left\{x \mapsto 7,y \mapsto 3\right\}\right]$
- `solveEquations([x + 2*y = 4, 3*x - y = 5])` → $\left[\left\{x \mapsto 2,y \mapsto 1\right\}\right]$

El resultado es una lista de soluciones, y cada una asigna un valor a cada incógnita: $x \mapsto 7$ significa $x = 7$. Los sistemas no lineales pueden tener varias soluciones:

```nerdamer
solveEquations([x^2 + y = 2, x - y = 0])
```

Resultado: $\left[\left\{x \mapsto -2,y \mapsto -2\right\},\left\{x \mapsto 1,y \mapsto 1\right\}\right]$

:::: tip Ejercicio
Resuelve el sistema $x + y = 5$ y $x - y = 1$.

::: details Ver la solución
```nerdamer
solveEquations([x + y = 5, x - y = 1])
```

Resultado: $\left[\left\{x \mapsto 3,y \mapsto 2\right\}\right]$, es decir, $x = 3$ e $y = 2$.
:::
::::

## Sacar raíces, grado y coeficientes de un polinomio

```nerdamer
roots(x^2 - 5*x + 6)
roots(x^3 - x)
deg(x^3 + 2*x)
coeffs(x^2 + 3*x + 5, x)
```

- `roots(x^2 - 5*x + 6)` → $\left[3,2\right]$, las raíces
- `roots(x^3 - x)` → $\left[1,-1,0\right]$
- `deg(x^3 + 2*x)` → $3$, el grado
- `coeffs(x^2 + 3*x + 5, x)` → $\left[5,3,1\right]$, los coeficientes desde el término independiente hasta el de mayor grado

`roots` devuelve una lista y `solve` un conjunto; para una ecuación polinómica sirven las dos.

## Descomponer en fracciones parciales

`partfrac` escribe una fracción racional como suma de fracciones más simples:

```nerdamer
partfrac(1/(x^2 - 1), x)
```

Resultado: $\frac{1}{2 \cdot \left(x-1\right)}-\frac{1}{2 \cdot \left(x+1\right)}$

:::: tip Ejercicio
¿Cuáles son las raíces de $x^2 + x - 6$?

::: details Ver la solución
```nerdamer
roots(x^2 + x - 6)
```

Resultado: $\left[2,-3\right]$
:::
::::
