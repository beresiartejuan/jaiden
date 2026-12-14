# Cálculo

El cálculo estudia cómo cambian las funciones (derivadas) y cómo se acumulan (integrales). Aquí verás las funciones de Nerdamer para esas tareas, además de límites, sumas y series de Taylor.

## Derivadas con `diff`

`diff(expresión, variable)` calcula la derivada. Un tercer argumento opcional indica el **orden**:

```nerdamer
diff(x^4, x)
diff(x^4, x, 2)
diff(sin(x)*e^x, x)
```

- `diff(x^4, x)` → $4 \cdot x^{3}$
- `diff(x^4, x, 2)` → $12 \cdot x^{2}$, la segunda derivada
- `diff(sin(x)*e^x, x)` → $e^{x} \cdot \cos\left(x\right)+e^{x} \cdot \sin\left(x\right)$

### Derivadas parciales

Con varias variables, al derivar respecto a una, las demás se tratan como constantes. Usa un nombre distinto para cada variable:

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

## Integrales indefinidas con `integrate`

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

Algunas integrales no tienen una forma cerrada en funciones elementales. Por ejemplo, `integrate(sin(x^2), x)` no tiene solución simbólica en Nerdamer, así que Jaiden te sugiere usar `nintegrate` (lo verás más abajo).

## Integrales definidas con `defint`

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

## Límites con `limit`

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

## Sumas y productos

`sum(expresión, índice, desde, hasta)` suma los términos, y `product` los multiplica. El nombre del índice es libre (aquí `k`):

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

## Series de Taylor con `taylor`

`taylor(f, x, a, n)` aproxima la función `f` con un polinomio alrededor del punto `a`, con términos hasta el orden `n`. El orden de los argumentos importa: **primero el punto `a`, después el orden `n`**.

Cuando `a` es `0`, la serie se llama de Maclaurin:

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

## Integrales numéricas con `nintegrate` {#integrales-numericas}

`nintegrate` no es una función de Nerdamer: es un atajo de **Jaiden**. En lugar de buscar una forma exacta, calcula el valor aproximado de la integral con un programa escrito en Rust. Devuelve el valor y una estimación del error.

```text
nintegrate(expr, variable, a, b)
```

Calcula la integral definida con **cuadratura adaptativa**. Los límites pueden ser números, expresiones numéricas (`pi/2`) o infinitos (`inf` y `-inf`).

Úsala cuando Nerdamer no pueda dar una forma exacta:

```nerdamer
nintegrate(e^(-x^2), x, -inf, inf)
nintegrate(sin(x^2), x, 0, 1)
```

- `nintegrate(e^(-x^2), x, -inf, inf)` → ≈ 1.7724538509, que es $\sqrt{\pi}$
- `nintegrate(sin(x^2), x, 0, 1)` → ≈ 0.3102683017

Jaiden muestra cada resultado con su estimación del error (`± …`) junto al valor aproximado.

Si Nerdamer no puede resolver una integral de forma simbólica, deja la llamada sin evaluar y Jaiden muestra este aviso:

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
