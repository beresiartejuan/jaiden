# Registro de cambios

Todos los cambios relevantes para quien usa Jaiden. El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y el proyecto usa [versionado semántico](https://semver.org/lang/es/). La versión con enlaces está en las [Novedades](https://beresiartejuan.github.io/jaiden/novedades) de la documentación.

## [0.7.1] - 2026-12-15

### Cambiado

- Mejoras internas de código y documentación; sin cambios de comportamiento.
- La documentación se revisó para que coincida con la interfaz de la 0.7.0 (menús Archivo y Más, menú de acciones de la celda) y se añadió la página de Novedades.

## [0.7.0] - 2026-12-15

### Añadido

- Celdas aisladas: contexto en blanco que no ve ni modifica las variables de las demás.
- Indicadores de carga al abrir, guardar y exportar.

### Cambiado

- Barra superior agrupada: menú **Archivo** (nueva, abrir, 6 recientes, guardar, guardar como, exportar PDF y Markdown), **Ejecutar todo** (pasa a **Detener** con contador) y menú **Más** (ajustes, tema, chuleta de funciones y hoja de bienvenida). Por debajo de 720 px, Deshacer y Rehacer pasan a **Más**.
- Celdas con menos elementos visibles: menú ⋯ con Convertir, Aislar, Duplicar y Eliminar.
- Asistente, ajustes, pantalla de inicio y diálogos con el mismo estilo visual.
- Al arrancar, la barra muestra la marca en lugar de los controles de una hoja vacía.

### Eliminado

- El botón **Ayuda** como menú aparte; sus opciones están en **Más**.

## [0.6.0] - 2026-12-14

### Añadido

- Asistente de IA con herramientas (insertar, editar, borrar y ejecutar celdas, evaluar, consultar la web) y permisos granulares.
- Pantalla de inicio con recientes, fijadas y grupos de hojas.
- Chuleta de funciones con ejemplos y buscador.

### Cambiado

- El PDF sigue el tema oscuro de la aplicación.

## [0.5.0] - 2026-12-14

### Añadido

- Formato `.jaiden` v2 estable y asociación de archivos en Linux.

### Cambiado

- «Aprende Nerdamer» se integra en la guía de uso; documentación con barra lateral unificada.

## [0.3.0] - 2026-12-14

No hubo versión 0.4.0.

### Añadido

- Cálculo en segundo plano con botón Detener, errores en español y ajuste «Nombres protegidos».
- Autoguardado y recuperación, deshacer y rehacer, archivos recientes y hoja de bienvenida.
- Hojas comprimidas con gzip y llaves del asistente en archivo local (opcional).

### Cambiado

- Más rendimiento en hojas largas y gráficos 3D.

## [0.2.0] - 2026-12-14

### Añadido

- Gráficos 3D con `plot3d`.
- Asistente de IA (servicios compatibles con OpenAI y Anthropic).
- Zoom vertical en los gráficos y diálogo de tres opciones al crear o abrir con cambios.

## [0.1.0] - 2026-12-14

### Añadido

- Primera versión: celdas de cálculo y de texto sobre Nerdamer, gráficos 2D, integración numérica en Rust, hojas `.jaiden`, exportación a Markdown y PDF, paquetes para Linux.

[0.7.1]: https://github.com/beresiartejuan/jaiden/compare/v0.7.0...HEAD
[0.7.0]: https://github.com/beresiartejuan/jaiden/compare/v0.6.0...v0.7.0
[0.6.0]: https://github.com/beresiartejuan/jaiden/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/beresiartejuan/jaiden/compare/v0.3.0...v0.5.0
[0.3.0]: https://github.com/beresiartejuan/jaiden/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/beresiartejuan/jaiden/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/beresiartejuan/jaiden/releases/tag/v0.1.0
