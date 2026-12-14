# Sintaxis

En una celda de cálculo, **cada línea no vacía es una instrucción**. No es un lenguaje nuevo: son expresiones de [Nerdamer](https://nerdamer.com) más unos pocos atajos (asignar, `plot`, `plot3d` y `nintegrate`).

| Línea | Efecto |
| --- | --- |
| `a = 3` | Define una variable |
| `f(x) = x^2 + 1` | Define una función |
| `plot(f(x), sin(x), x, -5, 5)` | Gráfico 2D: expresiones, variable, mínimo y máximo |
| `plot3d(x^2+y^2, x, -2, 2, y, -2, 2)` | Superficie 3D z = f(x, y): expresiones, variables y rangos |
| `nintegrate(expr, x, a, b)` | Integral definida **numérica** (calculada en Rust) |
| `# texto` | Comentario; se ignora |
| cualquier otra cosa | Se evalúa con Nerdamer y se muestra en LaTeX |

Las líneas se ejecutan de arriba abajo. Si una falla, se muestra el error con su número de línea y se continúa con la siguiente.

## Expresiones

Cualquier expresión de Nerdamer se evalúa y se muestra de forma **exacta** en LaTeX, con la expresión original a la izquierda. Si el resultado no tiene variables libres y tiene una forma decimal distinta, se agrega la aproximación (ver [ajustes](/guia/ajustes)).

<SampleCell code="1/3 + 1/4" decimal="0.5833333333">

$$\frac{1}{3}+\frac{1}{4} = \frac{7}{12}$$

</SampleCell>

<SampleCell code="sqrt(8)" decimal="2.828427125">

$$\sqrt{8} = 2 \cdot \sqrt{2}$$

</SampleCell>

Operadores: `+ - * / ^`, paréntesis, y las constantes `pi` y `e`. Se escribe la multiplicación explícita (`3*x`), y la potencia con `^`.

```text
x^2 + 2*x + 1
diff(sin(x)*e^x, x)
sin(pi/6)
```

Las funciones disponibles están en la [referencia de funciones](/referencia/funciones), y el editor las **autocompleta** mientras escribes.

## Variables

```text
a = 3
b = a^2 + 1
```

El valor se evalúa al asignar. Después puedes usar la variable en cualquier expresión o celda posterior. Los nombres deben empezar con una letra o guion bajo y pueden contener letras, números y guion bajo.

No puedes asignar a las constantes reservadas `e`, `pi` ni a la [unidad imaginaria](/guia/ajustes#unidad-imaginaria) vigente.

<SampleCell code="a = 3">

$$a = 3$$

</SampleCell>

## Funciones propias

```text
f(x) = x^3 - 3*x
g(x, y) = x^2 + y^2
```

Definen una función de uno o más parámetros que luego usas como cualquier otra: `f(2)`, `diff(f(x), x)`, `plot(f(x), x, -3, 3)`.

<SampleCell code="f(x) = x^3 - 3*x
diff(f(x), x)">

$$f\left(x\right) = x^{3}-3x$$

$$\frac{d}{dx} f\left(x\right) = 3x^{2}-3$$

</SampleCell>

::: tip La igualdad no es una asignación en todas partes
Dentro de `solve(...)` usas la ecuación con `=` como en Nerdamer, por ejemplo `solve(x^2 = 4, x)`. Una línea que *empieza* con `nombre = ...` o `nombre(args) = ...` es una asignación.
:::

## Números complejos

Con la unidad imaginaria `i` (configurable, ver [ajustes](/guia/ajustes#unidad-imaginaria)):

<SampleCell code="sqrt(-4)">

$$\sqrt{-4} = 2 \cdot i$$

</SampleCell>

<SampleCell code="solve(x^2 - 2*x + 5, x)">

$$\operatorname{solve}\left(x^{2}-2x+5,x\right) = \left\{\frac{1}{2}\cdot(2+4i),\ \frac{1}{2}\cdot(2-4i)\right\}$$

</SampleCell>

Las expresiones complejas **no se pueden graficar ni integrar numéricamente**: `plot`, `plot3d` y `nintegrate` muestran un error si la expresión contiene la unidad imaginaria.

## Cálculo

```text
diff(x^4, x, 2)            # derivada segunda
integrate(x*e^x, x)        # integral indefinida
defint(sin(x), x, 0, pi)   # integral definida simbólica
sum(1/k^2, k, 1, 5)        # sumatoria
limit(sin(x)/x, x, 0)      # límite
taylor(sin(x), x, 0, 5)    # Taylor: función, variable, punto, orden
```

<SampleCell code="diff(x^4, x, 2)">

$$\frac{d^2}{dx^2} x^{4} = 12 \cdot x^{2}$$

</SampleCell>

<SampleCell code="integrate(x*e^x, x)">

$$\int x \cdot e^{x}\, dx = e^{x} \cdot \left(x-1\right)$$

</SampleCell>

<SampleCell code="defint(sin(x), x, 0, pi)">

$$\int_{0}^{\pi} \sin\left(x\right)\, dx = 2$$

</SampleCell>

::: warning Orden de los argumentos de taylor
`taylor(f, x, a, n)` recibe la función, la variable, el **punto** `a` y el **orden** `n`. Prueba `taylor(sin(x), x, 0, 5)`.
:::

## Álgebra

<SampleCell code="factor(x^2 - 5*x + 6)">

$$\operatorname{factor}\left(x^{2}-5 \cdot x+6\right) = \left(x-2\right) \cdot \left(x-3\right)$$

</SampleCell>

<SampleCell code="expand((x+1)^3)">

$$\operatorname{expand}\left(\left(x+1\right)^{3}\right) = x^{3}+3 \cdot x^{2}+3 \cdot x+1$$

</SampleCell>

<SampleCell code="solve(x^2 - 5*x + 6, x)">

$$\operatorname{solve}\left(x^{2}-5 \cdot x+6,x\right) = \left\{3,2\right\}$$

</SampleCell>

## Matrices

Se crean con `matrix([fila1], [fila2], ...)`:

```text
A = matrix([1, 2], [3, 4])
determinant(A)
invert(A)
transpose(A)
```

::: info Las matrices no se grafican
Una expresión matricial no es escalar, así que `plot`, `plot3d` y `nintegrate` la rechazan con un mensaje claro. En pantalla, las matrices se muestran con la notación del motor (`matrix(…)`).
:::

## Gráficos con `plot` {#plot}

```text
plot(expr1, expr2, ..., variable, xMin, xMax)
```

Todas las formas válidas:

| Forma | Significado |
| --- | --- |
| `plot(f(x), x, -5, 5)` | Una curva, variable `x`, rango `[-5, 5]` |
| `plot(f(x), g(x), x, -5, 5)` | Varias curvas en el mismo gráfico |
| `plot(f(x), x)` | Rango por defecto de los [ajustes](/guia/ajustes) |
| `plot(f(x))` | Variable `x` y rango por defecto |
| `plot(a*sin(t), t, 0, 6.28)` | Cualquier variable; otras variables (`a`) deben tener valor numérico |

El rango debe cumplir `xMin < xMax` y ser numérico (puedes usar expresiones como `-2*pi`). Más en [Gráficos](/guia/graficos).

## Superficies 3D con `plot3d` {#plot3d}

```text
plot3d(expr1, expr2, ..., x, xMin, xMax, y, yMin, yMax)
```

Dibuja $z = f(x, y)$ sobre el rectángulo indicado. Las dos variables deben ser distintas.

Todas las formas válidas:

| Forma | Significado |
| --- | --- |
| `plot3d(f(x,y), x, -3, 3, y, -3, 3)` | Una superficie, rangos explícitos en ambos ejes |
| `plot3d(f(x,y), g(x,y), x, -3, 3, y, -3, 3)` | Varias superficies en el mismo gráfico |
| `plot3d(f(x,y), x, y)` | Forma corta: rango por defecto de los [ajustes](/guia/ajustes) en `x` e `y` |
| `plot3d(k*u*v, u, v)` | Forma corta con otros nombres de variable; `k` debe tener un valor numérico |

Con `plot3d` no se usa el ajuste de muestras: la malla es siempre de 80 × 80. Más en [Gráficos 3D](/guia/graficos#graficos-3d).

## Integrales numéricas {#integrales-numericas}

```text
nintegrate(expr, variable, a, b)
```

Calcula la integral definida con **cuadratura adaptativa** en Rust. Los límites pueden ser números, expresiones numéricas (`pi/2`) o infinitos: `inf`, `-inf`. Devuelve el valor y una estimación del error (`± …`).

<SampleCell code="nintegrate(e^(-x^2), x, -inf, inf)" decimal="1.7724538509">

$$\int_{-\infty}^{\infty} e^{-x^{2}}\,dx \approx$$

</SampleCell>

El resultado es $\sqrt{\pi} \approx 1.7724538509$.

### Cuándo usarla

Si Nerdamer no puede resolver una integral simbólicamente, deja la llamada sin evaluar y Jaiden muestra este aviso:

> Nerdamer no pudo resolver esta integral de forma simbólica. Prueba con nintegrate(expr, x, a, b) para obtener un valor numérico.

Es el caso de `integrate(sin(x^2), x)`, que Nerdamer deja sin evaluar. Con `nintegrate(sin(x^2), x, 0, 1)` obtienes $\approx 0.3102683017$.

Si la integral no converge, verás un mensaje de error en lugar de un valor.

## Comentarios

Una línea que empieza con `#` se ignora. Los comentarios son solo de **línea completa**; no se pueden poner al final de una instrucción.

```text
# Esto es un comentario
f(x) = x^2   # ← esto NO es válido como comentario al final
```

## Mensajes de error

Los errores del motor se traducen al español, por ejemplo: «División por cero.», «Falta cerrar un paréntesis.», «La función 'foo' no está definida.», «La variable 'k' no tiene valor numérico».
