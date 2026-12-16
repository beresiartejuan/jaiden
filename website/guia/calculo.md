---
description: Cómo derivar, integrar (simbólica y numéricamente), calcular límites, sumas y series de Taylor en Jaiden.
---

# Cálculo

Guías cortas para derivar, integrar y calcular límites, sumas y series. Los ejemplos se pueden pegar en una celda de cálculo.

## Derivar con `diff`

`diff(expresión, variable)` calcula la derivada. Un tercer argumento opcional indica el orden:

```nerdamer
diff(x^4, x)
diff(x^4, x, 2)
diff(sin(x)*e^x, x)
```

- `diff(x^4, x)` → $4 \cdot x^{3}$
- `diff(x^4, x, 2)` → $12 \cdot x^{2}$, la segunda derivada
- `diff(sin(x)*e^x, x)` → $e^{x} \cdot \cos\left(x\right)+e^{x} \cdot \sin\left(x\right)$

### Derivadas parciales

Al derivar respecto a una variable, las demás se tratan como constantes:

```nerdamer
diff(x^2*y^3, x)
diff(x^2*y^3, y)
diff(diff(x^2*y^3, x), y)
diff(x^2*y^3, y, 2)
```

- `diff(x^2*y^3, x)` → $2 \cdot x \cdot y^{3}$
- `diff(x^2*y^3, y)` → $3 \cdot x^{2} \cdot y^{2}$
- `diff(diff(x^2*y^3, x), y)` → $6 \cdot x \cdot y^{2}$, una derivada parcial mixta
- `diff(x^2*y^3, y, 2)` → $6 \cdot x^{2} \cdot y$, la segunda derivada respecto a $y$

Para una derivada mixta, anida los `diff`. La forma `diff(x^2*y^3, x, y)` no funciona: Nerdamer la deja sin calcular.

:::: tip Ejercicio
Calcula la derivada tercera de $x^5$.

::: details Ver la solución
```nerdamer
diff(x^5, x, 3)
```

Resultado: $60 \cdot x^{2}$
:::
::::

## Calcular una primitiva con `integrate`

`integrate(expresión, variable)` calcula una primitiva. Nerdamer no escribe la constante $+C$.

```nerdamer
integrate(x^2, x)
integrate(x*e^x, x)
integrate(1/x, x)
integrate(sin(x), x)
```

- `integrate(x^2, x)` → $\frac{x^{3}}{3}$
- `integrate(x*e^x, x)` → $e^{x} \cdot \left(x-1\right)$
- `integrate(1/x, x)` → $\log\left(x\right)$
- `integrate(sin(x), x)` → $-\cos\left(x\right)$

`integrate(sin(x^2), x)` no tiene forma cerrada en funciones elementales: Jaiden lo avisa y sugiere `nintegrate` (más abajo).

## Calcular una integral definida con `defint`

`defint(expresión, variable, a, b)` calcula la integral entre $a$ y $b$:

```nerdamer
defint(sin(x), x, 0, pi)
defint(x^3 - 3*x, x, -1, 2)
defint(x^2, x, 0, 3)
```

- `defint(sin(x), x, 0, pi)` → $2$
- `defint(x^3 - 3*x, x, -1, 2)` → $-\frac{3}{4}$
- `defint(x^2, x, 0, 3)` → $9$

::: warning defint no siempre devuelve una forma exacta
A veces `defint` da una aproximación decimal, aunque el resultado sea exacto. Por ejemplo, `defint(x^2, x, 0, 1)` da `0.33333333333333333333` en lugar de $\frac{1}{3}$. Si necesitas la forma exacta, calcula primero la primitiva y evalúa la diferencia:

```nerdamer
F(x) = x^3/3
F(1) - F(0)
```

Resultado: $\frac{1}{3}$

Y si el límite es infinito, `defint` no lo resuelve y la expresión se queda sin calcular. Para eso está `nintegrate`, más abajo.
:::

:::: tip Ejercicio
Calcula la integral de $x$ entre $0$ y $2$.

::: details Ver la solución
```nerdamer
defint(x, x, 0, 2)
```

Resultado: $2$
:::
::::

## Calcular un límite con `limit`

`limit(expresión, variable, punto)` calcula el límite cuando la variable tiende al punto:

```nerdamer
limit(sin(x)/x, x, 0)
limit((x^2 - 1)/(x - 1), x, 1)
limit(x^2, x, 3)
```

- `limit(sin(x)/x, x, 0)` → $1$
- `limit((x^2 - 1)/(x - 1), x, 1)` → $2$
- `limit(x^2, x, 3)` → $9$

Nerdamer no siempre resuelve límites al infinito o en puntos donde la función se rompe. Por ejemplo, `limit(1/x, x, 0)` se queda sin calcular, y `limit(1/x, x, inf)` devuelve `inf^-1`, que significa $\frac{1}{\infty}$, es decir, $0$.

## Sumar o multiplicar términos

`sum(expresión, índice, desde, hasta)` suma y `product` multiplica. El nombre del índice es libre (aquí, `k`):

```nerdamer
sum(k, k, 1, 10)
sum(1/k^2, k, 1, 5)
product(k, k, 1, 5)
```

- `sum(k, k, 1, 10)` → $55$
- `sum(1/k^2, k, 1, 5)` → $\frac{5269}{3600}$ · ≈ 1.463611111
- `product(k, k, 1, 5)` → $120$

Las sumas infinitas no siempre se resuelven. `sum(1/k^2, k, 1, inf)` se queda sin calcular.

:::: tip Ejercicio
¿Cuánto suman los números del 1 al 100?

::: details Ver la solución
```nerdamer
sum(k, k, 1, 100)
```

Resultado: $5050$
:::
::::

## Desarrollar en serie de Taylor

`taylor(f, x, a, n)` aproxima `f` con un polinomio alrededor del punto `a`, hasta el orden `n`. Primero va el punto y después el orden. Con `a = 0` se llama serie de Maclaurin:

```nerdamer
taylor(sin(x), x, 0, 5)
taylor(e^x, x, 0, 3)
taylor(e^x, x, 1, 2)
```

- `taylor(sin(x), x, 0, 5)` → $\frac{x^{5}}{120}-\frac{x^{3}}{6}+x$, es lo mismo que $x - \frac{x^3}{6} + \frac{x^5}{120}$
- `taylor(e^x, x, 0, 3)` → $\frac{x^{3}}{6}+\frac{x^{2}}{2}+x+1$
- `taylor(e^x, x, 1, 2)` → $e+\frac{e \cdot \left(x-1\right)^{2}}{2}+e \cdot \left(x-1\right)$, alrededor de $x = 1$

:::: tip Ejercicio
Calcula la serie de Taylor de $\frac{1}{1-x}$ alrededor de $0$, hasta el orden 3.

::: details Ver la solución
```nerdamer
taylor(1/(1-x), x, 0, 3)
```

Resultado: $x^{3}+x^{2}+x+1$, es decir, $1 + x + x^2 + x^3$.
:::
::::

## Integrar numéricamente con `nintegrate` {#integrales-numericas}

`nintegrate` es un comando de Jaiden, no de Nerdamer. Calcula el valor aproximado de una integral definida en Rust y devuelve el valor con una estimación del error.

```text
nintegrate(expr, variable, a, b)
```

Usa cuadratura adaptativa. Los límites pueden ser números, expresiones numéricas (`pi/2`) o infinitos (`inf` y `-inf`).

Úsalo cuando Nerdamer no pueda dar una forma exacta:

```nerdamer
nintegrate(e^(-x^2), x, -inf, inf)
nintegrate(sin(x^2), x, 0, 1)
```

- `nintegrate(e^(-x^2), x, -inf, inf)` → ≈ 1.7724538509, que es $\sqrt{\pi}$
- `nintegrate(sin(x^2), x, 0, 1)` → ≈ 0.3102683017

Jaiden muestra el valor aproximado con su estimación del error (`± …`).

Si `integrate` no puede resolver una integral de forma simbólica, Jaiden muestra este aviso:

> Nerdamer no pudo resolver esta integral de forma simbólica. Prueba con nintegrate(expr, x, a, b) para obtener un valor numérico.

Si la integral no converge, verás un mensaje de error en lugar de un valor.

:::: tip Ejercicio
Calcula `integrate(sin(x^2), x)` y, si Jaiden te avisa que no puede hacerla de forma simbólica, usa `nintegrate` con los límites de 0 a 1.

::: details Ver la solución
Jaiden muestra un aviso que sugiere usar `nintegrate`. La línea correcta es:

```nerdamer
nintegrate(sin(x^2), x, 0, 1)
```

Resultado: ≈ 0.3102683017
:::
::::
