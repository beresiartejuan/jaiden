# Álgebra

El álgebra consiste en manipular expresiones con letras: desarrollarlas, factorizarlas, simplificarlas y resolver ecuaciones. Nerdamer tiene una función para cada una de esas tareas.

## Expandir

`expand` multiplica todo lo que está entre paréntesis:

```nerdamer
expand((x + 1)^3)
expand((x + 1)*(x - 2))
```

- `expand((x + 1)^3)` → $x^{3}+3 \cdot x^{2}+3 \cdot x+1$
- `expand((x + 1)*(x - 2))` → $x^{2}-x-2$

## Factorizar

`factor` hace lo contrario: escribe la expresión como un producto.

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

## Simplificar

`simplify` intenta escribir la expresión de la forma más corta:

```nerdamer
simplify((x^2 - 4)/(x - 2))
simplify(sin(x)^2 + cos(x)^2)
```

- `simplify((x^2 - 4)/(x - 2))` → $x+2$
- `simplify(sin(x)^2 + cos(x)^2)` → $1$

Si el resultado no es el que esperabas, prueba con `expand` o con `factor`: a veces una de las dos formas es más clara.

## Resolver ecuaciones

`solve(expresión, variable)` busca los valores de la variable que cumplen la ecuación. Escribe la ecuación con `=`. Si solo escribes una expresión, Nerdamer la iguala a cero.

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

Las llaves `{ }` significan que el resultado es un conjunto de soluciones.

Con letras también funciona. Esta es la fórmula de la ecuación de segundo grado:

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

::: warning Cuidado con el signo =
Fuera de `solve`, una línea como `x = 2` **define** la variable `x`; no es una ecuación para resolver. Y una línea como `x^2 + 1 = 0` solo se muestra como igualdad, sin resolverla. Para resolver una ecuación, usa `solve(...)`.
:::

## Sistemas de ecuaciones

Para varias ecuaciones a la vez usa `solveEquations` con **una sola lista** que contenga todas las ecuaciones:

```nerdamer
solveEquations([x + y = 10, x - y = 4])
solveEquations([x + 2*y = 4, 3*x - y = 5])
```

- `solveEquations([x + y = 10, x - y = 4])` → $\left[\left\{x \mapsto 7,y \mapsto 3\right\}\right]$
- `solveEquations([x + 2*y = 4, 3*x - y = 5])` → $\left[\left\{x \mapsto 2,y \mapsto 1\right\}\right]$

El resultado es una lista de soluciones. Cada una asigna un valor a cada incógnita: $x \mapsto 7$ significa que $x = 7$.

Los sistemas no lineales también funcionan, y pueden tener varias soluciones:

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

## Polinomios

Nerdamer tiene funciones para sacar información de un polinomio:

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

`roots` devuelve una lista, mientras que `solve` devuelve un conjunto de soluciones. Para una ecuación polinómica, cualquiera de las dos sirve.

Las fracciones parciales descomponen una fracción racional en fracciones más simples:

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
