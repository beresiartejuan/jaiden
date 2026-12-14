# Funciones

Jaiden usa las funciones de [Nerdamer](https://nerdamer.com/documentation.html). Esta página lista las que el editor **autocompleta** (con la descripción que ves al escribir), más el conjunto que entiende el evaluador numérico de Rust, que es el que usan `plot`, `plot3d` y `nintegrate`.

::: tip Hay más
Nerdamer tiene más funciones que las del autocompletado. Si una función de la [documentación de Nerdamer](https://nerdamer.com/documentation.html) funciona al escribirla en una celda, también funciona en Jaiden (salvo en `plot`, `plot3d` y `nintegrate`, que dependen del evaluador de Rust).
:::

## Atajos propios de Jaiden

| Nombre | Uso | Descripción |
| --- | --- | --- |
| `plot` | `plot(f(x), g(x), x, xMin, xMax)` | Gráfico 2D. Ver [Gráficos](/guia/graficos). |
| `plot3d` | `plot3d(f(x,y), x, xMin, xMax, y, yMin, yMax)` | Superficie 3D z = f(x, y). Forma corta: `plot3d(f(x,y), x, y)`. Ver [Gráficos 3D](/guia/graficos#graficos-3d). |
| `nintegrate` | `nintegrate(f, x, a, b)` | Integral definida numérica. Acepta `inf` y `-inf`. |

## Constantes

| Nombre | Descripción |
| --- | --- |
| `pi` | $\pi$ |
| `e` | Número de Euler |
| `inf` | Infinito (en `nintegrate`) |
| `i` | Unidad imaginaria (configurable; ver [ajustes](/guia/ajustes#unidad-imaginaria)) |

## Cálculo

| Función | Descripción |
| --- | --- |
| `diff(f, x, n)` | Derivada (de orden `n`, opcional) |
| `integrate(f, x)` | Integral indefinida |
| `defint(f, x, a, b)` | Integral definida simbólica |
| `limit(f, x, a)` | Límite |
| `sum(f, k, desde, hasta)` | Sumatoria |
| `product(f, k, desde, hasta)` | Productoria |
| `taylor(f, x, a, n)` | Serie de Taylor alrededor de `a`, hasta el orden `n` |
| `laplace` | Transformada de Laplace |
| `ilt` | Transformada inversa de Laplace |

## Álgebra

| Función | Descripción |
| --- | --- |
| `solve(ecuación, x)` | Resolver una ecuación |
| `solveEquations` | Resolver un sistema de ecuaciones: `solveEquations([x+y=3, x-y=1])` |
| `roots` | Raíces de un polinomio |
| `simplify` | Simplificar |
| `expand` | Expandir |
| `factor` | Factorizar |
| `partfrac` | Fracciones parciales |
| `gcd` | Máximo común divisor |
| `lcm` | Mínimo común múltiplo |
| `coeffs` | Coeficientes de un polinomio |
| `deg` | Grado de un polinomio |

## Trigonometría

| Función | Descripción |
| --- | --- |
| `sin`, `cos`, `tan` | Seno, coseno, tangente |
| `sec`, `csc`, `cot` | Secante, cosecante, cotangente |
| `asin`, `acos`, `atan` | Arcoseno, arcocoseno, arcotangente |
| `atan2` | Arcotangente de y/x (dos argumentos) |
| `sinh`, `cosh`, `tanh` | Seno, coseno y tangente hiperbólicos |
| `asinh`, `acosh`, `atanh` | Funciones hiperbólicas inversas |

## Exponenciales, logaritmos y raíces

| Función | Descripción |
| --- | --- |
| `exp` | Exponencial $e^x$ |
| `log` | Logaritmo natural |
| `log10` | Logaritmo en base 10 |
| `sqrt` | Raíz cuadrada |
| `cbrt` | Raíz cúbica |
| `nthroot` | Raíz n-ésima |

## Funciones numéricas y especiales

| Función | Descripción |
| --- | --- |
| `abs` | Valor absoluto |
| `sign` | Signo |
| `floor` | Parte entera inferior |
| `ceil` | Parte entera superior |
| `round` | Redondear |
| `min`, `max` | Mínimo, máximo |
| `mod` | Resto de la división |
| `factorial` | Factorial |
| `binom` | Coeficiente binomial |
| `erf` | Función de error |
| `gamma` | Función gamma |

## Matrices y vectores

Se crea una matriz con `matrix([1, 2], [3, 4])`.

| Función | Descripción |
| --- | --- |
| `matrix` | Crear una matriz |
| `determinant` | Determinante |
| `invert` | Inversa |
| `transpose` | Transpuesta |
| `dot` | Producto escalar |
| `cross` | Producto vectorial |
| `trace` | Traza |
| `rank` | Rango |

## Estadística

| Función | Descripción |
| --- | --- |
| `mean` | Media |
| `median` | Mediana |
| `stdev` | Desviación estándar |
| `variance` | Varianza |

## Gráficos e integración numérica {#graficos-e-integracion-numerica}

`plot`, `plot3d` y `nintegrate` no evalúan la expresión con Nerdamer sino con un evaluador numérico propio escrito en Rust. Antes, Nerdamer **expande** la expresión (las funciones que definiste se sustituyen y las variables con valor numérico se pasan aparte).

El evaluador entiende:

- Números (`2`, `2.5`, `1e-3`), variables, los operadores `+ - * / ^`, el menos unario, paréntesis y el factorial postfijo `!`.
- Las constantes `pi` y `e`.
- Estas funciones:

| Grupo | Funciones |
| --- | --- |
| Trigonométricas | `sin` `cos` `tan` `sec` `csc` `cot` |
| Trigonométricas inversas | `asin` `acos` `atan` `asec` `acsc` `acot` `atan2` |
| Hiperbólicas | `sinh` `cosh` `tanh` `sech` `csch` `coth` |
| Hiperbólicas inversas | `asinh` `acosh` `atanh` |
| Exponencial y logaritmos | `exp` `log` (`ln`) `log10` `log2` `pow` |
| Raíces y valor absoluto | `sqrt` `cbrt` `abs` |
| Redondeo y signo | `floor` `ceil` `trunc` `round` `sign` (`sgn`) |
| Especiales | `factorial` (`fact`) `gamma` `erf` `erfc` `sinc` |
| Dos argumentos | `min` `max` `mod` `atan2` `pow` |

Si usas en `plot`, `plot3d` o `nintegrate` una función que este evaluador no conoce, la celda muestra un error y puedes reformular la expresión con funciones de esta tabla.

::: warning Números complejos y matrices
Una expresión con la unidad imaginaria o una matriz no es escalar-real, y `plot`, `plot3d` y `nintegrate` la rechazan con un mensaje.
:::
