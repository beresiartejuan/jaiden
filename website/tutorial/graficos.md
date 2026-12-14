# Gráficos

En Jaiden, un gráfico se dibuja con `plot` dentro de una celda de cálculo. Nerdamer no dibuja nada por sí mismo: Nerdamer simplifica la expresión y Jaiden la calcula punto por punto para trazar la curva.

## Dibujar una función

`plot(expresión, variable, mínimo, máximo)` dibuja la función para la variable entre el mínimo y el máximo:

```nerdamer
plot(x^2, x, -3, 3)
```

Jaiden no muestra texto como resultado: dibuja la curva en la salida de la celda, con una leyenda en la que cada función aparece escrita en matemáticas.

Puedes dibujar varias funciones en el mismo gráfico. Cada una aparece con su color:

```nerdamer
plot(sin(x), cos(x), x, -pi, pi)
```

Los límites pueden ser expresiones numéricas, como `-pi` o `2*pi`. Si omites el rango, Jaiden usa el que tienes en [Ajustes](/guia/ajustes#graficos), que por defecto es de -10 a 10.

## Funciones que ya definiste

Puedes usar en `plot` las funciones que definiste antes:

```nerdamer
f(x) = x^3 - 3*x
plot(f(x), diff(f(x), x), x, -3, 3)
```

Aquí se dibujan a la vez la función $f$ y su derivada, para ver dónde crece y decrece.

Las variables con un valor numérico también se usan. Si defines `a = 2` en una línea anterior, `plot(a*sin(x), x, -pi, pi)` dibuja $2\sin(x)$.

::: tip Un detalle útil
Si asignaste un valor a la variable del gráfico (por ejemplo, `x = 3`), `plot` la ignora solo para ese gráfico y sigue dibujando en función de `x`.
:::

## Superficies en 3D

Con `plot3d` dibujas funciones de **dos** variables: $z = f(x, y)$ es una superficie. Indicas la variable de `x` con su rango y la de `y` con el suyo:

```nerdamer
plot3d(x^2 + y^2, x, -2, 2, y, -2, 2)
```

Verás un cuenco: $z$ crece a medida que te alejas del centro. Arrastra el ratón para girarlo, usa la rueda para acercarte y haz doble clic para volver a la vista inicial.

Puedes dibujar varias superficies a la vez, cada una con su color y su nombre en la leyenda:

```nerdamer
plot3d(x^2 + y^2, x*y, x, -2, 2, y, -2, 2)
```

Si no quieres escribir los rangos, usa la forma corta. Entonces Jaiden usa el rango por defecto de Ajustes en los dos ejes:

```nerdamer
plot3d(sin(x)*cos(y), x, y)
```

::: tip Malla y recorte
El botón **Malla** superpone una rejilla de alambre a la superficie, útil para ver su forma. Si la función se dispara cerca de un punto (por ejemplo, $1/(x^2+y^2)$ junto al origen), Jaiden recorta esos picos para que el resto de la superficie se vea bien. Las zonas donde la función no existe quedan como agujeros.
:::

:::: tip Ejercicio
Dibuja la **silla de montar** $z = x^2 - y^2$ entre -2 y 2 en los dos ejes. ¿Sube o baja la superficie en el centro, $(0, 0)$, si te mueves en la dirección de $x$? ¿Y en la de $y$?

::: details Ver la solución
```nerdamer
plot3d(x^2 - y^2, x, -2, 2, y, -2, 2)
```

La superficie sube en la dirección de $x$ y baja en la de $y$. En el centro, $(0, 0)$, hay un **punto de silla**: ni máximo ni mínimo. Gira la vista con el ratón y prueba también el botón **Malla** para verlo mejor.
:::
::::

Más detalles, como el zoom, la exportación a PNG y los cortes en discontinuidades, están en la [guía de gráficos](/guia/graficos).
