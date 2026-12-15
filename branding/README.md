# Identidad gráfica de Jaiden

Colores de la marca: fondo `#0A0A0A`, cuervo `#171719` (muy sutil sobre el fondo) y morado `#7B3CC8` (ala, línea y punto).

| Archivo | Uso |
| --- | --- |
| `logo-cuervo.svg` | Original entregado (con metadatos C2PA). No se edita; de él derivan los demás. |
| `jaiden-icon.svg` | Icono cuadrado de la aplicación. Fuente de `src-tauri/icons/*` (`pnpm tauri icon branding/jaiden-icon.svg`), del `apple-touch-icon` y de la imagen Open Graph. |
| `jaiden-icon-small.svg` | Variante para 16 a 48 px: cuervo aclarado a `#3A3A44` y recorte más ajustado, porque `#171719` sobre `#0A0A0A` desaparece al reducir. Se usa en `32x32.png`, `Square30x30Logo.png`, `Square44x44Logo.png`, las tallas pequeñas de `icon.ico` y el favicon. |
| `jaiden-mark.svg` | Marca sin fondo para la interfaz: el cuervo usa `currentColor` y el morado `var(--jaiden-purple, #7B3CC8)`. Se carga en `src/lib/components/Mark.svelte`. |
| `jaiden-mark-light.svg` / `jaiden-mark-dark.svg` | Marca con colores fijos para fondos claros / oscuros, donde no se puede usar `currentColor` (README, logo de la web). |

En la aplicación, `--jaiden-purple` vale `#7B3CC8` en el tema claro y `#A877EA` en el oscuro (más contraste) y es la fuente única del color de acento (`--accent`). Los derivados llevan los metadatos eliminados y las coordenadas redondeadas a una décima.
