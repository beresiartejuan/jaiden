---
description: Qué es Jaiden, cómo está construido, para quién es y qué límites tiene.
---

# Introducción

Jaiden es un cuaderno de matemáticas para Linux y Windows. Una hoja es una lista de celdas: en unas escribes expresiones y las ejecutas, y en otras escribes texto con fórmulas. Los resultados salen en LaTeX, exactos, y los gráficos 2D y 3D aparecen en la misma hoja.

<SampleCell code="f(x) = x^3 - 3*x
diff(f(x), x)
integrate(f(x), x)">

$$f\left(x\right) = x^{3}-3x$$

$$\frac{d}{dx} f\left(x\right) = 3 \cdot x^{2}-3$$

$$\int f\left(x\right)\, dx = \frac{x^{4}}{4}-\frac{3 \cdot x^{2}}{2}$$

</SampleCell>

## Cómo funciona por dentro

Jaiden es una aplicación de escritorio hecha con [Tauri 2](https://tauri.app), [Svelte 5](https://svelte.dev) y Rust. El cálculo simbólico lo hace [Nerdamer](https://nerdamer.com) 2.1, un motor de álgebra escrito en JavaScript. Rust se ocupa de lo que conviene que sea rápido: muestrear las curvas de los gráficos, la integración numérica y leer y escribir archivos.

El lenguaje de una celda de cálculo es el de Nerdamer más cuatro añadidos: asignar variables (`a = 3`), definir funciones (`f(x) = x^2`), `plot`/`plot3d` y `nintegrate`. La [guía de sintaxis](/guia/sintaxis) los cubre todos.

## Resultados exactos

Nerdamer trabaja con la forma exacta de los números. `1/3 + 1/4` da $\frac{7}{12}$ y `sqrt(8)` da $2\sqrt{2}$. Cuando el resultado exacto no es un entero, Jaiden añade al lado su aproximación decimal (la píldora ≈). La [sintaxis](/guia/sintaxis#simbolico-frente-a-numerico) explica la diferencia entre cálculo simbólico y numérico.

## Qué incluye

| Área | Qué incluye |
| --- | --- |
| Cálculo simbólico | Derivadas, integrales, límites, sumatorias, series de Taylor, ecuaciones y sistemas, factorización, matrices, transformada de Laplace, estadística básica. Lista en [funciones](/referencia/funciones) y en **Más → Chuleta de funciones**. |
| Gráficos | Curvas 2D con zoom y desplazamiento que vuelven a muestrear, superficies 3D que giras con el ratón, celda de gráfico con formulario y deslizadores para constantes, exportación a PNG. Ver [gráficos](/guia/graficos). |
| Integración numérica | `nintegrate` con límites finitos o infinitos y estimación del error. |
| Hojas | Archivos `.jaiden`, importar y exportar Markdown, exportar a PDF, pantalla de inicio con recientes, fijadas y grupos. Ver [hojas y exportación](/guia/hojas-y-exportacion) y [pantalla de inicio](/guia/inicio). |
| Asistente de IA | Un chat que lee tu hoja y, con los permisos que configures, inserta, edita o ejecuta celdas, evalúa expresiones y consulta páginas web. Usa un servicio de IA que conectas tú. Ver [asistente](/guia/asistente). |
| Ajustes | Precisión decimal, rango de gráficos, tema, compresión de hojas, unidad imaginaria (`i` o `j`), límite de memoria y valores para hojas nuevas. Ver [ajustes](/guia/ajustes). |

Las hojas son archivos locales y no hace falta una cuenta. Un archivo `.jaiden` es un JSON legible, descrito en el [formato](/referencia/formato-jaiden). Qué datos salen del equipo, y cuándo, se explica en [Privacidad](/privacidad).

## Límites

Jaiden está en beta y es pequeño. La potencia simbólica es la de Nerdamer: algunas integrales y ecuaciones difíciles no se resuelven de forma simbólica, y en ese caso [`nintegrate`](/guia/calculo#integrales-numericas) calcula el valor numérico de una integral definida. Los gráficos 2D son de funciones $y = f(x)$ y los 3D de superficies $z = f(x, y)$; no hay curvas paramétricas ni superficies implícitas. Las matrices y los números complejos no se pueden graficar.

## Siguiente paso

[Descarga Jaiden](/guia/descargar) y sigue los [primeros pasos](/guia/primeros-pasos).
