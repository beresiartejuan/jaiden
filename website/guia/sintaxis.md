# Sintaxis

En esta página aprenderás qué escribir en una celda de cálculo. **Cada línea no vacía es una instrucción**. No es un lenguaje nuevo: son expresiones de [Nerdamer](https://nerdamer.com) más unos pocos atajos (asignar, `plot`, `plot3d` y `nintegrate`).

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

::: tip Chuleta de funciones
Cuando no recuerdes la sintaxis, abre **Más → Chuleta de funciones** en la barra superior. Es una tabla con ejemplos que puedes buscar por nombre o por lo que quieres hacer ("derivada", "matriz", "log"). Pulsa un ejemplo para copiarlo y pégalo en una celda de cálculo.
:::

## Qué es Nerdamer {#que-es-nerdamer}

[Nerdamer](https://nerdamer.com) es una **biblioteca de JavaScript** para álgebra simbólica. Dicho de forma sencilla: es una calculadora que trabaja con letras y símbolos, no solo con números. Puede derivar, integrar, factorizar, resolver ecuaciones o multiplicar matrices.

**Jaiden usa Nerdamer por dentro** para todo el cálculo simbólico. Tú escribes la expresión en una celda, Nerdamer la calcula y Jaiden la muestra con formato matemático. No tienes que instalar nada más: Nerdamer ya viene incluido en la aplicación.

### Simbólico frente a numérico

Hay dos maneras de calcular con una computadora:

- **Numérico**: trabaja con aproximaciones decimales. Es rápido, pero siempre redondea: $\sqrt{2}$ se convierte en `1.41421356...`.
- **Simbólico**: trabaja con la forma exacta. $\sqrt{2}$ se queda como $\sqrt{2}$ y no pierde precisión.

Nerdamer es **simbólico**. Por eso $\frac{1}{3}$ se queda como $\frac{1}{3}$ y no como `0.3333...`, y puede seguir trabajando con la fracción sin redondear:

```nerdamer
1/3 + 1/4
```

**Resultado:** $\frac{7}{12}$ · ≈ 0.5833333333

Jaiden muestra primero el resultado exacto y, a su lado, la aproximación decimal (la píldora **≈**). Puedes apagarla en [Ajustes](/guia/ajustes), en la sección Cálculo.

:::: tip Ejercicio
Abre una celda nueva y escribe estas dos líneas:

```nerdamer
2^10
2^10/4
```

¿Qué resultado te da la segunda? ¿Por qué no aparece una aproximación decimal junto a ella?

::: details Ver la solución
La segunda da **256**. Es un entero exacto, así que no hace falta una aproximación decimal. Jaiden solo muestra la píldora **≈** cuando el resultado exacto no es un número sencillo, como una fracción o una raíz.
:::
::::

### Cómo se ve en una celda

En una celda de cálculo, cada línea es una instrucción y produce su propio resultado:

```nerdamer
f(x) = x^2 + 1
f(3)
diff(f(x), x)
```

- `f(x) = x^2 + 1` define una función. Jaiden la muestra como confirmación y la recuerda para las líneas siguientes.
- `f(3)` evalúa la función en 3: **$10$**.
- `diff(f(x), x)` calcula la derivada: **$2 \cdot x$**.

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

### Números y operaciones

Nerdamer respeta el orden de las operaciones de siempre: primero los paréntesis, después las potencias, luego la multiplicación y la división, y al final la suma y la resta.

```nerdamer
2 + 3 * 4
(2 + 3) * 4
10 / 4
```

- `2 + 3 * 4` → $14$
- `(2 + 3) * 4` → $20$
- `10 / 4` → $\frac{5}{2}$ · ≈ 2.5

Fíjate en el último: la división **no se redondea**. Nerdamer te da la fracción $\frac{5}{2}$ y, aparte, su aproximación decimal.

### Potencias y raíces

Las potencias se escriben con `^`:

```nerdamer
2^10
2^-3
-2^2
(-2)^2
2^3^2
```

- `2^10` → $1024$
- `2^-3` → $\frac{1}{8}$ · ≈ 0.125
- `-2^2` → $-4$. La potencia se calcula antes que el signo menos, igual que en matemáticas.
- `(-2)^2` → $4$. Con paréntesis, el signo entra en la potencia.
- `2^3^2` → $512$. Las potencias se agrupan de derecha a izquierda: es $2^{3^2} = 2^9$.

Las raíces cuadradas se escriben con `sqrt`. Nerdamer las deja en forma exacta siempre que puede:

```nerdamer
sqrt(2)^2
sqrt(12)
```

- `sqrt(2)^2` → $2$
- `sqrt(12)` → $2 \cdot \sqrt{3}$ · ≈ 3.464101615

### Fracciones y decimales

Nerdamer guarda las fracciones tal cual, así que no pierdes precisión:

```nerdamer
1/3
0.1 + 0.2
```

- `1/3` → $\frac{1}{3}$ · ≈ 0.3333333333
- `0.1 + 0.2` → $\frac{3}{10}$

En muchos lenguajes de programación, `0.1 + 0.2` da `0.30000000000000004`, porque los decimales se guardan con redondeo. Aquí el resultado es exactamente $\frac{3}{10}$.

:::: tip Ejercicio
¿Cuánto es `1/3 + 1/3 + 1/3`? ¿Y `0.1 * 3`?

::: details Ver la solución
- `1/3 + 1/3 + 1/3` → $1$
- `0.1 * 3` → $\frac{3}{10}$, exacto
:::
::::

### Constantes

`pi` es el número π y `e` es el número de Euler. Son constantes: Nerdamer las mantiene en forma simbólica y el decimal es solo una aproximación.

```nerdamer
pi
2*pi
e
e^2
pi/4 + pi/4
```

- `pi` → $\pi$ · ≈ 3.141592654
- `2*pi` → $2 \cdot \pi$ · ≈ 6.283185307
- `e` → $e$ · ≈ 2.718281828
- `e^2` → $e^{2}$ · ≈ 7.389056099
- `pi/4 + pi/4` → $\frac{\pi}{2}$ · ≈ 1.570796327

Más sobre los nombres reservados en [errores comunes](/guia/errores-comunes#nombres-reservados).

:::: tip Ejercicio
La longitud de una circunferencia de radio $r$ es $2\pi r$. ¿Cuánto mide una de radio 3?

::: details Ver la solución
```nerdamer
2*pi*3
```

Resultado: $6 \cdot \pi$ · ≈ 18.84955592
:::
::::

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

Un valor puede depender de otro. Con `b = a * 2`, `b` guarda el 6, no la expresión `a * 2`:

```nerdamer
a = 3
b = a * 2
b
```

- `a = 3` → Jaiden muestra $a = 3$
- `b = a * 2` → $b = 6$
- `b` → $6$

:::: tip Ejercicio
Define `r = 2` y calcula el área del círculo de radio `r`, que es $\pi r^2$.

::: details Ver la solución
```nerdamer
r = 2
pi*r^2
```

Resultado: $4 \cdot \pi$ · ≈ 12.56637061
:::
::::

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

Una función puede tener varias variables y puede usar a otra función. Con la `g` de arriba:

- `g(3, 4)` → $25$

:::: tip Ejercicio
Define `h(t) = 2*t + 1` y calcula `h(h(2))`.

::: details Ver la solución
```nerdamer
h(t) = 2*t + 1
h(h(2))
```

Resultado: $11$. Primero `h(2)` vale 5 y después `h(5)` vale 11.
:::
::::

## Matemáticas por temas

Las funciones de álgebra, cálculo, matrices y complejos tienen su propia página, con ejemplos y ejercicios:

| Tema | Funciones principales | Página |
| --- | --- | --- |
| Álgebra | `expand`, `factor`, `simplify`, `solve`, `solveEquations`, `roots`, `partfrac` | [Álgebra](/guia/algebra) |
| Cálculo | `diff`, `integrate`, `defint`, `limit`, `sum`, `product`, `taylor`, `nintegrate` | [Cálculo](/guia/calculo) |
| Matrices y vectores | `matrix`, `determinant`, `invert`, `transpose`, `dot`, `cross` | [Matrices y complejos](/guia/matrices-y-complejos) |
| Números complejos | `i` (o `j`), `sqrt(-4)`, `realpart`, `imagpart`, `abs`, `conjugate` | [Matrices y complejos](/guia/matrices-y-complejos) |

La lista completa de funciones, agrupada por tema, está en la [referencia de funciones](/referencia/funciones).

Las expresiones con matrices o con la unidad imaginaria no se pueden graficar ni integrar numéricamente: `plot`, `plot3d` y `nintegrate` muestran un error.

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

Calcula una integral definida con **cuadratura adaptativa** en Rust, con límites numéricos o infinitos, y devuelve el valor junto con una estimación del error. Ejemplos, cuándo usarla y el aviso que muestra Jaiden están en [Cálculo](/guia/calculo#integrales-numericas).

## Comentarios

Una línea que empieza con `#` se ignora. Los comentarios son solo de **línea completa**; no se pueden poner al final de una instrucción.

```text
# Esto es un comentario
f(x) = x^2   # ← esto NO es válido como comentario al final
```

## Mensajes de error

Los errores del motor se traducen al español, por ejemplo: «División por cero.», «Falta cerrar un paréntesis.», «La función 'foo' no está definida.», «La variable 'k' no tiene valor numérico».
