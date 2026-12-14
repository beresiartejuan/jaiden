# Matrices y complejos

Esta página trata de dos temas que aparecen a menudo en cursos de álgebra lineal: las matrices (y los vectores) y los números complejos.

## Matrices

Una matriz se crea con `matrix`, escribiendo cada fila como una lista entre corchetes:

```nerdamer
A = matrix([1, 2], [3, 4])
determinant(A)
invert(A)
transpose(A)
A * A
```

- `A = matrix([1, 2], [3, 4])` → define `A`
- `determinant(A)` → $-2$
- `invert(A)` → `matrix([-2, 1], [3/2, -1/2])`
- `transpose(A)` → `matrix([1, 3], [2, 4])`
- `A * A` → `matrix([7, 10], [15, 22])`

Las matrices se muestran en la notación de Nerdamer, así que el resultado se lee como `matrix(...)`, con una lista por fila.

- `determinant` calcula el determinante.
- `invert` calcula la inversa. Si la matriz no tiene inversa, Nerdamer da un error.
- `transpose` intercambia filas y columnas.
- `*` multiplica matrices y `^` eleva una matriz a una potencia: `A^2` da lo mismo que `A * A`.

:::: tip Ejercicio
Calcula el determinante de `matrix([2, 0], [0, 5])`.

::: details Ver la solución
```nerdamer
determinant(matrix([2, 0], [0, 5]))
```

Resultado: $10$
:::
::::

## Vectores

Un vector se escribe como una lista entre corchetes, sin `matrix`:

```nerdamer
dot([1, 2, 3], [4, 5, 6])
cross([1, 0, 0], [0, 1, 0])
```

- `dot([1, 2, 3], [4, 5, 6])` → $32$, el producto escalar
- `cross([1, 0, 0], [0, 1, 0])` → `[0, 0, 1]`, el producto vectorial

## Números complejos

Nerdamer trabaja con números complejos usando la letra `i`, que cumple $i^2 = -1$:

```nerdamer
sqrt(-4)
i^2
(1 + 2*i)*(3 - i)
```

- `sqrt(-4)` → $2 \cdot i$
- `i^2` → $-1$
- `(1 + 2*i)*(3 - i)` → $5+5 \cdot i$

Otras funciones útiles:

```nerdamer
abs(3 + 4*i)
conjugate(3 + 4*i)
realpart(3 + 4*i)
imagpart(3 + 4*i)
```

- `abs(3 + 4*i)` → $5$, el módulo
- `conjugate(3 + 4*i)` → $3-4 \cdot i$
- `realpart(3 + 4*i)` → $3$, la parte real
- `imagpart(3 + 4*i)` → $4$, la parte imaginaria

Las soluciones complejas aparecen solas cuando una ecuación no tiene soluciones reales:

```nerdamer
solve(x^2 + 1 = 0, x)
solve(x^2 - 2*x + 5, x)
```

- `solve(x^2 + 1 = 0, x)` → $\left\{i,-i\right\}$
- `solve(x^2 - 2*x + 5, x)` → $\left\{\left(\frac{1}{2}\right) \cdot \left(2+4 \cdot i\right),\left(\frac{1}{2}\right) \cdot \left(2-4 \cdot i\right)\right\}$, es decir, $1+2i$ y $1-2i$

La fórmula de Euler también funciona:

```nerdamer
e^(i*pi) + 1
```

Resultado: $0$

:::: tip Ejercicio
Calcula $(2 + 3i)(2 - 3i)$. ¿Qué tipo de número es el resultado?

::: details Ver la solución
```nerdamer
(2 + 3*i)*(2 - 3*i)
```

Resultado: $13$. Como la parte imaginaria se anula, el resultado es un número real.
:::
::::

### Cambiar la `i` por `j`

En ingeniería eléctrica la letra `i` representa la corriente, así que se usa `j` para la unidad imaginaria. Puedes cambiarlo en **Ajustes**, en la sección Cálculo, en *Unidad imaginaria*. Con `j` activada, la unidad se escribe así:

```nerdamer
sqrt(-4)
(1 + 2*j)*(3 - j)
```

- `sqrt(-4)` → $2 \cdot j$
- `(1 + 2*j)*(3 - j)` → $5+5 \cdot j$

Además, con `j` como unidad, la letra `i` queda libre y puedes usarla como una variable normal. Más detalles en [ajustes](/guia/ajustes#unidad-imaginaria).

::: info Las expresiones complejas no se grafican
Un resultado con la unidad imaginaria no se puede dibujar con `plot` ni calcular con `nintegrate`. Jaiden te avisa con un mensaje de error.
:::
