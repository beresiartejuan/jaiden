---
layout: home
title: Jaiden
titleTemplate: Un cuaderno de matemáticas ligero

hero:
  name: Jaiden
  text: Un cuaderno de matemáticas ligero
  tagline: Escribe expresiones, obtén resultados exactos en LaTeX y grafica funciones. Una especie de «Mathematica lite» de escritorio, rápida y sin vueltas, construida sobre Nerdamer.
  actions:
    - theme: brand
      text: Empezar
      link: /guia/introduccion
    - theme: alt
      text: Instalación
      link: /guia/instalacion
    - theme: alt
      text: GitHub
      link: https://github.com/beresiartejuan/jaiden

features:
  - icon: ∫
    title: Cálculo simbólico con Nerdamer
    details: Derivadas, integrales, límites, sumatorias, ecuaciones, matrices y más. Los resultados son exactos y se muestran en LaTeX, con su aproximación decimal al lado.
    link: /guia/sintaxis
    linkText: Ver la sintaxis
  - icon: 📈
    title: Gráficos 2D rápidos en Rust
    details: El muestreo de las curvas lo hace Rust, con refinamiento adaptativo y corte limpio en las discontinuidades. Zoom con la rueda, mover arrastrando, exportar a PNG.
    link: /guia/graficos
    linkText: Ver los gráficos
  - icon: ≈
    title: Integración numérica
    details: "Cuando Nerdamer no puede resolver una integral de forma simbólica, nintegrate la calcula con cuadratura adaptativa, incluso con límites infinitos, y te da la estimación del error."
    link: /guia/sintaxis#integrales-numericas
    linkText: Ver nintegrate
  - icon: 📓
    title: Hojas .jaiden
    details: Una hoja es un archivo JSON simple y legible con celdas de texto y de cálculo. Guarda, abre y versiona tus cuadernos con Git sin dolores de cabeza.
    link: /referencia/formato-jaiden
    linkText: Ver el formato
  - icon: 📄
    title: Exportar a Markdown y PDF
    details: Markdown con las fórmulas en LaTeX y los gráficos como PNG en una carpeta aparte, y PDF listo para compartir. También puedes importar Markdown de vuelta.
    link: /guia/hojas-y-exportacion
    linkText: Ver la exportación
  - icon: 𝑗
    title: Unidad imaginaria configurable
    details: Usa i o j (o el símbolo que prefieras) para √−1. Si vienes de ingeniería eléctrica, deja i libre como variable y trabaja con j.
    link: /guia/ajustes#unidad-imaginaria
    linkText: Ver los ajustes
  - icon: 🧠
    title: Límite de memoria
    details: En Linux puedes ponerle un tope de RAM a toda la aplicación mediante cgroups de systemd, y ver el uso en vivo. Ideal para laptops justas de recursos.
    link: /guia/ajustes#limite-de-memoria
    linkText: Ver cómo funciona
---
