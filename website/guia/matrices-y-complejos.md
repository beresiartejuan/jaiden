---
description: Cómo crear matrices y vectores, calcular determinantes e inversas, y trabajar con números complejos en Jaiden.
---

# Matrices y complejos

Guías para operar con matrices, vectores y números complejos. Las expresiones con matrices o con la unidad imaginaria no se pueden graficar.

## Crear una matriz y operar con ella

`matrix` recibe cada fila como una lista entre corchetes:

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

## Multiplicar vectores

Un vector es una lista entre corchetes, sin `matrix`:

```nerdamer
dot([1, 2, 3], [4, 5, 6])
cross([1, 0, 0], [0, 1, 0])
```

- `dot([1, 2, 3], [4, 5, 6])` → $32$, el producto escalar
- `cross([1, 0, 0], [0, 1, 0])` → `[0, 0, 1]`, el producto vectorial

## Calcular con números complejos

La unidad imaginaria es `i`, con $i^2 = -1$:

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

Cuando una ecuación no tiene soluciones reales, `solve` devuelve las complejas:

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

### Usar `j` en lugar de `i`

En electrotecnia `i` es la corriente y la unidad imaginaria es `j`. Cámbiala en **Ajustes**, sección Cálculo, *Unidad imaginaria*. Con `j`:

```nerdamer
sqrt(-4)
(1 + 2*j)*(3 - j)
```

- `sqrt(-4)` → $2 \cdot j$
- `(1 + 2*j)*(3 - j)` → $5+5 \cdot j$

Con `j` como unidad, `i` queda libre como variable normal. Más detalles en [ajustes](/guia/ajustes#unidad-imaginaria).

::: info Las expresiones complejas no se grafican
`plot` y `nintegrate` con la unidad imaginaria muestran un error.
:::
