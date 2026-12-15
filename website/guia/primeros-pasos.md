# Primeros pasos

En esta página aprenderás lo básico de Jaiden recorriendo, celda por celda, la hoja de bienvenida que aparece la primera vez que abres la aplicación. Puedes volver a abrirla cuando quieras desde **Más → Hoja de bienvenida**, o reproducirla tú mismo en una hoja nueva (<kbd>Ctrl</kbd>+<kbd>N</kbd>).

## 1. Texto y matemáticas

La primera celda es de tipo **Markdown**. Mezcla texto con fórmulas en LaTeX entre signos de dólar:

```markdown
# Bienvenida a Jaiden

Por ejemplo, el teorema fundamental del cálculo:
$$\int_a^b f'(x)\,dx = f(b) - f(a)$$
```

Con un doble clic sobre un texto lo editas; con **Esc** o **Shift+Enter** vuelve a mostrarse renderizado.

## 2. Define una función

Las celdas de **cálculo** son las que ejecutan. Escribe esto y presiona **Shift+Enter**:

<SampleCell code="# Define una función
f(x) = x^3 - 3*x">

$$f\left(x\right) = x^{3}-3x$$

</SampleCell>

Las líneas que empiezan con `#` son comentarios. Definir una función no «calcula» nada: la guarda para que las demás celdas la usen.

## 3. Derivar e integrar

En la celda siguiente, cada línea es una instrucción independiente y cada una produce su resultado:

<SampleCell code="diff(f(x), x)
integrate(f(x), x)">

$$\frac{d}{dx} f\left(x\right) = 3 \cdot x^{2}-3$$

$$\int f\left(x\right)\, dx = \frac{x^{4}}{4}-\frac{3 \cdot x^{2}}{2}$$

</SampleCell>

Como las celdas **comparten estado**, `f` sigue disponible aunque esté definida en otra celda.

## 4. Resolver

<SampleCell code="# Puntos críticos
solve(diff(f(x), x), x)">

$$\operatorname{solve}\left(\frac{d}{dx} f\left(x\right),x\right) = \left\{-1,1\right\}$$

</SampleCell>

::: info Formato del resultado
Nerdamer devuelve las soluciones como un conjunto (`{-1, 1}`) y Jaiden lo muestra con llaves.
:::

## 5. Graficar

```text
plot(f(x), diff(f(x), x), x, -3, 3)
```

Grafica `f` y su derivada para $x \in [-3, 3]$ en un mismo gráfico, con leyenda. Con la rueda del mouse haces zoom, arrastrando lo mueves y con doble clic vuelves a la vista inicial. Detalles en [Gráficos](/guia/graficos).

Debajo, la hoja trae una **celda de gráfico**: el mismo tipo de dibujo, pero con un formulario en lugar del comando. Pulsa **Editar**, cambia una función o el rango y el gráfico se actualiza solo. Para crear una, usa **+ Gráfico** entre celdas; ver [Celda de gráfico](/guia/graficos#celda-de-grafico).

## 6. Integral numérica

```text
nintegrate(e^(-x^2), x, -inf, inf)
```

Calcula la integral gaussiana con límites infinitos. El resultado se muestra como un valor aproximado, junto a su estimación del error: aquí obtienes $\approx 1.7724538509$, es decir $\sqrt{\pi}$.

## 7. Guarda tu hoja

Presiona **Ctrl+S**. Se guarda como un archivo `.jaiden`. Cuando quieras compartirla como texto, **Archivo → Exportar Markdown…**; para un documento, <kbd>Ctrl</kbd>+<kbd>P</kbd> exporta a PDF. Todo está en [Hojas y exportación](/guia/hojas-y-exportacion). La hoja guardada aparece después en la [pantalla de inicio](/guia/inicio) (<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>H</kbd>), entre tus recientes.

## Atajos que conviene saber desde el principio

| Atajo | Acción |
| --- | --- |
| <kbd>Shift</kbd>+<kbd>Enter</kbd> | Ejecuta la celda y pasa a la siguiente |
| <kbd>Ctrl</kbd>+<kbd>Enter</kbd> | Ejecuta y se queda en la celda |
| <kbd>Alt</kbd>+<kbd>Enter</kbd> | Ejecuta e inserta una celda debajo |
| <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Enter</kbd> | Ejecuta toda la hoja |

::: tip ¿Te falta una función?
Abre **Más → Chuleta de funciones** en la barra superior. Tiene una tabla con ejemplos que puedes buscar; pulsa un ejemplo para copiarlo.
:::

La lista completa está en [Atajos de teclado](/referencia/atajos).

## Siguiente paso

Sigue con [Celdas](/guia/celdas) y [Sintaxis](/guia/sintaxis). Si algo no sale como esperabas, mira [Errores comunes](/guia/errores-comunes).
