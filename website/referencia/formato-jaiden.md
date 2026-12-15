# Formato .jaiden

El formato `.jaiden` es un estándar **abierto y estable**: una hoja es un documento **JSON** (UTF-8), opcionalmente comprimido con gzip. Esta página describe la **versión 2**; la especificación normativa completa vive en [`docs/FORMAT.md`](https://github.com/beresiartejuan/jaiden/blob/main/docs/FORMAT.md) del repositorio.

::: tip Promesa de compatibilidad
**Jaiden 1.x leerá siempre las hojas v1 y v2.** Una versión nueva del formato solo puede añadir cosas opcionales; si abres con una Jaiden antigua una hoja de una versión más nueva, te avisa en lugar de estropearla.
:::

- Extensión: `.jaiden`. Tipo MIME: `application/vnd.jaiden+json`.
- Esquema JSON (JSON Schema, borrador 2020-12): [jaiden-2.schema.json](https://beresiartejuan.github.io/jaiden/schema/jaiden-2.schema.json).
- Los **resultados nunca se guardan**: se recalculan cada vez que abres la hoja.

## Ejemplo

Una hoja v2 sin comprimir:

```json
{
  "format": "jaiden",
  "version": 2,
  "title": "Mi hoja",
  "settings": {
    "precision": 6
  },
  "meta": {
    "generator": "Jaiden 0.3.0"
  },
  "cells": [
    {
      "type": "markdown",
      "source": [
        "# Título",
        "Texto con $x^2$"
      ]
    },
    {
      "type": "math",
      "source": [
        "f(x) = x^2",
        "diff(f(x), x)"
      ]
    },
    {
      "type": "math",
      "source": "f(3)"
    }
  ]
}
```

Fíjate en que:

- `settings` solo contiene lo que **difiere** de los valores por defecto (aquí, `precision`). Si todo es por defecto, la clave no aparece.
- Las celdas **no llevan `id`**: Jaiden los asigna al abrir.
- Cuando una fuente tiene varias líneas, se escribe como **lista de líneas**, así que Git muestra los cambios línea a línea.

## Campos

| Campo | Tipo | Descripción |
| --- | --- | --- |
| `format` | `"jaiden"` | Obligatorio. Identifica el formato. |
| `version` | entero | Obligatorio. `2` (se leen también las `1`). Una versión mayor se rechaza con «Esta hoja fue creada con una versión más nueva de Jaiden». |
| `title` | `string` | Título. Si falta o está en blanco se usa «Sin título». |
| `settings` | objeto | Ajustes que difieren del valor por defecto (ver abajo). |
| `meta` | objeto | Metadatos libres. Jaiden escribe solo `{"generator": "Jaiden <versión>"}`, sin fechas, para que los archivos sean estables bajo Git. |
| `cells` | lista | Celdas, en orden. Una lista vacía produce una celda de cálculo vacía. |
| `attachments` | objeto | **Reservado** para datos incrustados (`nombre → {mime, data en base64}`). Aún no se usa; Jaiden lo conserva si existe. |

### Celdas

| Campo | Tipo | Descripción |
| --- | --- | --- |
| `type` | `"math"`, `"markdown"` o `"plot"` | Tipo de celda: cálculo, texto o [gráfico](/guia/graficos#celda-de-grafico). |
| `source` | `string` o lista de `string` | Contenido. Una lista son líneas que se unen con `\n`. Al leer se aceptan ambas formas. En una celda de gráfico es el comando `plot(...)` equivalente. |
| `isolated` | `boolean` | Solo en celdas de cálculo: `true` si la celda está [aislada](/guia/celdas#celdas-aisladas). |
| `plot` | objeto | Solo en celdas de gráfico: el formulario (ver abajo). |
| `id` | `string` | Solo aparece en hojas v1. Jaiden ya no lo escribe. |

Una celda mal formada hace fallar la apertura con un error del tipo «La celda N no es válida».

### Celdas de gráfico

Una [celda de gráfico](/guia/graficos#celda-de-grafico) guarda su formulario en `plot` y, en `source`, el comando equivalente, para que cualquier programa (o una versión anterior de Jaiden) pueda leerla:

```json
{
  "type": "plot",
  "source": "plot(f(x), sin(x), x, -2*pi, 2*pi)",
  "plot": {
    "mode": "2d",
    "functions": [
      { "expr": "f(x)", "label": "cúbica" },
      { "expr": "sin(x)", "color": "#d55e00" }
    ],
    "x": { "min": "-2*pi", "max": "2*pi" },
    "yRange": { "min": -5, "max": 5 }
  }
}
```

| Clave de `plot` | Descripción |
| --- | --- |
| `mode` | `"2d"` o `"3d"`. Siempre presente. |
| `functions` | Lista de `{ "expr", "color"?, "label"? }`. Siempre presente. `color` (`#rrggbb`) y `label` (texto de la leyenda) solo aparecen si los elegiste. |
| `x`, `y` | Variable y rango de cada eje: `{ "var"?, "min"?, "max"? }`. `y` solo en 3D. Lo que no aparece usa el valor por defecto (`x`/`y` y el rango de la hoja). |
| `yRange` | Solo en 2D, si fijaste el eje Y: `{ "min", "max" }`. |
| `params` | Los [deslizadores](/guia/graficos#constantes) que ajustaste: `[{ "name": "a", "value": 2, "min"?, "max"?, "step"? }]`, solo con lo que difiere del valor por defecto (valor 1, de -5 a 5, paso 0.1). |

Los límites son números (`10`) o, si escribiste una expresión, texto (`"-2*pi"`, `"L"`). Jaiden usa `plot`; si falta o no es válido, lee el comando de `source`. Jaiden 0.7 y anteriores muestran la celda de solo lectura con su comando y la guardan sin cambios.

Con constantes, `source` mantiene las letras (`plot(a*sin(x), x)`): sus valores solo están en `params`.

### Qué pasa con lo que Jaiden no conoce

Las claves desconocidas (en la raíz o en una celda) y las celdas de un `type` desconocido se **conservan al guardar**. Una celda de un tipo que esta versión no entiende se muestra de solo lectura con el aviso «Celda de tipo «x» no soportada por esta versión»; no se ejecuta ni se edita, pero tampoco se pierde.

### Ajustes

| Clave | Tipo | Por defecto | Descripción |
| --- | --- | --- | --- |
| `showDecimal` | `boolean` | `true` | Mostrar la aproximación decimal junto al resultado exacto. |
| `precision` | `number` | `10` | Dígitos significativos de los decimales. |
| `plotSamples` | `number` | `1000` | Muestras por serie en los gráficos. |
| `plotXMin` | `number` | `-10` | Mínimo por defecto cuando `plot` no trae rango. |
| `plotXMax` | `number` | `10` | Máximo por defecto. |
| `autoRun` | `boolean` | `false` | Ejecutar la celda al salir de ella. |
| `imaginaryUnit` | `string` | `"i"` | Símbolo de la unidad imaginaria. Debe empezar con una letra; solo letras, números y guion bajo. |
| `protectBuiltins` | `boolean` | `true` | Impide usar nombres de funciones de Nerdamer como variables. |
| `protectShortNames` | `boolean` | `false` | Protege también las funciones de una letra (`C`, `S`). |
| `protectedNames` | lista de `string` | `[]` | Nombres propios que no se pueden asignar (hasta 50 identificadores válidos). |
| `theme` | `"dark"` o `"light"` | `"dark"` | Se conserva por compatibilidad, pero se **ignora**: el tema es un ajuste de la aplicación (ver [Ajustes](/guia/ajustes#tema)). |

Al leer, se completan las claves que faltan con su valor por defecto y se usa el valor por defecto cuando el tipo es incorrecto; las claves desconocidas dentro de `settings` se ignoran.

## Compresión {#compresion}

Un archivo `.jaiden` es de uno de estos dos tipos, y Jaiden los abre igual:

- **Plano**: el JSON tal cual, con sangría de 2 espacios. Es el que conviene para [versionar con Git](/guia/hojas-y-exportacion).
- **Comprimido** (por defecto): el mismo JSON, compacto, en un único bloque gzip. Es determinista: guardar dos veces la misma hoja produce exactamente los mismos bytes.

Al leer, Jaiden mira los dos primeros bytes: si son `1f 8b` es gzip, y si no lo trata como JSON (admite un BOM UTF-8 al inicio). Aceptamos hasta 20 MB en disco y 50 MB descomprimidos.

Para ver el JSON de una hoja comprimida:

```bash
zcat hoja.jaiden               # lo muestra por pantalla
gunzip -c hoja.jaiden > hoja.json   # lo guarda en un archivo
```

### Leer una hoja desde Python

Tres líneas que sirven para los dos tipos de archivo:

```python
import gzip, json
raw = open("hoja.jaiden", "rb").read()
hoja = json.loads((gzip.decompress(raw) if raw[:2] == b"\x1f\x8b" else raw).decode("utf-8-sig"))
```

Después, `hoja["cells"]` es la lista de celdas; recuerda que `source` puede ser una cadena o una lista de líneas (`"\n".join(...)`).

## Hojas de la versión 1

Las hojas v1 llevan `"version": 1`, todos los ajustes y un `id` en cada celda. Jaiden las abre sin problema y **no las marca como modificadas**; la primera vez que las guardas se reescriben como v2 (sin ids, solo con los ajustes distintos del defecto y con `meta.generator`). Esto hace los archivos más pequeños: la hoja de bienvenida pasa de 1718 a 1493 bytes comprimida, y una hoja de 350 celdas casi a la mitad.

## Abrir archivos desde el sistema

El instalador asocia `.jaiden` con Jaiden (nombre «Hoja de Jaiden»). Puedes abrir una hoja con doble clic desde el gestor de archivos, o desde la terminal:

```bash
jaiden hoja.jaiden
```

Si indicas una hoja al arrancar, se abre esa en lugar de la hoja de bienvenida.

## Qué no se guarda

Los **resultados** y los gráficos (ni siquiera las muestras) no forman parte del archivo. Tampoco se guardan la [configuración de la aplicación](/guia/ajustes#archivos-de-configuracion) (tema, compresión, [límite de memoria](/guia/ajustes#limite-de-memoria)) ni las llaves del asistente: todo eso vive en la carpeta de configuración de Jaiden, no en la hoja.

## Exportación a Markdown

Existe además un formato Markdown de intercambio, con una cabecera `<!-- jaiden v1 -->`; ver [Hojas y exportación](/guia/hojas-y-exportacion#exportar-a-markdown). Las celdas de gráfico se exportan como un bloque ` ```jaiden-plot ` con el JSON de `plot` (y la imagen del gráfico debajo), y se importan de vuelta como celdas de gráfico. Las celdas de un tipo desconocido se exportan como un comentario `<!-- jaiden:cell type=x -->` seguido de su contenido en un bloque de código.
