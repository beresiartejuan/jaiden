# Aprende Nerdamer

Esta sección es para quien **nunca ha oído hablar de Nerdamer**. No necesitas saber programar ni matemáticas avanzadas: basta con entender qué hace el motor que hay detrás de Jaiden y cómo se escribe cada cosa. Los ejemplos están comprobados con el mismo motor, así que puedes pegarlos tal cual en una celda de cálculo.

## Qué es Nerdamer

[Nerdamer](https://nerdamer.com) es una **biblioteca de JavaScript** para álgebra simbólica. Dicho de forma sencilla: es una calculadora que trabaja con letras y símbolos, no solo con números. Puede derivar, integrar, factorizar, resolver ecuaciones o multiplicar matrices.

**Jaiden usa Nerdamer por dentro** para todo el cálculo simbólico. Tú escribes la expresión en una celda, Nerdamer la calcula y Jaiden la muestra con formato matemático. No tienes que instalar nada más: Nerdamer ya viene incluido en la aplicación.

Lo que aprendes aquí es lo que puedes escribir en una celda. La [guía de sintaxis](/guia/sintaxis) es la chuleta rápida; estas páginas explican el porqué y dan ejemplos.

## Simbólico frente a numérico

Hay dos maneras de calcular con una computadora:

- **Numérico**: trabaja con aproximaciones decimales. Es rápido, pero siempre redondea: $\sqrt{2}$ se convierte en `1.41421356...`.
- **Simbólico**: trabaja con la forma exacta. $\sqrt{2}$ se queda como $\sqrt{2}$ y no pierde precisión.

Nerdamer es **simbólico**. Por eso $\frac{1}{3}$ se queda como $\frac{1}{3}$ y no como `0.3333...`, y puede seguir trabajando con la fracción sin redondear:

```nerdamer
1/3 + 1/4
```

**Resultado:** $\frac{7}{12}$ · ≈ 0.5833333333

Jaiden muestra primero el resultado exacto y, a su lado, la aproximación decimal (la píldora **≈**). Puedes apagarla en [Ajustes](/guia/ajustes), en la sección Cálculo.

## Cómo se ve en una celda de Jaiden

En una celda de cálculo, cada línea es una instrucción y produce su propio resultado:

```nerdamer
f(x) = x^2 + 1
f(3)
diff(f(x), x)
```

- `f(x) = x^2 + 1` define una función. Jaiden la muestra como confirmación y la recuerda para las líneas siguientes.
- `f(3)` evalúa la función en 3: **$10$**.
- `diff(f(x), x)` calcula la derivada: **$2 \cdot x$**.

Las celdas comparten lo que defines. Una función o una variable creada en una celda sirve también en las celdas de más abajo.

## Qué vas a aprender

- [Lo básico](/tutorial/basico): números, operaciones, potencias, constantes, variables y funciones.
- [Álgebra](/tutorial/algebra): expandir, factorizar, simplificar, resolver ecuaciones y sistemas.
- [Cálculo](/tutorial/calculo): derivadas, integrales, límites, sumas y series de Taylor.
- [Matrices y complejos](/tutorial/matrices-y-complejos): matrices, vectores y el número $i$.
- [Gráficos](/tutorial/graficos): cómo dibujar funciones con `plot` y superficies 3D con `plot3d`.
- [Errores comunes](/tutorial/errores-comunes): las trampas más frecuentes y cómo evitarlas.

Puedes leerlas en orden o ir directamente a la que necesites.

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
