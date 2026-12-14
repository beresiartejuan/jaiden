# Formato .jaiden

Una hoja `.jaiden` contiene un documento **JSON**. Por defecto el archivo va **comprimido con gzip**, así que no se puede leer directamente con un editor; los detalles están en [Compresión](#compresion). Si lo guardas sin comprimir, es un JSON con sangría de 2 espacios: fácil de leer, de versionar con Git y de generar con otras herramientas.

## Ejemplo

```json
{
  "format": "jaiden",
  "version": 1,
  "title": "Mi hoja",
  "settings": {
    "showDecimal": true,
    "precision": 10,
    "plotSamples": 1000,
    "plotXMin": -10,
    "plotXMax": 10,
    "autoRun": false,
    "imaginaryUnit": "i",
    "theme": "dark"
  },
  "cells": [
    { "id": "a1b2c3d4", "type": "markdown", "source": "# Título\nTexto con $x^2$" },
    { "id": "e5f6a7b8", "type": "math", "source": "f(x) = x^2\ndiff(f(x), x)" }
  ]
}
```

## Campos

| Campo | Tipo | Descripción |
| --- | --- | --- |
| `format` | `"jaiden"` | Obligatorio. Identifica el formato. |
| `version` | `1` | Obligatorio. Una versión mayor se rechaza con «creada con una versión más nueva de Jaiden». |
| `title` | `string` | Título de la hoja. Si falta o está vacío se usa «Sin título». |
| `settings` | objeto | Ajustes de la hoja (ver abajo). Los que falten usan el valor por defecto. |
| `cells` | lista | Celdas, en orden. |

### Celdas

| Campo | Tipo | Descripción |
| --- | --- | --- |
| `id` | `string` | Identificador de la celda. Si falta, está vacío o se repite, se genera uno nuevo. |
| `type` | `"math"` o `"markdown"` | Tipo de celda. |
| `source` | `string` | Contenido; varias líneas separadas por `\n`. |

Una lista de celdas vacía produce una sola celda de cálculo vacía. Una celda mal formada hace fallar la apertura con un error del tipo «La celda N no es válida».

### Ajustes

| Clave | Tipo | Por defecto | Descripción |
| --- | --- | --- | --- |
| `showDecimal` | `boolean` | `true` | Mostrar la aproximación decimal junto al resultado exacto. |
| `precision` | `number` | `10` | Dígitos significativos de los decimales. |
| `plotSamples` | `number` | `1000` | Muestras por serie en los gráficos. |
| `plotXMin` | `number` | `-10` | Mínimo por defecto cuando `plot` no trae rango. |
| `plotXMax` | `number` | `10` | Máximo por defecto. |
| `autoRun` | `boolean` | `false` | Ejecutar la celda al salir de ella. |
| `imaginaryUnit` | `string` | `"i"` | Símbolo de $\sqrt{-1}$. Debe empezar con una letra; solo letras, números y guion bajo. |
| `theme` | `"dark"` o `"light"` | `"dark"` | Se conserva por compatibilidad, pero se **ignora**: el tema es un ajuste de la aplicación (ver [Ajustes](/guia/ajustes#tema)). |

Al leer, se **ignoran** las claves desconocidas y los valores con el tipo equivocado (se usa el valor por defecto).

## Compresión {#compresion}

Con la compresión activa (por defecto), Jaiden escribe el mismo JSON **compacto** y lo envuelve en gzip. Al leer, detecta la firma gzip (los dos primeros bytes son `1f 8b`) y descomprime; si no está, lee el archivo como JSON plano. Ambos formatos se abren igual y la extensión es `.jaiden` en los dos casos.

Para ver el JSON de una hoja comprimida:

```bash
zcat hoja.jaiden               # lo muestra por pantalla
gunzip -c hoja.jaiden > hoja.json   # lo guarda en un archivo
```

Jaiden acepta archivos de hasta 20 MB en disco y, al descomprimirlos, hasta 50 MB de contenido.

## Qué no se guarda

Los **resultados** no forman parte del archivo: se recalculan cada vez que abres la hoja. Tampoco se guardan la [configuración de la aplicación](/guia/ajustes#archivos-de-configuracion) (tema, compresión, [límite de memoria](/guia/ajustes#limite-de-memoria)) ni las llaves del asistente: todo eso vive en la carpeta de configuración de Jaiden, no en la hoja.

## Exportación a Markdown

Existe además un formato Markdown de intercambio, con una cabecera `<!-- jaiden v1 -->`; ver [Hojas y exportación](/guia/hojas-y-exportacion#exportar-a-markdown).
