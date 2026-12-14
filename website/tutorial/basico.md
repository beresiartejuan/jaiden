# Lo básico

Esta página cubre lo que usarás en casi cualquier cálculo: números, operaciones, potencias, constantes, variables y funciones. Si ya te manejas con eso, puedes saltar a [Álgebra](/tutorial/algebra).

## Números y operaciones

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

## Potencias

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
sqrt(8)
sqrt(2)^2
sqrt(12)
```

- `sqrt(8)` → $2 \cdot \sqrt{2}$ · ≈ 2.828427125
- `sqrt(2)^2` → $2$
- `sqrt(12)` → $2 \cdot \sqrt{3}$ · ≈ 3.464101615

## Fracciones exactas y decimales

Nerdamer guarda las fracciones tal cual, así que no pierdes precisión:

```nerdamer
1/3
1/3 + 1/4
0.1 + 0.2
```

- `1/3` → $\frac{1}{3}$ · ≈ 0.3333333333
- `1/3 + 1/4` → $\frac{7}{12}$ · ≈ 0.5833333333
- `0.1 + 0.2` → $\frac{3}{10}$

En muchos lenguajes de programación, `0.1 + 0.2` da `0.30000000000000004`, porque los decimales se guardan con redondeo. Aquí el resultado es exactamente $\frac{3}{10}$.

:::: tip Ejercicio
¿Cuánto es `1/3 + 1/3 + 1/3`? ¿Y `0.1 * 3`?

::: details Ver la solución
- `1/3 + 1/3 + 1/3` → $1$
- `0.1 * 3` → $\frac{3}{10}$, exacto
:::
::::

## Constantes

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

No puedes asignar valores a `pi` ni a `e`. Más detalles en [errores comunes](/tutorial/errores-comunes#nombres-reservados).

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

Asignas un valor con `=`:

```nerdamer
a = 3
b = a * 2
b
```

- `a = 3` → Jaiden muestra $a = 3$
- `b = a * 2` → $b = 6$
- `b` → $6$

El valor se calcula al asignar: `b` guarda el 6, no la expresión `a * 2`. Un nombre de variable empieza con una letra o con guion bajo, y puede contener letras, números y guion bajo.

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

## Funciones

Defines una función con `nombre(variable) = expresión`. Después la usas como cualquier otro valor:

```nerdamer
f(x) = x^2 + 1
f(3)
f(x)
```

- `f(x) = x^2 + 1` → $f\left(x\right) = x^{2}+1$
- `f(3)` → $10$
- `f(x)` → $x^{2}+1$

Una función puede tener varias variables y puede usar a otra función:

```nerdamer
g(x, y) = x^2 + y^2
g(3, 4)
```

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
