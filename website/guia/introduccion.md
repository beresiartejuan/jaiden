# Introducción

**Jaiden** es un cuaderno de matemáticas de escritorio, ligero y rápido. Es una especie de «Mathematica lite»: escribes expresiones en celdas, las ejecutas y obtienes resultados **exactos** en LaTeX, junto con gráficos 2D y 3D, integrales numéricas y texto en Markdown, todo en el mismo documento.

<SampleCell code="f(x) = x^3 - 3*x
diff(f(x), x)
integrate(f(x), x)">

$$f\left(x\right) = x^{3}-3x$$

$$\frac{d}{dx} f\left(x\right) = 3 \cdot x^{2}-3$$

$$\int f\left(x\right)\, dx = \frac{x^{4}}{4}-\frac{3 \cdot x^{2}}{2}$$

</SampleCell>

## Qué es

Jaiden es una aplicación de escritorio construida con [Tauri 2](https://tauri.app), [Svelte 5](https://svelte.dev) y Rust. Por dentro usa [Nerdamer](https://nerdamer.com) (versión 2.1), un motor de álgebra computacional escrito en JavaScript, para todo el cálculo simbólico. Rust se encarga de lo que conviene que sea rápido: el muestreo de las curvas de los gráficos, la integración numérica y la lectura y escritura de archivos.

No inventa un lenguaje nuevo. Lo que escribes en una celda de cálculo son expresiones de Nerdamer más unos pocos atajos: asignar variables, definir funciones, `plot(...)` y `nintegrate(...)`. Eso es todo lo que tienes que aprender; está en la [guía de sintaxis](/guia/sintaxis).

## Por qué existe

- **Resultados exactos.** `1/3 + 1/4` da $\frac{7}{12}$, no `0.5833333`. Si quieres la aproximación decimal, aparece al lado.
- **Ligero.** Abre rápido, no necesita una instalación gigante ni una cuenta, y trabaja con archivos locales.
- **Un documento, no una consola.** Mezclas texto, fórmulas, cálculo y gráficos en una hoja que puedes guardar, versionar y exportar a Markdown o PDF.
- **Tus datos son tuyos.** Una hoja `.jaiden` es un JSON legible; el [formato](/referencia/formato-jaiden) es simple y está documentado.

## Qué puede hacer

| Área | Qué incluye |
| --- | --- |
| Cálculo simbólico | Derivadas, integrales, límites, sumatorias, series de Taylor, ecuaciones y sistemas, factorización, matrices, transformada de Laplace, estadística básica. Ver [funciones](/referencia/funciones) o la chuleta de funciones en **Más → Chuleta de funciones**. |
| Gráficos | Varias curvas por gráfico, zoom y desplazamiento con re-muestreo en vivo, corte de líneas en discontinuidades, superficies 3D que giras con el ratón (`plot3d`), exportación a PNG. Ver [gráficos](/guia/graficos). |
| Integración numérica | `nintegrate` con límites finitos o infinitos y estimación del error. |
| Hojas | Formato `.jaiden`, abrir y guardar, importar y exportar Markdown, exportar a PDF, y una pantalla de inicio con hojas recientes, fijadas y grupos. Ver [hojas y exportación](/guia/hojas-y-exportacion) y [pantalla de inicio](/guia/inicio). |
| Asistente de IA | Un chat que lee tu hoja y puede insertar, editar o ejecutar celdas, evaluar expresiones y consultar páginas web, cada cosa con los permisos que tú configuras. Usa tu propio servicio de IA. Ver [asistente](/guia/asistente). |
| Configuración | Precisión decimal, rango de gráficos, tema, compresión de hojas, unidad imaginaria (`i` o `j`), límite de memoria y predeterminados para hojas nuevas. Ver [ajustes](/guia/ajustes). |

## Qué no es

Jaiden es joven y deliberadamente pequeño. No es un reemplazo completo de Mathematica ni de Maple: la potencia simbólica es la de Nerdamer, así que algunas integrales o ecuaciones difíciles no se resolverán de forma simbólica (en ese caso, [`nintegrate`](/guia/calculo#integrales-numericas) suele salvarte). Los gráficos 2D son de funciones de una variable, y los 3D, de superficies $z = f(x, y)$.

## Siguiente paso

[Descarga Jaiden](/guia/descargar) y sigue con los [primeros pasos](/guia/primeros-pasos).

::: tip ¿Nunca usaste Nerdamer? Empieza aquí
La sección [Sintaxis](/guia/sintaxis#que-es-nerdamer) explica desde cero el motor que hay detrás de Jaiden, con ejemplos que puedes probar en una celda. Después, [Álgebra](/guia/algebra) y [Cálculo](/guia/calculo) amplían con más funciones.
:::
