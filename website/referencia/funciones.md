# Funciones

Referencia de las funciones que Jaiden autocompleta (todas son de [Nerdamer](https://nerdamer.com/documentation.html), salvo `plot`, `plot3d` y `nintegrate`) y de las que entiende el evaluador numérico de Rust, que usan `plot`, `plot3d` y `nintegrate`.

Nerdamer tiene más funciones que las del autocompletado. Si una de su [documentación](https://nerdamer.com/documentation.html) funciona en una celda, funciona en Jaiden; la excepción son `plot`, `plot3d` y `nintegrate`, que dependen del evaluador de Rust. Los ejemplos de las tablas muestran el resultado de Nerdamer en texto plano; en la hoja lo ves en LaTeX.

## Comandos propios de Jaiden

| Nombre | Uso | Descripción |
| --- | --- | --- |
| `plot` | `plot(f(x), g(x), x, xMin, xMax)` | Gráfico 2D. Ver [Gráficos](/guia/graficos). |
| `plot3d` | `plot3d(f(x,y), x, xMin, xMax, y, yMin, yMax)` | Superficie 3D z = f(x, y). Forma corta: `plot3d(f(x,y), x, y)`. Ver [Gráficos 3D](/guia/graficos#graficos-3d). |
| `nintegrate` | `nintegrate(f, x, a, b)` | Integral definida numérica. Acepta `inf` y `-inf`. |

## Alias

Nombres habituales que Nerdamer no tiene; Jaiden los traduce antes de calcular. Una función o variable tuya con el mismo nombre tiene prioridad.

| Alias | Equivale a |
| --- | --- |
| `re(z)`, `im(z)`, `conj(z)` | `realpart(z)`, `imagpart(z)`, `conjugate(z)` |
| `ln(x)` | `log(x)` |
| `log2(x)` | `log(x, 2)` |
| `sen(x)` | `sin(x)` |
| `deg2rad(x)`, `rad2deg(x)` | `radians(x)`, `degrees(x)` |

Una llamada a una función que no existe (ni en Nerdamer ni en Jaiden ni definida en la hoja) da un error, con una sugerencia si hay un nombre parecido. Ver [Funciones que no existen](/guia/errores-comunes#funciones-que-no-existen).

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
| `defint(f, x, a, b)` | Integral definida. Acepta `Infinity`. Exacta cuando la primitiva sirve y coincide con el valor numérico; si no, numérica y marcada como aproximada. Error si la integral no converge. Ver [Cálculo](/guia/calculo#calcular-una-integral-definida-con-defint) |
| `limit(f, x, a)` / `limit(f, x, a, left)` / `limit(f, x, a, right)` | Límite (por ambos lados, por la izquierda o por la derecha). Jaiden lo comprueba numéricamente; ver [Cálculo](/guia/calculo#calcular-un-limite-con-limit) |
| `sum(f, k, desde, hasta)` | Sumatoria. Una suma infinita que Nerdamer no resuelve se estima numéricamente si converge (resultado aproximado) |
| `product(f, k, desde, hasta)` | Productoria |
| `taylor(f, x, a, n)` | Serie de Taylor alrededor de `a`, hasta el orden `n` |
| `laplace(f, t, s)` | Transformada de Laplace. `laplace(t, t, s)` da `s^-2` |
| `ilt(F, s, t)` | Transformada inversa de Laplace. `ilt(1/s, s, t)` da `1` |

## Álgebra

| Función | Descripción |
| --- | --- |
| `solve(ecuación, x)` | Resolver una ecuación. `solve(x^2-4, x)` da `{2, -2}` |
| `solve(inecuación, x)` | Resolver una inecuación de una variable con `<`, `<=`, `>`, `>=` (polinomios, cocientes y `abs`). `solve(x^2-4 > 0, x)` da `x < -2 ∨ x > 2`. También sin `solve`. Ver [Álgebra](/guia/algebra#inecuaciones) |
| `solveEquations([eq1, eq2])` | Resolver un sistema. `solveEquations([x+y=3, x-y=1])` da `[{x => 2, y => 1}]` |
| `roots(p)` | Raíces de un polinomio. `roots(x^2-1)` da `[1, -1]` |
| `simplify(e)` | Simplificar. `simplify(sin(x)^2+cos(x)^2)` da `1` |
| `expand(e)` | Expandir. `expand((x+1)^2)` da `1+2*x+x^2` |
| `factor(e)` | Factorizar. `factor(x^2-1)` da `(1+x)*(-1+x)` |
| `partfrac(e, x)` | Fracciones parciales |
| `gcd(a, b)` | Máximo común divisor. `gcd(12, 18)` da `6` |
| `lcm(a, b)` | Mínimo común múltiplo. `lcm(4, 6)` da `12` |
| `coeffs(p, x)` | Coeficientes de un polinomio, del término independiente al de mayor grado. `coeffs(x^2+3*x+2, x)` da `[2, 3, 1]` |
| `deg(p)` | Grado de un polinomio. `deg(x^3+1)` da `3` |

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
| `log` | Logaritmo natural (también `ln`). `log(x, b)`: en base `b` |
| `log10` | Logaritmo en base 10 |
| `sqrt` | Raíz cuadrada |
| `cbrt` | Raíz cúbica |
| `nthroot(x, n)` | Raíz n-ésima. `nthroot(8, 3)` da `2` |

## Funciones numéricas y especiales

| Función | Descripción |
| --- | --- |
| `abs` | Valor absoluto |
| `sign` | Signo |
| `floor` | Parte entera inferior |
| `ceil` | Parte entera superior |
| `round` | Redondear |
| `min`, `max` | Mínimo y máximo de sus argumentos. `min(3,1,2)` da `1` |
| `mod(a, b)` | Resto de la división. `mod(7, 3)` da `1` |
| `factorial` | Factorial |
| `binom(n, k)` | Coeficiente binomial. `binom(5, 2)` da `10` |
| `erf` | Función de error |
| `gamma` | Función gamma |

## Matrices y vectores

| Función | Descripción |
| --- | --- |
| `matrix(fila, ...)` | Crear una matriz |
| `determinant(M)` | Determinante. Con `matrix([1,2],[3,4])` da `-2` |
| `invert(M)` | Inversa. Con la misma matriz da `matrix([-2, 1], [3/2, -1/2])` |
| `transpose(M)` | Transpuesta |
| `dot(u, v)` | Producto escalar. `dot([1,2],[3,4])` da `11` |
| `cross(u, v)` | Producto vectorial. `cross([1,0,0],[0,1,0])` da `[0, 0, 1]` |
| `trace(M)` | Traza |
| `rank(M)` | Rango |
| `charpoly(M)` / `charpoly(M, x)` | Polinomio característico $\det(\lambda I - M)$ (por defecto en `lambda`; si ya la usas como variable, en `x`). Sirve con matrices con símbolos |
| `eigenvalues(M)` | Autovalores de una matriz cuadrada, con su multiplicidad: `eigenvalues(matrix([2,1],[1,2]))` da `{1, 3}`. Exactos cuando Nerdamer los resuelve de forma legible (también complejos); si no, numéricos y con una nota que avisa de que son aproximados |
| `eigenvectors(M)` | Una base del espacio propio de cada autovalor. Exactos si los autovalores lo son; si no, numéricos de norma 1 y con nota |

`charpoly`, `eigenvalues` y `eigenvectors` se escriben como línea propia (no dentro de otra expresión ni en una asignación) y piden una matriz cuadrada.

## Estadística

| Función | Descripción |
| --- | --- |
| `mean(lista)` | Media. `mean([1,2,3])` da `2` |
| `median(lista)` | Mediana. `median([1,2,3])` da `2` |
| `stdev(lista)` | Desviación estándar poblacional (divide por n) |
| `variance(lista)` | Varianza poblacional (divide por n). `variance([1,2,3])` da `2/3` |

## Gráficos e integración numérica {#graficos-e-integracion-numerica}

`plot`, `plot3d` y `nintegrate` evalúan la expresión con un evaluador numérico propio, escrito en Rust, y no con Nerdamer. Antes, Nerdamer la expande: sustituye las funciones que definiste y pasa aparte las variables con valor numérico.

El evaluador entiende:

- Números (`2`, `2.5`, `1e-3`), variables, los operadores `+ - * / ^`, el menos unario, paréntesis y el factorial postfijo `!`.
- Las constantes `pi` y `e`.
- Las funciones de esta tabla:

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

Con una función que el evaluador no conoce, la celda muestra un error; reformula la expresión con funciones de esta tabla.

::: warning Números complejos y matrices
Una expresión con la unidad imaginaria o una matriz no es escalar-real, y `plot`, `plot3d` y `nintegrate` la rechazan con un mensaje.
:::
