# Formato de archivo `.jaiden`, versión 2

Esta es la especificación **normativa** del formato de las hojas de Jaiden. Las palabras DEBE, NO DEBE,
DEBERÍA y PUEDE (en mayúsculas) se interpretan como en la RFC 2119. La versión para usuarios, con
ejemplos, está en `website/referencia/formato-jaiden.md`; el esquema máquina-legible, en
[`jaiden-2.schema.json`](jaiden-2.schema.json) (JSON Schema, borrador 2020-12), publicado en
`https://beresiartejuan.github.io/jaiden/schema/jaiden-2.schema.json`.

Implementación de referencia: `src/lib/sheet/model.ts` (JSON), `src-tauri/src/files.rs` (contenedor
gzip) y los tests de conformidad en `src/lib/sheet/format.test.ts` con los archivos de
`src/lib/sheet/__fixtures__/`.

## 1. Codificación y contenedor

1. El contenido es **JSON** (RFC 8259) codificado en **UTF-8**.
2. Un archivo `.jaiden` PUEDE estar en uno de dos contenedores:
   - **Plano**: el JSON directamente (el primer byte no blanco es `{`).
   - **Comprimido**: un único *member* gzip (RFC 1952) que envuelve el JSON (empieza por `1f 8b`).
3. Los lectores DEBEN aceptar ambos contenedores y distinguirlos por el contenido, no por la
   extensión. En modo plano DEBEN tolerar un BOM UTF-8 inicial (`EF BB BF`); en modo comprimido
   DEBERÍAN tolerarlo también dentro del JSON descomprimido.
4. Los escritores producen por defecto el contenedor **comprimido**: gzip nivel 9, con `MTIME = 0`,
   sin nombre de archivo (`FLG = 0`) y `OS = 255`, de modo que el mismo JSON produce siempre los
   mismos bytes. Cuando el usuario desactiva la compresión, escriben el contenedor plano.
5. Los lectores DEBEN limitar el tamaño descomprimido a **50 MB** y rechazar el archivo si lo supera
   (defensa contra bombas de descompresión). Jaiden además rechaza archivos de más de 20 MB en disco.
6. Extensión: `.jaiden`. Tipo MIME: `application/vnd.jaiden+json`. Hay un único tipo MIME para ambos
   contenedores; quien necesite distinguirlos DEBE inspeccionar los primeros bytes (*content sniffing*).

## 2. Objeto raíz

El JSON es un objeto con estas claves:

| Clave | Tipo | Requisito | Descripción |
| --- | --- | --- | --- |
| `format` | `"jaiden"` | obligatoria | Identifica el formato. |
| `version` | entero | obligatoria | `2` para este documento. |
| `title` | cadena | opcional | Por defecto `"Sin título"` (también si está en blanco). |
| `settings` | objeto | opcional | Ajustes de la hoja; ver sección 4. |
| `meta` | objeto | opcional | Metadatos libres; ver más abajo. |
| `cells` | lista | obligatoria | Celdas en orden. Puede estar vacía. |
| `attachments` | objeto | reservada | Ver más abajo. |

**Versiones.** Los lectores DEBEN leer las versiones `1` y `2`. Ante una `version` entera mayor que la
que soportan DEBEN rechazar el archivo con el mensaje «Esta hoja fue creada con una versión más nueva
de Jaiden». Una `version` ausente, no entera o menor que 1 DEBE rechazarse como no soportada.

**Cambios compatibles.** Dentro de la versión 2 solo se añaden claves opcionales; no cambia el
significado de las existentes. Un cambio incompatible exige subir `version`.

**`cells` vacía.** El lector DEBE crear una única celda de cálculo vacía.

**`meta`.** Objeto libre. Los escritores DEBEN escribir `{"generator": "Jaiden <versión>"}` y NO DEBEN
añadir fechas ni otros datos variables (los archivos deben ser deterministas y estables bajo Git). Los
escritores DEBEN conservar las demás claves de `meta` que hayan leído, reescribiendo `generator`.

**`attachments`.** RESERVADA para datos binarios incrustados: un objeto nombre → `{ "mime": cadena,
"data": base64 }`. Jaiden 0.x no la produce todavía; los lectores DEBEN conservarla intacta al
guardar de nuevo.

**Claves desconocidas.** Los lectores DEBEN conservar las claves desconocidas del objeto raíz (y de
cada celda) y los escritores DEBEN volver a escribirlas, en su orden original, después de las
conocidas. Las claves desconocidas dentro de `settings` se ignoran y no se conservan.

## 3. Celdas

Cada elemento de `cells` es un objeto:

| Clave | Tipo | Requisito | Descripción |
| --- | --- | --- | --- |
| `type` | cadena | obligatoria | `"math"`, `"markdown"` o `"plot"` (ver abajo). |
| `source` | cadena o lista de cadenas | obligatoria | Contenido. Una lista son líneas que se unen con `"\n"`. En una celda `plot`, el comando equivalente. |
| `isolated` | booleano | opcional | Solo en celdas `math`. Si es `true`, la celda se ejecuta en un contexto en blanco: no ve ni modifica las variables y funciones de las demás. Los escritores lo escriben solo cuando es `true`. |
| `plot` | objeto | ver 3.1 | Solo en celdas `plot`: el formulario del gráfico. |
| `id` | cadena | opcional | Solo en archivos v1. |

- Los lectores DEBEN aceptar `source` como cadena y como lista de cadenas. Una lista con elementos
  que no son cadenas, o una celda que no es un objeto, hace inválida la hoja («La celda N no es
  válida.»).
- **`id`**: los escritores NO DEBEN escribirlo. Si el lector lo encuentra (v1) PUEDE usarlo mientras
  dure la sesión; si falta, está vacío o se repite, DEBE asignar uno nuevo en tiempo de ejecución.
  Los identificadores aleatorios son incompresibles y ensucian los diffs; por eso se eliminaron.
- **Tipos desconocidos**: una celda con un `type` que el lector no conoce DEBE conservarse íntegra
  (junto con sus claves desconocidas) al guardar. La interfaz DEBE mostrarla de solo lectura, con el
  aviso «Celda de tipo «x» no soportada por esta versión» y su `source` en texto atenuado; no se
  ejecuta ni se edita. El contexto del asistente de IA la incluye tal cual.

### 3.1. Celdas de gráfico (`plot`)

Una celda de gráfico dibuja una o varias funciones (2D) o superficies (3D) a partir de un formulario,
sin que el usuario escriba el comando. Se ejecuta como una celda de cálculo que contuviera solo su
comando: en el orden de la hoja, con las variables y funciones de las celdas anteriores, y no define
nada.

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

| Clave de `plot` | Tipo | Requisito | Descripción |
| --- | --- | --- | --- |
| `mode` | `"2d"` o `"3d"` | obligatoria | 2D: `y = f(x)`; 3D: superficies `z = f(x, y)`. |
| `functions` | lista no vacía | obligatoria | Objetos `{ "expr": cadena, "color"?: "#rrggbb", "label"?: cadena }`. `expr` es la expresión tal como se escribe en una celda de cálculo; una `expr` vacía es una fila sin dibujar. `color` falta = color de la paleta por posición; `label` falta = la leyenda es la expresión. |
| `x` | objeto | opcional | `{ "var"?: identificador, "min"?: límite, "max"?: límite }`. `var` por defecto `"x"`. |
| `y` | objeto | opcional | Igual que `x`, solo en 3D; `var` por defecto `"y"`. |
| `yRange` | objeto | opcional | Solo en 2D: `{ "min": límite, "max": límite }`, rango vertical fijo. Falta = automático. |
| `params` | lista | opcional | Deslizadores de las constantes ajustables (ver 3.2). Falta = todas con sus valores por defecto. |

- Un **límite** es un número o una cadena con una expresión (`"-2*pi"`, `"sqrt(2)"` o una variable
  definida en una celda anterior, como `"L"`). Un límite que falta toma el rango por defecto de la hoja
  (`plotXMin` / `plotXMax`). Los límites de `yRange` solo pueden ser números o expresiones constantes
  (`pi`, `e`, operaciones y funciones elementales): se aplican al dibujar, no en el motor.
- Los escritores escriben un límite como número cuando el texto es un número que se vuelve a leer
  igual (`10`, `-1.5`) y como cadena en otro caso (`"1.0"`, `"2*pi"`).
- **`plot` manda; `source` es derivado.** Los escritores DEBEN escribir en `source` el comando
  equivalente: `plot(f1, …, fn, var)` o, si hay algún límite, `plot(f1, …, fn, var, min, max)` (y
  `plot3d(…, x, y)` / `plot3d(…, x, xmin, xmax, y, ymin, ymax)`), con un límite ausente reemplazado
  por el valor por defecto de la hoja y un límite que es un nombre suelto entre paréntesis (`(L)`), para
  que no se confunda con la variable. Las filas vacías no aparecen; sin funciones, `source` es `""`.
  Colores, leyendas y `yRange` no tienen equivalente en el comando.
- **Lectura.** Si `plot` es válido, los lectores DEBEN usarlo y PUEDEN rehacer `source` a partir de
  él. Si `plot` falta o no es válido (no es un objeto, `mode` desconocido, `functions` vacía o con un
  elemento sin `expr` de texto), DEBEN leer `source` como un único comando `plot`/`plot3d`. Si
  tampoco se puede (o el comando es ambiguo, como `plot(f, x, 0, L)`, donde `L` puede ser el límite o
  la variable), la celda DEBE conservarse íntegra y mostrarse de solo lectura. Un campo opcional con
  un tipo o valor inválido se ignora y toma su valor por defecto.
- `isolated` no tiene significado en una celda `plot`: se trata como una clave desconocida.
- **Versiones anteriores.** Jaiden 0.7 y anteriores no conocen el tipo `plot`: por la regla de tipos
  desconocidos muestran la celda de solo lectura con su `source` (el comando) y la guardan intacta,
  `plot` incluido.

### 3.2. Constantes ajustables (`params`)

En una celda `plot`, un nombre libre de las funciones (o de un límite escrito como expresión, como
`"2*L"`) que las celdas anteriores no definen y que no es la variable, una constante (`pi`, `e`, la
unidad imaginaria) ni el nombre de una función llamada (`g(x)`) es una **constante ajustable**: la
interfaz le da un deslizador y la celda se dibuja con su valor. Si una celda anterior define ese
nombre, manda la hoja y deja de ser constante (su ajuste se conserva por si la definición desaparece).

```json
"plot": {
  "mode": "2d",
  "functions": [{ "expr": "a*sin(b*x)" }],
  "params": [{ "name": "a", "value": 2 }, { "name": "b", "value": 0.5, "min": 0, "max": 4, "step": 0.25 }]
}
```

| Clave de cada elemento | Tipo | Por defecto | Descripción |
| --- | --- | --- | --- |
| `name` | identificador | obligatoria | Nombre de la constante. |
| `value` | número | `1` | Valor con el que se dibuja. |
| `min` / `max` | número | `-5` / `5` | Extremos del deslizador. Un `value` fuera del rango lo amplía; `min` ≥ `max` se ignora (vuelven los de defecto). |
| `step` | número | `0.1` | Paso del deslizador; si no es mayor que 0 se ignora. |

- Los escritores DEBEN escribir solo los campos que difieren del valor por defecto y omitir los
  elementos sin ninguno, y PUEDEN omitir los de nombres que ya no aparecen en ninguna función ni
  límite. Los lectores DEBEN ignorar los elementos sin `name` válido o repetidos y los campos que no
  son números finitos.
- `source` sigue siendo el comando con los nombres (`plot(a*sin(b*x), x)`): los valores no tienen
  equivalente en un solo comando. Por eso un lector que solo entienda `source` lo ejecuta como una
  celda de cálculo, donde `a` y `b` sin valor son un error. **Convertir en cálculo** en Jaiden escribe
  el comando con los valores en lugar de los nombres (`plot(2*sin(0.5*x), x)`).
- Jaiden 0.7 guarda la celda intacta (tipo desconocido), `params` incluido.

### Resultados

Los resultados de la ejecución (valores, LaTeX, gráficos) **nunca** se guardan en el archivo: siempre
se recalculan al abrir. Los gráficos no almacenan muestras.

## 4. Ajustes (`settings`)

Los escritores DEBEN escribir **solo** las claves cuyo valor difiere del valor por defecto, y omitir
`settings` si ninguna difiere. Los lectores DEBEN completar las claves ausentes con el valor por
defecto y usar el valor por defecto cuando un valor tiene tipo o forma inválidos.

| Clave | Tipo | Por defecto | Validez |
| --- | --- | --- | --- |
| `showDecimal` | booleano | `true` | |
| `precision` | número | `10` | finito |
| `plotSamples` | número | `1000` | finito |
| `plotXMin` | número | `-10` | finito |
| `plotXMax` | número | `10` | finito |
| `autoRun` | booleano | `false` | |
| `imaginaryUnit` | cadena | `"i"` | `^[A-Za-z][A-Za-z0-9_]*$` |
| `protectBuiltins` | booleano | `true` | |
| `protectShortNames` | booleano | `false` | |
| `protectedNames` | lista de cadenas | `[]` | identificadores `^[A-Za-z_][A-Za-z0-9_]*$`, sin repetidos, máximo 50; los inválidos se descartan |
| `theme` | `"dark"` o `"light"` | `"dark"` | se conserva por compatibilidad pero se ignora: el tema es de la aplicación |

## 5. Serialización canónica

La misma hoja DEBE producir siempre los mismos bytes.

1. **Orden de claves** del objeto raíz: `format`, `version`, `title`, `settings`, `meta`, `cells`,
   `attachments` y, al final, las claves desconocidas en su orden original. Dentro de `settings`, el
   orden de la tabla de la sección 4. Dentro de una celda: `type`, `source`, `isolated` (solo si es `true`), `plot` y luego las desconocidas.
   Dentro de `plot`: `mode`, `functions`, `x`, `y`, `yRange`, `params`, escribiendo solo lo que
   difiere del valor por defecto (`mode` y `functions` siempre); en cada función `expr`, `color`,
   `label`; en `x` e `y`, `var` (solo si no es el de defecto), `min`, `max`. `y` solo se escribe en 3D
   y `yRange` solo en 2D. En cada elemento de `params`: `name`, `value`, `min`, `max`, `step`, en el
   orden en que se ajustaron por primera vez.
   Dentro de `meta`: `generator` primero, luego las demás en su orden original.
2. **Modo plano**: sangría de 2 espacios, saltos de línea LF, un salto de línea final, y `source`
   escrito como lista de líneas cuando contiene un salto de línea (diffs por línea en Git); las fuentes
   de una sola línea van como cadena.
3. **Modo comprimido**: JSON compacto (sin espacios ni saltos de línea) con `source` siempre como una
   única cadena, envuelto en gzip según la sección 1.4.
4. Las cadenas se escriben con las reglas habituales de JSON: solo se escapan `"`, `\`, los caracteres
   de control y los sustitutos sueltos; el resto de Unicode va tal cual en UTF-8.

## 6. Migración v1 → v2

Una hoja v1 tiene `version: 1`, el objeto `settings` completo y un `id` en cada celda, y no tiene
`meta`. Los lectores DEBEN leerla. Abrirla NO marca la hoja como modificada; el primer guardado la
escribe como v2 (sin ids, con solo los ajustes distintos del defecto y con `meta.generator`).

## 7. Tamaños medidos (referencia)

Hoja de bienvenida de Jaiden, gzip nivel 9: v1 1718 bytes → v2 1493 bytes. Una hoja de 350 celdas:
unos 4970 → 2250 bytes (la mayor parte del ahorro es no escribir los ids aleatorios). Otros
compresores (zstd, xz) ganan menos del 5 % en hojas normales y claves más cortas ~1 %, así que gzip
se mantiene por ser universal.

## 8. Ejemplo mínimo (modo plano)

```json
{
  "format": "jaiden",
  "version": 2,
  "title": "Ejemplo",
  "settings": {
    "precision": 6
  },
  "meta": {
    "generator": "Jaiden 0.3.0"
  },
  "cells": [
    {
      "type": "markdown",
      "source": "# Título"
    },
    {
      "type": "math",
      "source": [
        "f(x) = x^2",
        "diff(f(x), x)"
      ]
    }
  ]
}
```

## 9. Asociación de archivos

El instalador registra `.jaiden` con el tipo `application/vnd.jaiden+json` y el nombre «Hoja de
Jaiden». Al lanzar `jaiden ruta/hoja.jaiden` (o abrir el archivo desde el gestor de archivos) la
aplicación abre esa hoja en lugar de la hoja de bienvenida.
