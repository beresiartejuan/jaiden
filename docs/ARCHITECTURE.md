# Jaiden — Arquitectura

Notebook de escritorio (Tauri 2 + Svelte 5 + TypeScript) que hace cómodo usar
[Nerdamer](https://nerdamer.com) para cálculo simbólico, con gráficos 2D cuyo
muestreo se hace en Rust.

## Estructura

```
jaiden/
├── src/                      # Frontend (Svelte + TS)
│   ├── lib/
│   │   ├── engine/           # Intérprete de celdas sobre Nerdamer (sin UI)
│   │   ├── sheet/            # Modelo de hoja, serialización .jaiden / .md
│   │   ├── components/       # Componentes Svelte
│   │   └── api.ts            # Wrappers tipados de los comandos Tauri
│   └── App.svelte
└── src-tauri/                # Backend Rust
    └── src/
        ├── expr/             # Parser + evaluador de expresiones numéricas
        ├── plot.rs           # Muestreo de funciones
        ├── integrate.rs      # Integración numérica
        └── files.rs          # Leer/escribir hojas
```

## Sintaxis de una celda de cálculo

Una celda contiene varias líneas. Cada línea no vacía es una instrucción. No es un
lenguaje nuevo: son expresiones de Nerdamer más tres atajos.

| Línea                          | Efecto                                                    |
|--------------------------------|-----------------------------------------------------------|
| `a = 3`                        | Define variable (`nerdamer.setVar`)                       |
| `f(x) = x^2 + 1`               | Define función (`nerdamer.setFunction`)                   |
| `plot(f(x), sin(x), x, -5, 5)` | Gráfico 2D: N expresiones, variable, mínimo, máximo       |
| `plot3d(f(x,y), x, -3, 3, y, -3, 3)` | Superficie 3D z = f(x,y): N expresiones, `x, xmin, xmax, y, ymin, ymax` |
| `plot3d(f(x,y), x, y)`         | Forma corta: rango por defecto (`plotXMin`/`plotXMax`) en ambos ejes |
| `nintegrate(expr, x, a, b)`    | Integral definida numérica (en Rust)                      |
| `# texto`                      | Comentario, se ignora                                     |
| cualquier otra cosa            | `nerdamer(expr)` → se muestra en LaTeX (+ decimal opcional) |

`diff(...)`, `integrate(...)`, `solve(...)`, `simplify(...)`, etc. son funciones
nativas de Nerdamer y se usan tal cual.

Las celdas se ejecutan en orden y comparten estado (variables y funciones).
"Ejecutar todo" reinicia el estado de Nerdamer antes de empezar.

## Contrato frontend ↔ Rust (comandos Tauri)

Las expresiones que llegan a Rust son la salida de `nerdamer(...).toString()` ya
expandida (sin funciones de usuario). Sintaxis soportada por el evaluador Rust:
números (`2`, `2.5`, `1e-3`), variables, `+ - * / ^`, unario `-`, paréntesis,
constantes `pi`, `e`, y funciones `sin cos tan sec csc cot asin acos atan sinh
cosh tanh asinh acosh atanh exp log` (natural) `log10 sqrt abs floor ceil sign`.
Variables extra (ej. `a`) llegan en el mapa `vars`.

```ts
sample_function(args: {
  expr: string; var: string; xMin: number; xMax: number; samples: number;
  vars: Record<string, number>;
}): { xs: number[]; ys: (number | null)[] }   // null = indefinido/no finito → corta la línea

sample_surface(args: {
  expr: string; xVar: string; yVar: string;
  xMin: number; xMax: number; yMin: number; yMax: number;
  nx: number; ny: number;            // por defecto 80×80; 2..=400 por eje
  vars: Record<string, number>;
}): { xs: number[]; ys: number[]; zs: (number | null)[] }
// Se invoca como `invoke("sample_surface", { args })`. Malla regular; `zs` por filas
// (índice j*nx + i, con i sobre xs y j sobre ys), longitud nx*ny; null = no finito (agujero).
// Reusa el evaluador de `expr/` con una segunda variable (`compile2` / `eval2`).
// Rangos no finitos o con mínimo >= máximo, o x e y con el mismo nombre → error en español.

integrate_numeric(args: {
  expr: string; var: string; a: Bound; b: Bound; vars: Record<string, number>;
}): { value: number; errorEstimate: number }
// Bound = number | "inf" | "-inf"   (JSON no tiene Infinity)

read_sheet(args: { path: string }): string          // contenido del archivo
write_sheet(args: { path: string; contents: string }): void
write_binary(body: Uint8Array, header "x-path": encodeURIComponent(path)): void  // PNG; crea carpetas
export_pdf(args: { path: string }): { direct: boolean }
// Linux: PDF directo vía webkit2gtk PrintOperation ("Print to File"), sin diálogo.
// Otros SO: abre el diálogo de impresión del sistema (direct = false).
```

Errores: los comandos devuelven `Result<_, String>`; el mensaje se muestra en la celda.
Los diálogos de abrir/guardar usan `@tauri-apps/plugin-dialog` desde el frontend.

Los tipos compartidos del frontend están en `src/lib/types.ts` y los wrappers de
comandos en `src/lib/api.ts`.

## Formato de hoja `.jaiden` (JSON)

```json
{
  "format": "jaiden",
  "version": 1,
  "title": "Mi hoja",
  "settings": { "...": "ver Settings" },
  "cells": [
    { "id": "c1", "type": "markdown", "source": "# Título\nTexto con $x^2$" },
    { "id": "c2", "type": "math", "source": "f(x) = x^2\ndiff(f(x), x)" }
  ]
}
```

Los resultados no se guardan: se recalculan al abrir.
Exportar a Markdown: celdas markdown tal cual; celdas math como bloque de código
` ```nerdamer ` seguido de los resultados en `$$...$$`.
Los gráficos se exportan como PNG en `<nombre>_archivos/grafico-N.png` y se enlazan
dentro del bloque de salida. Los PNG se dibujan con el mismo renderer que la
pantalla (`src/lib/ui/plotRender.ts`).
Exportar PDF: estilos `@media print` + clase `printing` en `<html>`; los canvas de
gráficos se reemplazan por `<img>` en alta resolución durante la exportación.
Los gráficos 3D (`plot3d`) se dibujan con three.js (carga diferida: `import()` dinámico de
`src/lib/ui/plot3dScene.ts`, así el bundle inicial no crece). Se exportan igual que los 2D:
PNG con `preserveDrawingBuffer` (render + `toBlob` en el mismo turno), `grafico-N.png` en
Markdown y `<img>` de alta resolución en el PDF. Los ayudantes puros (malla, recorte de
percentiles 2–98 con margen, ticks, degradado) están en `src/lib/ui/plot3d.ts`.
Importar Markdown: inverso (bloques ` ```nerdamer ` → celdas math, el resto → markdown).

## Settings

```ts
interface Settings {
  showDecimal: boolean;      // mostrar aproximación decimal junto al resultado exacto
  precision: number;         // dígitos significativos del decimal (default 10)
  plotSamples: number;       // default 1000
  plotXMin: number;          // default -10 (cuando plot no trae rango)
  plotXMax: number;          // default 10
  autoRun: boolean;          // ejecutar celda al salir de ella
  imaginaryUnit: string;     // símbolo de √−1 (default "i"); se aplica con
                             // nerdamer.classes.instance.Parser.setImaginary
                             // (NO importar 'nerdamer/parser': es otra instancia)
  theme: "dark" | "light";
}
```

## Límite de memoria

Configuración **de la aplicación** (no de la hoja): `<app_config_dir>/config.json`
(`~/.config/com.jaiden.app/config.json` en Linux) con `{ "memoryLimitMb": number | null }`.
Mínimo 512 MB, máximo la RAM total. Lo gestiona `src-tauri/src/memory.rs`.

- **Aplicación (solo Linux)**: `memory::startup()` corre antes de Tauri. Si el límite
  configurado difiere del marcador `JAIDEN_MEM_SCOPE` (`none` o MB) con que se lanzó el
  proceso, hace `exec` de
  `systemd-run --user --scope --quiet -p MemoryHigh=<90%>M -p MemoryMax=<N>M -- <exe> <args>`
  (sin límite: mismo comando sin `-p`, que escapa del scope limitado). Los procesos hijos
  (WebKitWebProcess, red) heredan el cgroup. Guarda anti-bucle: marcador + `JAIDEN_MEM_HOPS`.
  Si falta `systemd-run`/`systemctl --user`, arranca normal y `get_memory_config` informa `reason`.
  La decisión es la función pura `memory::decide`.
- **Comandos**: `get_memory_config`, `set_memory_config(limitMb)` (no reinicia),
  `get_memory_usage`, `restart_app` (frontend lo invoca tras el diálogo Guardar / No guardar / Cancelar).
- **Uso**: `memory.current`/`memory.max` del cgroup propio si hay límite; si no, suma de RSS
  del proceso y descendientes. Un hilo emite el evento `memory-usage` cada 2 s; el frontend
  avisa una vez al 85 % (se rearma por debajo del 75 %).
- Si se alcanza el límite, el kernel puede matar el proceso web y la pantalla queda en blanco.

## Asistente de IA

Chat lateral que lee la hoja y propone texto/celdas; **nunca ejecuta nada**. El backend
(`src-tauri/src/ai/`) solo hace HTTP de chat, guarda perfiles y gestiona claves. Contrato
con el frontend: `src/lib/ai/types.ts` y `src/lib/ai/api.ts`.

```
ai/
├── mod.rs      # Estado (cliente reqwest único, claves, peticiones en curso) y comandos Tauri
├── config.rs   # Perfil, validación, ai.json (escritura atómica con files::write)
├── keys.rs     # Claves: llavero del SO + respaldo en memoria; redacción
├── sse.rs      # Parser SSE incremental (CRLF, data multilínea, cortes de UTF-8)
└── wire.rs     # Dialectos openai/anthropic: petición, mapeo de eventos, errores
```

- **Perfiles**: `<app_config_dir>/ai.json` (`{profiles, activeProfileId}`), sin claves. Id vacío al
  guardar → id aleatorio de 8 hex. Validación en español: nombre y modelo no vacíos, `baseUrl`
  http(s) (http solo para localhost/127.0.0.1/::1/`*.local`), `maxTokens` 1..=200000,
  `anthropicVersion` no vacío si es anthropic, cabeceras extra válidas y distintas de
  Authorization / x-api-key / content-type / anthropic-version. Se quitan las `/` finales de la URL.
- **Claves** (solo escritura desde el frontend; ningún comando las devuelve): crate `keyring` 4
  (feature `v1`: Secret Service por D-Bus en Linux, Keychain, Credential Manager), servicio
  `com.jaiden.app`, usuario `ai-profile:<id>`. Si el llavero no está disponible (o falla al
  guardar) se usa un mapa en memoria de la sesión y `keyStorage` pasa a `"memory"`. Las claves se
  reemplazan por `***` en cualquier texto de error.
- **Dialectos**: `openai` → `POST {base}/chat/completions` (base con `/v1`);
  `anthropic` → `POST {base}/v1/messages` con `anthropic-version` (base sin `/v1`). Autenticación
  por `authStyle` (`bearer`, `x-api-key`, `none`) y cabeceras extra del perfil. No se envían
  temperature/top_p/top_k/thinking. SSE → `text`, `reasoning`, `done` (stopReason normalizado
  `end|max_tokens|other`, usage si llega) o `error`.
- **Errores**: HTTP no 2xx → `"El proveedor respondió <status>: <mensaje>"` (incluye
  `metadata.raw` de OpenRouter), con `status` y `retryAfterSeconds` (cabecera `Retry-After` o
  `retry_after_seconds` del cuerpo). Fallos de red → mensaje en español.
- **Comandos**: `ai_get_config`, `ai_save_profile`, `ai_delete_profile`, `ai_set_active_profile`,
  `ai_set_key`, `ai_list_models`, `ai_test_connection`, `ai_chat(request, onEvent)` (devuelve el id
  de petición al instante y transmite en una tarea tokio; los errores previos —perfil inexistente,
  sin clave, mensajes inválidos— son el `Err` del propio comando), `ai_cancel_chat(requestId)`
  (aborta la tarea y **no envía ningún evento más**; un id desconocido no es error).
- **HTTP**: un `reqwest::Client` compartido (rustls, gzip, connect timeout 15 s, sin timeout total
  en streams, 60 s en listar modelos / probar conexión). User-Agent `Jaiden/<versión>`.
- **Pruebas en vivo**: `JAIDEN_TEST_OPENROUTER_KEY=… cargo test -- --ignored live_ --nocapture`.
