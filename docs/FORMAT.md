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
| `type` | cadena | obligatoria | `"math"` o `"markdown"` (ver abajo). |
| `source` | cadena o lista de cadenas | obligatoria | Contenido. Una lista son líneas que se unen con `"\n"`. |
| `isolated` | booleano | opcional | Solo en celdas `math`. Si es `true`, la celda se ejecuta en un contexto en blanco: no ve ni modifica las variables y funciones de las demás. Los escritores lo escriben solo cuando es `true`. |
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
   orden de la tabla de la sección 4. Dentro de una celda: `type`, `source`, `isolated` (solo si es `true`) y luego las desconocidas.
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
