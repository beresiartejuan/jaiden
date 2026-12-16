# Jaiden — Arquitectura

Notebook de escritorio (Tauri 2 + Svelte 5 + TypeScript) que hace cómodo usar
[Nerdamer](https://nerdamer.com) para cálculo simbólico, con gráficos 2D cuyo
muestreo se hace en Rust.

## Estructura

```
jaiden/
├── src/                          # Frontend (Svelte 5 + TS)
│   ├── main.ts                   # Monta App.svelte y carga las fuentes
│   ├── App.svelte                # Composición (ver abajo)
│   ├── styles.css                # Tokens de color, tema claro/oscuro, estilos de impresión
│   ├── vite-env.d.ts, node-test.d.ts  # Declaraciones de tipos (Vite, tests)
│   └── lib/
│       ├── types.ts              # Tipos compartidos (contrato entre módulos)
│       ├── api.ts                # Wrappers tipados de los comandos Tauri
│       ├── appConfig.svelte.ts   # config.json en el frontend (se carga al arrancar)
│       ├── cheatsheet.ts         # Chuleta de funciones
│       ├── engine/               # Intérprete de celdas sobre Nerdamer, en un Web Worker
│       ├── sheet/                # La hoja abierta: modelo, sesión, edición, ejecución, formatos
│       ├── app/                  # Flujos de la aplicación: archivos, recuperación, atajos, arranque
│       ├── ai/                   # Asistente de IA: chat, herramientas, configuración
│       ├── home/                 # Pantalla de inicio: biblioteca y vistas previas
│       ├── ui/                   # Estado de UI, editor, gráficos, Markdown, PDF
│       └── components/           # Componentes Svelte
├── e2e/                          # Pruebas E2E del binario real (paquete aparte; ver «Pruebas»)
├── scripts/
│   ├── e2e.sh                    # Compila y ejecuta las pruebas E2E (pnpm e2e)
│   ├── build-apt-repo.sh         # Arma el repositorio APT (lo usa pages.yml)
│   ├── latest-json.mjs           # Genera latest.json para el updater (lo usa release.yml)
│   └── set-updater-pubkey.sh     # Escribe la clave pública del updater en tauri.conf.json
└── src-tauri/                    # Backend Rust
    └── src/                      # Ver «Backend (Rust)» más abajo
```

**`App.svelte` solo compone.** Crea el motor, la `SheetSession`, los `RecoverySnapshots` y los
`FileActions`; mantiene el estado de vista (inicio, ajustes, chuleta, panel del asistente,
arranque), el tema y el título de la ventana, el host de herramientas del asistente, el arranque,
el temporizador de instantáneas, los hooks de blur/visibilidad, los atajos globales, las
suscripciones de Tauri y el layout. La lógica vive en `lib/sheet` y `lib/app`.

### Frontend

**`lib/sheet/`** — la hoja abierta (no importa `App.svelte`):

| Archivo | Responsabilidad |
|---------|-----------------|
| `session.svelte.ts` | `SheetSession`: hoja, ruta, `dirty`, `isWelcome`, `rev`. Ediciones de celdas (borrar ofrece «Deshacer» en el aviso; `editPlot` para el formulario de una celda de gráfico; `canConvert`/`convertCell` entre los tres tipos), deshacer/rehacer (restaura la instantánea, marca desactualizadas las salidas afectadas y enfoca la celda cambiada) |
| `runs.svelte.ts` | `SheetRuns`: cola hacia el motor (celdas de cálculo y de gráfico, `isRunnableCell`), salidas, celdas desactualizadas, contadores, progreso de «Ejecutar todo», Detener (`SLOW_MS`, `STOP_MSG`) |
| `editHistory.svelte.ts` | `EditHistory`: agrupa las ediciones de texto sobre `SheetHistory` (pausa de 1200 ms) y expone `canUndo`/`canRedo` y etiquetas reactivas |
| `history.ts` | `SheetHistory`: pila acotada de instantáneas de la estructura (puro, con tests) |
| `model.ts` | Modelo de hoja, `serializeSheet` / `parseSheet` (`.jaiden` v1 y v2), `cleanProtectedNames` |
| `plotSpec.ts` | Celdas de gráfico (puro, con tests): formulario ↔ comando `plot`/`plot3d`, JSON del archivo, validación, rangos constantes (`evalConst`) y decoración de la salida (colores, leyendas, rango Y) |
| `files.ts` | Diálogos y E/S de hojas (`OpenedSheet`, `openSheetDialog`, `saveSheet`, …) |
| `markdown.ts` | Exportar e importar Markdown |
| `welcome.ts` | Hoja de bienvenida (tutorial) |
| `__fixtures__/` | Archivos de conformidad del formato (`format.test.ts`) |

**`lib/app/`** — flujos que unen la sesión con Tauri:

| Archivo | Responsabilidad |
|---------|-----------------|
| `fileActions.svelte.ts` | `FileActions`: **única** guarda de cambios sin guardar (Guardar / No guardar / Cancelar; es dueña del diálogo de confirmación). Nueva, bienvenida, abrir (diálogo, reciente, ruta de lanzamiento, archivo que falta), guardar, guardar como (mueve las referencias de fijadas y grupos), exportar Markdown, recuperación, cierre y reinicio |
| `recovery.ts` | `RecoverySnapshots`: escribe y borra la instantánea de la sesión, en serie. Solo escribe si la hoja está sucia y `rev` cambió; pausa/reanuda; `SNAPSHOT_INTERVAL_MS` (5 s) |
| `shortcuts.ts` | `resolveShortcut` (tabla pura de atajos Ctrl/⌘) e `isTextTarget` |
| `startup.ts` | Qué se muestra al arrancar (ruta de lanzamiento, recuperación, bienvenida, inicio) |
| `printPdf.ts` | `exportSheetPdf`: prepara la hoja para imprimir y llama a `export_pdf` |
| `aiHost.svelte.ts` | `createAiHost`: `ToolHost` del asistente sobre la sesión y un motor auxiliar; `sheetView`, `sheetContext`, `insertProposedCell`, `revealCell` |
| `tauri.ts` | `subscribe()`: suscripciones a eventos de Tauri que no hacen nada fuera de Tauri; `loadHomeDir()` |
| `updates.ts` | Reglas puras de las actualizaciones (con tests): cada cuánto se comprueba (`shouldAutoCheck`), orden de versiones, acciones por canal (`channelActions`), textos, enlaces y el formulario de errores prellenado (`issueUrl`) |
| `updater.svelte.ts` | `Updates`: comprobación automática y manual, descarga con progreso, «Reiniciar ahora» (vía `FileActions.restart`) |

**`lib/engine/`** — intérprete de celdas (ver «Motor en un Web Worker»).

**`lib/ai/`** — asistente:

| Archivo | Responsabilidad |
|---------|-----------------|
| `chat.svelte.ts` | Estado del chat y bucle del agente (máximo `MAX_TOOL_ROUNDS` = 8 rondas por mensaje) |
| `tools.ts` | Herramientas, modos de permiso y ejecución contra un `ToolHost` (puro) |
| `evaluate.ts` | `evaluate` en un motor auxiliar aislado |
| `context.ts` | Serializa la hoja como texto para el modelo |
| `prompt.ts` | Prompt de sistema y división de respuestas en texto y bloques de código |
| `presets.ts` | Plantillas de proveedores |
| `config.svelte.ts` | Configuración global del asistente (los perfiles viven en Rust) |
| `api.ts`, `types.ts` | Contrato con `src-tauri/src/ai/` |
| `testHost.ts` | `ToolHost` en memoria para los tests (la app no lo importa) |

**`lib/paths.ts`, `lib/timeAgo.ts`** — ayudantes puros compartidos: nombre de archivo, título y carpeta abreviada (con `~`) de una ruta; «hace N min» con una única escala.

**`lib/home/`** — `library.ts` (lógica pura de la pantalla de inicio: grupos como colecciones
virtuales de rutas, fijadas, recientes, filtro) y `previews.svelte.ts` (vistas previas perezosas,
en caché por ruta y fecha de modificación).

**`lib/ui/`** — estado y utilidades de presentación:

| Archivo | Responsabilidad |
|---------|-----------------|
| `state.svelte.ts` | Estado de UI compartido (`ui`, ocupado, foco, `scrollToCell`, avisos, memoria) |
| `editor.ts` | Extensiones de CodeMirror y atajos del editor de celda |
| `plotRender.ts` | Renderer 2D, sobre el canvas de pantalla y sobre canvas separados (PNG e impresión) |
| `plotExport.ts` | Exportar PNG de gráficos 2D y 3D; registro de vistas vivas |
| `plotActions.ts` | «Copiar como imagen» y «Guardar PNG» |
| `plot3d.ts` | Funciones puras 3D (malla, recorte, ticks, degradado) |
| `plot3dScene.ts` | Escena three.js (carga diferida) |
| `plot3dPool.ts` | Límite de contextos WebGL vivos (`MAX_LIVE_3D`) |
| `katex.ts`, `markdown.ts` | Render de LaTeX (con caché) y de Markdown |
| `external.ts` | `openExternal`: enlaces que salen de la app |
| `pdfBackground.ts` | Color de fondo de la hoja, para el PDF de tema oscuro |

**`lib/components/`** — componentes Svelte, por zona:

| Zona | Componentes |
|------|-------------|
| Ventana y comunes | `TopBar` (barra y menús), `Menu` (menú desplegable accesible), `Modal`, `Toasts`, `BusyIndicator`, `Icon` |
| Hoja | `Cell` (celda), `Editor` (CodeMirror, carga diferida; también de una línea), `Outputs` (salidas), `Inserter` (+ Cálculo / + Texto / + Gráfico), `PlotCell` (formulario y gráfico de una celda de gráfico), `MarkdownBody`, `Latex`, `Plot`, `Plot3D` |
| Inicio | `Home`, `SheetCard`, `GroupDialog` |
| Diálogos | `SettingsModal`, `CheatsheetModal`, `ConfirmDialog`, `RecoveryDialog`, `AboutDialog` (Acerca de Jaiden) |
| Actualizaciones | `UpdateBanner` (aviso «Jaiden X.Y.Z está disponible», según el canal) |
| Asistente | `AiPanel`, `AiMessage`, `AiToolCard`, `AiSettings` |

### Backend (Rust)

```
src-tauri/src/
├── main.rs              # Punto de entrada (no tocar: oculta la consola en Windows)
├── lib.rs               # Builder de Tauri, plugins y registro de comandos
├── expr/
│   ├── mod.rs           # Compilación a bytecode y evaluación
│   ├── parser.rs        # Lexer y parser de expresiones numéricas
│   └── funcs.rs         # Funciones disponibles en el evaluador
├── plot.rs              # Muestreo de funciones 2D (plot)
├── surface.rs           # Muestreo de superficies (plot3d)
├── integrate.rs         # Integración numérica (nintegrate)
├── files.rs             # Leer/escribir hojas (atómico, gzip con tope, BOM), binarios, ruta de lanzamiento
├── preview.rs           # Vista previa de hojas para la pantalla de inicio
├── recovery.rs          # Instantáneas de recuperación (autoguardado)
├── config.rs            # config.json v2, copias .bak y .corrupt-<ts>
├── memory.rs            # Límite de memoria (cgroups / systemd-run) y monitor
├── updates.rs           # Canal de actualización e instalación con tauri-plugin-updater
├── pdf.rs               # Exportación a PDF (WebKitGTK en Linux)
├── pdf_background.rs    # Fondo oscuro en el PDF exportado (lopdf)
└── ai/
    ├── mod.rs           # Estado, cliente HTTP compartido y comandos
    ├── config.rs        # Perfiles, permisos y ai.json
    ├── keys.rs          # Claves: llavero del SO / keys.json / memoria
    ├── wire.rs          # Dialectos openai y anthropic
    ├── sse.rs           # Parser incremental de SSE
    └── webfetch.rs      # Herramienta web_fetch
```

## Plataformas

Linux y Windows 10/11 (x64) se publican; macOS compila pero no se distribuye. El frontend y el motor
(Nerdamer en un Web Worker) son idénticos; lo que cambia es el webview y unas pocas piezas de Rust.

| Aspecto | Linux | Windows |
|---|---|---|
| Webview | WebKitGTK (`webkit2gtk`, `gtk` solo en `target_os = "linux"`) | WebView2 (instalador con `downloadBootstrapper`, silencioso) |
| Paquetes | deb, rpm, AppImage, pacman, tar.gz (x86_64 y aarch64) | NSIS `Jaiden_<v>_x64-setup.exe`, instalación por usuario, sin firma Authenticode |
| Actualizaciones | `updater` (AppImage), `apt` o `manual` | `updater` con el instalador NSIS; misma firma minisign y `latest.json` |
| Carpetas | `~/.config/com.jaiden.app` y `~/.local/share/com.jaiden.app` | `%APPDATA%\com.jaiden.app` (config y recuperación) y `%LOCALAPPDATA%\com.jaiden.app` (datos de WebView2) |
| Llaves de IA | Secret Service (D-Bus) | Administrador de credenciales (crate `keyring`) |
| `keys.json` | permisos `0600` | sin `0600`: permisos heredados del perfil de usuario |
| PDF | directo con `PrintOperation` + fondo oscuro (`pdf_background.rs`) | directo con `PrintToPdf` de WebView2 (`ICoreWebView2_7`: A4 vertical, márgenes de 8 mm, fondos, sin cabecera ni pie) + el mismo fondo oscuro; si el runtime no lo admite, cae al diálogo de impresión (`direct: false`) |
| Límite de memoria | cgroups con `systemd-run` | no se aplica (`supported: false`, la UI oculta el interruptor y el campo); solo se muestra el uso. Ver «Límite de memoria» |
| «Informar un problema» | `/etc/os-release` | `HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion` vía `win::hklm_string` y `updates::windows_name` (p. ej. «Windows 11 Pro 23H2, compilación 22631 (x86_64)»; Windows 11 se reconoce por la compilación >= 22000). Tipo de instalación: «Instalador de Windows (NSIS)» o «Exe portable de Windows» |
| Recuperación (pid vivo) | `/proc/<pid>` | `win::pid_alive`: `OpenProcess` + `GetExitCodeProcess` (`STILL_ACTIVE`); si el proceso existe pero no se puede abrir (acceso denegado) cuenta como vivo |
| Instancia única | no hay | no hay: abrir un `.jaiden` con la app abierta abre otra ventana, igual que en Linux |
| Pruebas E2E | `pnpm e2e` (tauri-driver + WebKitWebDriver) | no hay; el CI compila el instalador en `windows-build.yml` |

`src-tauri/src/win.rs` (solo se compila en Windows, con `windows-sys`) concentra las llamadas al sistema y
no decide nada: lectura de valores `REG_SZ` de `HKLM` (`hklm_string`), `pid_alive`, la lista de pares
proceso/padre con `CreateToolhelp32Snapshot` (`process_parents`), el conjunto de trabajo de un proceso
(`working_set_bytes`, el equivalente de VmRSS) y la RAM física total (`total_ram_mb`). Las decisiones están
en funciones puras con tests (`updates::decide_channel`, `windows_name`, `memory::descendants`).

Rutas del lado de Rust: `files::absolute_path` usa `std::path::absolute` en Windows y `canonicalize` en el
resto. `canonicalize` devuelve rutas `\\?\C:\...` que el frontend no reconoce como las del diálogo de
archivos ni las de «Abrir reciente».

Rutas: el frontend acepta `/`, `\`, mezclas, unidades (`C:\`) y UNC (`\\servidor\carpeta`); todo el
tratamiento de nombres, carpetas y títulos está en `src/lib/paths.ts` (puro y con tests). Los textos de la UI
que dependen del sistema usan `src/lib/platform.ts` (`isWindows()`, por el *user agent* del webview).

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

## Celdas de gráfico

Una celda `plot` guarda un formulario (`Cell.plot: PlotSpec`, en `types.ts`) y, en `source`, su comando
`plot(...)`/`plot3d(...)` equivalente (`sheet/plotSpec.ts → specToCommand`), que `SheetSession.editPlot`
mantiene sincronizado. El motor no sabe nada de ellas: `SheetRuns` ejecuta `source` como una celda de
cálculo más (mismo orden, mismo estado compartido, desactualizada si cambia el comando; nunca aislada),
con una sola diferencia: le pasa `RunOptions.params` (las constantes ajustables, abajo).

- **Rangos.** Los límites son texto. `specToCommand` deja un límite vacío con el valor por defecto de la
  hoja (forma corta si no hay ninguno) y pone entre paréntesis un nombre suelto (`(L)`): `plot` tomaría
  un nombre sin valor en última posición por la variable. Los límites constantes (`-2*pi`) se validan
  en el formulario con `evalConst`; los que nombran variables los evalúa el motor.
- **Formulario → gráfico.** `decoratePlotOutput` aplica a la salida del motor los colores
  (`PlotSeries.color`), las leyendas (`name`) y el rango Y fijo (`yView`, solo 2D); `Plot`, `Plot3D`,
  `plotRender` y `plotExport` los respetan y, sin ellos, se comportan como antes. Cambiar un color no
  cambia el comando, así que no vuelve a ejecutar.
- **Vista previa.** `PlotCell` vuelve a ejecutar la celda 450 ms después de que cambie su comando si el
  formulario es válido (también tras deshacer o una edición del asistente).
- **Deshacer.** `snapshotOf` copia el formulario y `sameSnapshot` lo compara: escribir en un campo se
  agrupa por campo (`beginEdit("<id>:<campo>")`); añadir/quitar funciones, cambiar 2D/3D o el eje Y
  son pasos propios.
- **Conversión.** Gráfico → cálculo escribe el comando (con las constantes sustituidas por su valor,
  `substituteSpec`); cálculo → gráfico solo si `parsePlotCommand` lee un único comando sin ambigüedad
  (un nombre suelto como límite depende de los valores de la hoja), y la celda se dibuja al momento.
- **Constantes ajustables (deslizadores).**
  - *Detección en el motor.* Con `RunOptions.params = { values, fallback }`, `runPlot`/`runPlot3D`
    tratan los símbolos libres que quedan después de que nerdamer sustituya las variables y funciones
    de la hoja (`prepareExpr`) como constantes: toman `values[nombre]` o `fallback` (1) y se listan en
    `item.params`, en orden de aparición. No lo son la variable del eje, `pi`/`e`, la unidad imaginaria
    (error como antes) ni un nombre llamado (`g(x)` sigue siendo «sin valor»). Los límites escritos
    como expresión (`2*L`, `(L)`) también ligan constantes; un nombre suelto nunca es límite en una
    celda de gráfico (`specToCommand` lo escribe `(L)`), lo que evita la ambigüedad de `plot(a, b, x, y)`.
    Así «lo que define la hoja» lo decide el propio contexto en el que corre la celda (celdas
    anteriores, no aisladas, funciones expandidas), sin una consulta aparte al worker.
  - *Simbólicas hasta el muestreo.* Las constantes nunca se asignan en nerdamer: quedan como símbolos en
    `PlotSeries.expr` (también dentro de una función de la hoja expandida, `f(x) = k*x^2`) y su valor
    viaja solo en `vars` hacia `sample_function`/`sample_surface`. Eso permite el camino rápido.
  - *Camino rápido.* `PlotCell` guarda en `live` el valor mientras se arrastra o anima y pasa los valores
    actuales a `Outputs` → `Plot`/`Plot3D` (`params`). Estos vuelven a muestrear con
    `{...item.vars, ...params}` (solo las que están en `vars`) usando su maquinaria de remuestreo: una
    petición en vuelo y la última gana, sin ejecutar la celda ni tocar el historial; `Plot` conserva el
    zoom, `Plot3D` reemplaza la geometría con `Scene3D.setData` (reutiliza mallas y materiales: un
    material nuevo recompilaría los shaders en cada fotograma). Mientras cambian, el rango Y (o z) queda
    fijo y solo crece (`holdY`, `heldZ`). Al soltar (`change`) el valor se guarda con `withParam` como
    edición de texto agrupada (`beginEdit("<id>:param:<nombre>")`), un paso de deshacer. `source` no
    cambia, así que la salida no queda desactualizada. Una constante usada en un rango vuelve a ejecutar
    la celda al soltarla (cambia el rango, no solo las muestras).
  - *Archivo.* `plot.params` guarda solo lo que difiere de `PARAM_DEFAULTS` y solo de nombres que siguen
    escritos; en memoria se conservan todos (si la hoja define el nombre, el ajuste vuelve cuando deja de
    definirlo).

**Nombres protegidos.** `nombre = ...` y `nombre(x) = ...` se rechazan según
`protectedNameProblem(name, kind, settings)` (`engine/runner.ts`, que recibe los ajustes desde
`runCell`):

- Siempre: la unidad imaginaria actual, las constantes de Nerdamer (`nerdamer.isReserved`, `e`,
  `pi`) y los comandos de Jaiden (`plot`, `plot3d`, `nintegrate`, `inf`, `infinity`).
- Si `protectBuiltins` (default `true`): las funciones de Nerdamer (lista leída en tiempo de
  ejecución con `nerdamer.functions().system`). Mensaje: "No puedes usar 'sin' como nombre: es una
  función de Nerdamer." Como variable, los nombres de una letra (`C`, `S`, que Nerdamer usa para las
  integrales de Fresnel) se permiten, salvo que `protectShortNames` (default `false`) lo prohíba.
  `protectShortNames` no tiene efecto si `protectBuiltins` es `false`.
- Siempre que esté en `protectedNames`: "No puedes usar 'g' como nombre: está en tu lista de nombres
  protegidos (Ajustes → Nombres protegidos)." Se comprueba al final, así que los mensajes anteriores
  no cambian.

En la hoja (`sheet/model.ts → cleanProtectedNames`) la lista se limpia al cargar: solo identificadores
válidos (`/^[A-Za-z_][A-Za-z0-9_]*$/`), sin duplicados y como máximo 50; lo demás se descarta. En
`config.json → sheetDefaults` (Rust, `SheetDefaults::merge`) las entradas inválidas también se
descartan y se avisa; un valor que no es lista se ignora y se avisa.

**Errores en español.** `engine/errors.ts` traduce los mensajes de Nerdamer con una tabla de
expresiones regulares (`ERROR_RULES`) sobre las plantillas del catálogo inglés de Nerdamer
(`node_modules/nerdamer/output/core/errors.js`, `EnglishErrorMessages`), explicando el porqué
(matriz singular, división por cero, número de argumentos con el uso correcto, paréntesis sin
cerrar con su posición, desigualdades en `solve`, sistemas con infinitas soluciones, ...). Lo que
no está en la tabla se muestra como "Nerdamer no pudo evaluar esta línea: <texto original>". Los
errores de Rust ya vienen en español y pasan sin tocar.

**Resultados sin evaluar.** Cuando Nerdamer no sabe calcular algo devuelve la llamada tal cual
(`limit(x^-1, x, 0, both)`). Eso no es un error: el ítem `result` lleva una nota opcional `note`
(`engine/notes.ts`) que se muestra discreta bajo el resultado, p. ej. "Nerdamer no pudo calcular
este límite de forma exacta..." o la sugerencia de `nintegrate` para integrales. Se detecta si el
resultado aún contiene `defint`, `integrate`, `limit`, `sum`, `product`, `laplace` o `ilt` (con
preferencia por la operación de nivel superior que escribió el usuario), y si `solve` /
`solveEquations` devuelven un conjunto vacío. `plot`/`nintegrate` siguen rechazando expresiones
sin evaluar (error con la misma explicación).

## Motor en un Web Worker

Nerdamer corre en un **Web Worker** para que un cálculo largo no congele la interfaz y se pueda
detener. Nerdamer no entra en el bundle principal (solo en el del worker).

```
engine/
├── runner.ts        # Intérprete puro (createRunner(backend)): usa nerdamer, recibe Rust inyectado
├── errors.ts        # Traducción de errores (tabla) — puro
├── notes.ts         # Notas de resultados sin evaluar — puro
├── calls.ts         # Funciones desconocidas (error en vez de producto implícito) y alias (re → realpart) — puro
├── inequalities.ts  # Inecuaciones de una variable: puntos críticos y tabla de signos
├── fallbacks.ts     # Complementos numéricos de defint, limit y sum (resultados marcados como aproximados)
├── numeric.ts       # Raíces de polinomios, estimación de límites y de series — puro
├── parse.ts         # Utilidades de texto de la sintaxis de celdas — puro
├── completions.ts   # Lista de autocompletado (funciones, constantes, palabras clave)
├── protocol.ts      # Tipos de los mensajes hilo principal ↔ worker
├── workerCore.ts    # Lado worker: cola ordenada de run/reset + cliente RPC (testeable sin Worker)
├── worker.ts        # Punto de entrada del worker (conecta workerCore con `self`)
├── workerEngine.ts  # Lado principal: MathEngine sobre el worker, sirve el RPC, cancel()
├── local.ts         # MathEngine en el mismo hilo (tests)
└── index.ts         # createEngine() = worker (new Worker(new URL("./worker.ts", ...), {type:"module"}))
```

- **RPC a Rust.** `invoke` de Tauri no existe dentro del worker. Cuando el runner necesita
  `sample_function`, `sample_surface` o `integrate_numeric` envía `{type:"rpc", id, method, args}`;
  el hilo principal llama al wrapper de `api.ts` y responde `{type:"rpc-result", id, ok, value|error}`.
- **Orden.** El worker procesa `run` y `reset` estrictamente en orden (un `run` que espera a Rust
  termina antes de que el siguiente mensaje toque el estado global de Nerdamer); `rpc-result` se
  atiende al instante. Cada `result` trae las completions actuales: `completions()` sigue siendo
  síncrono y devuelve la última lista recibida (builtins + unidad `i` tras reset/cancel).
- **Ajustes.** Se envían con cada `run`; la unidad imaginaria se aplica dentro del worker
  (`Parser.setImaginary`).
- **Detener.** `MathEngine.cancel()` termina el worker y crea uno nuevo; los `runCell` pendientes
  se rechazan con `EngineCancelled` (`isCancelled(e)`). Si el worker muere solo (p. ej. sin
  memoria) se reemplaza igual y se rechaza con un mensaje en español.
  - En la interfaz: mientras una celda corre, su botón de ejecutar se convierte en **Detener**
    (spinner; al pasar el ratón, icono de stop), y el botón "Ejecutar todo" de la barra pasa a
    "Detener" si la ejecución dura más de 0,4 s. A los **5 s** la celda muestra "Este cálculo está
    tardando…" con un botón Detener.
  - **Estado tras detener:** como el worker nuevo empieza vacío, *no* se re-ejecutan en silencio
    las celdas anteriores: se marca el estado como reiniciado. La celda detenida muestra (y un toast
    repite) "Se detuvo el cálculo. Las variables se reiniciaron; vuelve a ejecutar las celdas
    anteriores o usa Ejecutar todo.", se descartan las celdas en cola y todas las demás salidas
    quedan como desactualizadas (atenuadas). Se eligió así por ser más simple y predecible:
    re-ejecutar a ciegas podría repetir cálculos lentos (o el mismo que se detuvo), volver a pedir
    gráficos a Rust y depender de celdas editadas desde su última ejecución.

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

read_sheet(args: { path: string }): string          // contenido del archivo (gzip detectado y descomprimido)
write_sheet(args: { path: string; contents: string; compress?: boolean }): void
// compress=true → Rust guarda gzip(contents); el frontend envía JSON compacto en ese caso.
paths_exist(args: { paths: string[] }): boolean[]    // ¿existe cada ruta como archivo?
recovery_write(args: { sessionId; path: string | null; title; sheet: string }): void
recovery_delete(args: { sessionId }): void
recovery_list(args: { sessionId?: string }): { sessionId; path; title; savedAt; sheet }[]
// Ver "Autoguardado y recuperación".
write_binary(body: Uint8Array, header "x-path": encodeURIComponent(path)): void  // PNG; crea carpetas
export_pdf(args: { path: string; background?: string }): { direct: boolean }
// Linux: PDF directo vía webkit2gtk PrintOperation ("Print to File"), sin diálogo.
// Windows: PDF directo con PrintToPdf de WebView2; si el runtime no lo admite o falla, abre el
// diálogo de impresión del sistema (direct = false).
// Otros SO: abre el diálogo de impresión del sistema (direct = false).
// background: #rrggbb de la hoja oscura; se pinta bajo cada página (pdf_background.rs).
```

Otros comandos: `sheet_preview(path)` (vista previa para la pantalla de inicio),
`get_launch_path()` (hoja pasada al lanzar la app), y los de configuración, memoria, recuperación,
actualizaciones e IA descritos en sus secciones.

Errores: los comandos devuelven `Result<_, String>`; el mensaje se muestra en la celda.
Los diálogos de abrir/guardar usan `@tauri-apps/plugin-dialog` desde el frontend.

Los tipos compartidos del frontend están en `src/lib/types.ts` y los wrappers de
comandos en `src/lib/api.ts` (los del asistente, en `src/lib/ai/api.ts`).

## Formato de hoja `.jaiden` (JSON)

El formato (versión 2) está especificado en [`FORMAT.md`](FORMAT.md) (normativo) y en
[`jaiden-2.schema.json`](jaiden-2.schema.json). Resumen de la implementación:

- `src/lib/sheet/model.ts`: `serializeSheet` (serialización canónica: solo ajustes distintos del
  defecto, sin ids, `source` en líneas en modo plano, `plot` de las celdas de gráfico con
  `specToJson`) y `parseSheet` (v1 y v2, conserva claves y tipos de celda desconocidos; una celda de
  gráfico se lee de `plot` o, si falta o no vale, de `source`, y si no se puede se conserva intacta). Las instantáneas de recuperación (`recovery.rs` + `app/recovery.ts`)
  usan el mismo serializador.
- `src-tauri/src/files.rs`: `read` detecta gzip (`1f 8b`), tolera BOM y limita a **50 MB**
  descomprimidos; `gzip` es determinista (nivel 9, mtime 0, sin nombre, OS 255). `write_sheet`
  comprime cuando `compressSheets` está activo (el frontend envía JSON compacto). El Markdown nunca
  se comprime. `get_launch_path` devuelve la hoja pasada como primer argumento al lanzar la app
  (asociación de archivos; `memory.rs` reenvía los argumentos al relanzarse bajo `systemd-run`).
- Tests de conformidad: `src/lib/sheet/format.test.ts` + `src/lib/sheet/__fixtures__/`.

- Recuperar el JSON a mano: `zcat hoja.jaiden` (o `gunzip -c hoja.jaiden`).
- Para versionar hojas con Git conviene **desactivar la compresión** (Ajustes → Aplicación):
  sin comprimir se guarda JSON con sangría y los diffs se leen bien.

Los resultados no se guardan: se recalculan al abrir.
Exportar a Markdown: celdas markdown tal cual; celdas math como bloque de código
` ```nerdamer ` seguido de los resultados en `$$...$$`.
Los gráficos se exportan como PNG en `<nombre>_archivos/grafico-N.png` y se enlazan
dentro del bloque de salida. Los PNG se dibujan con el mismo renderer que la
pantalla (`src/lib/ui/plotRender.ts`).
Exportar PDF (`app/printPdf.ts` → comando `export_pdf`): estilos `@media print` + clase `printing` en
`<html>`; los canvas de gráficos se reemplazan por `<img>` en alta resolución durante la exportación.
En tema oscuro se envía el color de fondo (`ui/pdfBackground.ts`) y `pdf_background.rs` lo pinta bajo
cada página.
Los gráficos 3D (`plot3d`) se dibujan con three.js (carga diferida: `import()` dinámico de
`src/lib/ui/plot3dScene.ts`, así el bundle inicial no crece). Se exportan igual que los 2D:
PNG con `preserveDrawingBuffer` (render + `toBlob` en el mismo turno), `grafico-N.png` en
Markdown y `<img>` de alta resolución en el PDF. Los ayudantes puros (malla, recorte de
percentiles 2–98 con margen, ticks, degradado) están en `src/lib/ui/plot3d.ts`.
Las celdas de un tipo desconocido (FORMAT.md) se exportan como un comentario `<!-- jaiden:cell type=x -->` seguido de su fuente en un bloque de código.
Las celdas de gráfico se exportan como ` ```jaiden-plot ` con el JSON de `plot` (con colores y leyendas
aplicados a su PNG).
Importar Markdown: inverso (bloques ` ```nerdamer ` → celdas math, ` ```jaiden-plot ` → celdas de gráfico
(JSON o un comando; si no se lee, celda math), el resto → markdown). Una celda aislada se exporta como ` ```nerdamer isolated ` y se importa igual.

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
  protectBuiltins: boolean;  // proteger los nombres de funciones de Nerdamer (default true)
  protectShortNames: boolean; // además, C y S como variables; solo si protectBuiltins (default false)
  protectedNames: string[];  // lista del usuario de nombres protegidos (default []; máx. 50)
  theme: "dark" | "light";    // se lee/escribe por compatibilidad de archivo, pero se IGNORA al mostrar:
                             // el tema es de la aplicación (ver "Configuración de la aplicación")
}
```

Los valores iniciales de una hoja nueva salen de `config.json → sheetDefaults` (todos los campos
menos `theme`); Ajustes → "Usar como predeterminado para hojas nuevas" los actualiza.

## Configuración de la aplicación

`<app_config_dir>/config.json` (`~/.config/com.jaiden.app/config.json` en Linux), propiedad de
Rust (`src-tauri/src/config.rs`); el frontend la carga al arrancar en `src/lib/appConfig.svelte.ts`.

```jsonc
{
  "schemaVersion": 2,
  "memoryLimitMb": 1024,        // ausente = nunca configurado (rige 1024); null = sin límite
  "theme": "system",            // "dark" | "light" | "system"
  "compressSheets": true,       // .jaiden en gzip
  "sheetDefaults": {            // Settings menos theme
    "showDecimal": true, "precision": 10, "plotSamples": 1000,
    "plotXMin": -10, "plotXMax": 10, "autoRun": false, "imaginaryUnit": "i",
    "protectBuiltins": true, "protectShortNames": false, "protectedNames": []
  },
  "recentFiles": [],            // máx. 30 rutas, la más reciente primero
  "welcomeShown": false,        // ya se mostró la hoja de bienvenida
  "groups": [],                 // grupos de la pantalla de inicio (colecciones virtuales de rutas)
  "pinned": [],                 // rutas fijadas en la pantalla de inicio
  "checkUpdates": true,         // buscar actualizaciones al iniciar (como mucho cada 24 h)
  "lastUpdateCheck": null       // ms de la última comprobación automática (null = nunca)
}
```

- **Migración**: un archivo sin `schemaVersion` es v1 (`{ "memoryLimitMb": n|null }`). Al leerlo se
  interpreta (v1 `null` = sin límite explícito; v1 fuera de rango = sin límite, como antes) y se
  reescribe como v2 conservando la v1 en `config.json.bak`. Una `schemaVersion` mayor que la
  conocida se respeta (no se degrada).
- **Validación por campo**: cada campo inválido vuelve a su valor por defecto sin tocar el resto, y
  se avisa al frontend. Las **claves desconocidas se conservan** al reescribir (también las que usa
  Rust internamente, p. ej. `aiKeysInFile`) y no se envían al frontend.
- **Robustez**: escritura atómica (`files::write`: tmp + fsync + rename + fsync del directorio) y
  copia `config.json.bak` del último archivo válido antes de cada escritura. Si el archivo no se
  puede interpretar se renombra a `config.json.corrupt-<unix-ts>`, se carga el `.bak` (o los
  valores por defecto), se reescribe y se encola **un aviso** que el frontend recoge una sola vez
  con `take_config_warnings` (toast "La configuración estaba dañada; se restauró ..."). Lo mismo
  vale para `ai.json` (`config::read_recovering` / `write_with_backup` son genéricos) y
  `keys.json` (se aparta sin copia de seguridad para no duplicar secretos).
- **Comandos**: `get_app_config` → config con `memoryLimitMb` ya resuelto; `set_app_config(patch)`
  fusiona (objetos anidados como `sheetDefaults` se fusionan campo a campo), valida todo antes de
  aplicar y devuelve la config nueva; `take_config_warnings`. `get_memory_config` /
  `set_memory_config` siguen existiendo (escriben `memoryLimitMb` en este mismo archivo).
- **Tema**: `"system"` sigue `prefers-color-scheme`. El tema ya no se guarda por hoja.
- `recentFiles` se actualiza al abrir/guardar y se muestra en "Abrir reciente" (ver más abajo).
- `welcomeShown` (bool, por defecto `false`): la hoja de bienvenida ya se mostró. El frontend lo
  pone a `true` la primera vez; mientras la config no cargó vale `true` para no mostrarla por error.

## Actualizaciones

`src-tauri/src/updates.rs` (Rust), `src/lib/app/updates.ts` (reglas puras) y
`src/lib/app/updater.svelte.ts` (`Updates`); el aviso es `UpdateBanner.svelte` y el diálogo
`AboutDialog.svelte`. La publicación (claves, `latest.json`, repositorio APT) está en
[RELEASING.md](RELEASING.md).

**Canal.** Quién actualiza depende de cómo se instaló, para no chocar nunca con el gestor de paquetes.
El empaquetador de Tauri graba el tipo de paquete en el binario (`tauri::utils::platform::bundle_type()`:
AppImage, Deb, Rpm, Pacman o nada). `updates::decide_channel` (pura, con tests sobre entradas inyectadas):

| Instalación | Canal | La app |
|---|---|---|
| AppImage (con `APPIMAGE` en el entorno y la clave pública real) | `updater` | descarga, verifica, instala; ofrece reiniciar |
| `.deb` y existe `/etc/apt/sources.list.d/jaiden.list` (o `.sources`) | `apt` | solo avisa: `sudo apt update && sudo apt upgrade` (copiar) |
| `.deb`/`.rpm` sueltos, Arch, tar.gz, compilado, desconocido | `manual` | solo avisa: novedades y página de descarga (nunca pkexec) |
| Instalador NSIS de Windows, con clave real | `updater` | `update_install` solo descarga y verifica la firma minisign; el instalador lo lanza `restart_app` (ver abajo) |
| macOS (futuro), con clave real | `updater` | — |

Sin la clave pública real en `tauri.conf.json` (marcador `PENDIENTE: …`) ningún paquete es `updater`.

**Comandos.** `update_channel()` → `{channel, bundle, disabled, version, os}`; `update_check()` →
`{status: "disabled" | "upToDate" | "available", version?, notes?, date?}` (usa el plugin con el mismo
`latest.json` para todos los canales: en un .deb el plugin cae a la entrada `linux-<arch>` del
AppImage, que solo sirve para saber la versión) y guarda la actualización encontrada;
`update_install(onEvent)` la descarga e instala **solo en el canal `updater`** (en los demás devuelve un
error explicativo) y emite `progress {downloaded, total}` e `installing`. No reinicia: el frontend
llama a `restart_app` a través de `FileActions.restart()`, que antes ofrece guardar la hoja. Los
errores del plugin se traducen (`updates::error_message`: sin conexión, firma inválida, sin descarga
para este sistema…). El plugin **no** tiene permisos en las capabilities: el webview solo usa estos
tres comandos. `tauri-plugin-process` no hace falta (`restart_app` ya existe).

**Windows.** El canal `updater` solo corresponde a un exe instalado por NSIS (`windows_install_is_managed`:
con `uninstall.exe` al lado o dentro de una raíz de instalación); un exe suelto o compilado es `manual`. Instalar cierra la app, así
que `update_install` solo hace `update.download` (que ya verifica la firma) y guarda `(update, bytes)` en
`UpdateState.downloaded`; la fase `ready` del frontend significa «descargada y verificada», no «instalada»
(`updateTexts` en `updates.ts`, según `bundle === "nsis"`). La instalación ocurre en `restart_app`, que llama a
`updates::install_downloaded`: lanza el instalador en modo pasivo (barra de progreso, sin preguntas), el
proceso termina y el instalador vuelve a abrir Jaiden. `restart_app` va después de ofrecer guardar la hoja.
Con «Más tarde» y cierre de Jaiden, la descarga se pierde: se ofrece de nuevo en la próxima búsqueda. En
Linux `install_downloaded` no hace nada (la actualización ya se instaló en `update_install`).

**Cuándo.** `Updates.autoCheck()` corre 4 s después de mostrar la primera pantalla, si
`checkUpdates` (Ajustes → Actualizaciones) y han pasado 24 h desde `lastUpdateCheck` (se anota al
intentarlo, aunque falle); sus errores no se muestran. Más → Buscar actualizaciones y el botón de Acerca
de Jaiden comprueban siempre y muestran el resultado o el error. `JAIDEN_DISABLE_UPDATES=1` desactiva
toda comprobación (las E2E lo usan).

**Seguridad.** `plugins.updater` en `tauri.conf.json`: endpoint
`https://github.com/beresiartejuan/jaiden/releases/latest/download/latest.json`, `pubkey` y
`requireSignedVersion: true` (la firma minisign lleva la versión en el comentario de confianza; un
`latest.json` manipulado no puede emparejar un número nuevo con un AppImage viejo).
`bundle.createUpdaterArtifacts: true` hace que `tauri build` firme el AppImage (`.AppImage.sig`): por
eso empaquetar exige `TAURI_SIGNING_PRIVATE_KEY`; `--no-bundle` y `cargo` no.

## Autoguardado y recuperación

`src-tauri/src/recovery.rs` (Rust) y `src/lib/app/recovery.ts` (`RecoverySnapshots`). Mientras la hoja
está *dirty*, `App.svelte` dispara `RecoverySnapshots.save()` cada 5 s (`SNAPSHOT_INTERVAL_MS`) y al
perder el foco / ocultarse la ventana; la escritura es
`recovery_write(sessionId, path, title, sheet)` → `<app_data_dir>/recovery/<sessionId>.jaiden`:
gzip de `{sessionId, pid, path, title, savedAt, sheet}` (`sheet` = el `.jaiden` compacto), con
escritura atómica (`files::write_bytes`). `sessionId` lo genera el frontend (`crypto.randomUUID()`;
Rust solo acepta `[A-Za-z0-9_-]{1,64}` para que sea un nombre de archivo seguro). Solo se reescribe
si hubo cambios (`rev` ≠ última instantánea); las operaciones van encadenadas para que un borrado
nunca se adelante a una escritura en vuelo.

- **Se borra** (`recovery_delete`, `RecoverySnapshots.drop()`) al quedar la hoja limpia (guardar,
  Nuevo/Abrir/Recuperar tras "No guardar"), al cerrar o reiniciar con normalidad (también tras "No
  guardar"). Si se cancela un diálogo de abrir tras "No guardar", la hoja sigue sucia y conserva su
  instantánea. Al cerrar o reiniciar se pausan las instantáneas (`pause()`).
- **Al arrancar** (`app/startup.ts`), `recovery_list(sessionId)` devuelve las de sesiones caídas, más reciente primero:
  excluye la sesión actual y las de procesos vivos (`pid`: `/proc/<pid>` en Linux, `kill -0` en otros
  Unix; en Windows se asume caído), así varias ventanas/instancias no se pisan. De paso **limpia**
  los archivos dañados, los de más de 30 días y los que superen el tope de 20.
- **Diálogo** (`RecoveryDialog.svelte`): "¿Recuperar la hoja «X» (hace N min)?" con Recuperar /
  Descartar; con varias, una lista con Recuperar/Descartar por fila y "Descartar todas".
  Cerrarlo (Esc/X) = decidir luego: los archivos siguen ahí. Lo recuperado se abre *dirty* y
  conserva su ruta original. Si hay instantáneas no se muestra la hoja de bienvenida ese arranque.

## Deshacer / rehacer de la hoja

- `sheet/history.ts` (puro, con tests): `SheetHistory` guarda instantáneas `{title, cells}`
  (máx. 100 pasos, `HISTORY_LIMIT`; `push(label, estadoAnterior)` limpia lo rehacible).
- `sheet/editHistory.svelte.ts` (`EditHistory`) agrupa los textos (celda o título) como **un paso por
  ráfaga**: se confirma tras 1,2 s sin teclear (`EDIT_PAUSE_MS`), al salir el foco de la hoja o antes
  de cualquier otra operación, de modo que el deshacer por carácter lo sigue haciendo CodeMirror.
- `sheet/session.svelte.ts` (`SheetSession`) registra, antes de aplicar cada operación, añadir /
  eliminar / mover / duplicar celda, cambiar tipo, aislar y las ediciones del asistente. `undo()` y
  `redo()` restauran la instantánea, marcan como desactualizadas las salidas afectadas y enfocan la
  celda cambiada.
- Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y: `app/shortcuts.ts` decide la acción y `App.svelte` la ejecuta. Actúan
  sobre la hoja solo si el foco **no** está en un editor, `input`, `textarea` o `select`
  (`isTextTarget`; ahí rige el deshacer nativo). Los botones Deshacer/Rehacer de la barra muestran
  qué harán; tras eliminar una celda un toast ofrece "Deshacer" (solo si ese paso sigue siendo el
  último). Los resultados de celdas restauradas no se recuperan (hay que ejecutarlas). El historial
  se vacía al abrir/crear/recuperar otra hoja (`history.reset`).

## Recientes, pantalla de inicio y hoja de bienvenida

- `recentFiles` se ofrece en el menú **Abrir reciente** de la barra (`TopBar.svelte`: las 6 primeras,
  y «Limpiar lista de recientes») y en la pantalla de inicio (`Home.svelte`, junto a las fijadas y los
  grupos de `home/library.ts`). Los nombres y carpetas se presentan con `lib/paths.ts` y `lib/timeAgo.ts`.
- Abrir una ruta pasa por la guarda de cambios sin guardar (`FileActions.resolveUnsaved()`). Si la
  apertura falla, `paths_exist` (Rust) distingue un archivo que ya no existe (se quita de la lista
  con un aviso) de otros errores (se muestran en un aviso).
- `src/lib/sheet/welcome.ts`: la hoja de bienvenida (tutorial). Se carga solo en el primer arranque
  (`welcomeShown`, decidido en `app/startup.ts`) y desde Ayuda → "Hoja de bienvenida" o desde la
  pantalla de inicio; las hojas nuevas salen vacías. `welcome.test.ts` ejecuta todas sus celdas en
  el motor (con la API de Rust simulada).

## Límite de memoria

Configuración **de la aplicación** (no de la hoja): campo `memoryLimitMb` de `config.json`.
Mínimo 512 MB, máximo la RAM total. **Por defecto 1 GB**: si el usuario nunca lo configuró (archivo
o campo ausente) el límite es 1024 MB, salvo que la RAM total sea < 1536 MB (entonces sin límite);
`null` explícito significa "sin límite". Lo gestiona `src-tauri/src/memory.rs` (el archivo,
`config.rs`).

- **Aplicación (Linux)**: `memory::startup()` corre antes de Tauri. Si el límite
  configurado difiere del marcador `JAIDEN_MEM_SCOPE` (`none` o MB) con que se lanzó el
  proceso, hace `exec` de
  `systemd-run --user --scope --quiet -p MemoryHigh=<90%>M -p MemoryMax=<N>M -- <exe> <args>`
  (sin límite: mismo comando sin `-p`, que escapa del scope limitado). Los procesos hijos
  (WebKitWebProcess, red) heredan el cgroup. Guarda anti-bucle: marcador + `JAIDEN_MEM_HOPS`.
  Si falta `systemd-run`/`systemctl --user`, arranca normal y `get_memory_config` informa `reason`.
  La decisión es la función pura `memory::decide`.
- **Comandos**: `get_memory_config`, `set_memory_config(limitMb)` (no reinicia),
  `get_memory_usage`, `restart_app` (lo invoca `FileActions.restart()` tras el diálogo de cambios sin guardar).
- **Uso**: `memory.current`/`memory.max` del cgroup propio si hay límite; si no, suma de RSS
  del proceso y descendientes. Un hilo emite el evento `memory-usage` cada 2 s; el frontend
  avisa una vez al 85 % (se rearma por debajo del 75 %).
- Si se alcanza el límite, el kernel puede matar el proceso web y la pantalla queda en blanco.
- **Windows**: el límite no se implementa. `get_memory_config` devuelve `supported: false` y la UI oculta el
  interruptor y el campo; `memory::startup` no hace nada. Solo se muestra el uso real: `usage()` suma el
  conjunto de trabajo (`win::working_set_bytes`) de Jaiden y sus descendientes (`msedgewebview2.exe` y sus
  procesos de renderizado y GPU, hallados con `win::process_parents` y `memory::descendants`). Motivo: un Job
  Object con tope lo heredarían los procesos que Jaiden lanza (el navegador, el instalador del updater) y
  WebView2 falla de forma impredecible al alcanzarlo. `restart_app` en Windows lanza el instalador si hay una
  actualización descargada (ver «Actualizaciones»).

## Asistente de IA

Chat lateral con un agente que usa herramientas (ver «Herramientas y permisos» al final de esta
sección); con «Usar herramientas» desactivado en el perfil solo lee la hoja y propone
texto/celdas en bloques de código. El backend
(`src-tauri/src/ai/`) solo hace HTTP de chat, guarda perfiles y gestiona claves. Contrato
con el frontend: `src/lib/ai/types.ts` y `src/lib/ai/api.ts`.

```
ai/
├── mod.rs        # Estado (cliente reqwest único, claves, peticiones en curso) y comandos Tauri
├── config.rs     # Perfil, permisos, validación, ai.json (escritura atómica con files::write)
├── keys.rs       # Claves: llavero del SO / keys.json (opt-in, 0600) / memoria; JAIDEN_AI_KEY; redacción
├── sse.rs        # Parser SSE incremental (CRLF, data multilínea, cortes de UTF-8)
├── wire.rs       # Dialectos openai/anthropic: petición, mapeo de eventos, errores
└── webfetch.rs   # Herramienta web_fetch: GET público con defensas SSRF (ver «Herramientas y permisos»)
```

- **Perfiles**: `<app_config_dir>/ai.json` (`{profiles, activeProfileId}`), sin claves. Id vacío al
  guardar → id aleatorio de 8 hex. Validación en español: nombre y modelo no vacíos, `baseUrl`
  http(s) (http solo para localhost/127.0.0.1/::1/`*.local`), `maxTokens` 1..=200000,
  `anthropicVersion` no vacío si es anthropic, cabeceras extra válidas y distintas de
  Authorization / x-api-key / content-type / anthropic-version. Se quitan las `/` finales de la URL.
- **Claves** (solo escritura desde el frontend; ningún comando las devuelve): crate `keyring` 4
  (feature `v1`: Secret Service por D-Bus en Linux, Keychain, Credential Manager), servicio
  `com.jaiden.app`, usuario `ai-profile:<id>`. `keyStorage` (en `ai_get_config`):
  - `"keyring"`: llavero del SO (principal).
  - `"memory"`: no hay llavero (o falló al guardar): mapa en memoria, se pierde al cerrar.
  - `"file"`: **opt-in** ("Guardar en archivo local", comando `ai_set_key_file_storage(enabled)`, solo
    se ofrece cuando no hay llavero). `<app_config_dir>/keys.json` = `{ "<profileId>": "<clave>" }`,
    creado con permisos **0600** (Unix) y escritura atómica. **No está cifrado**: la UI lo advierte
    de forma explícita. Al activarlo se mueven las claves de la sesión al archivo; al desactivarlo
    vuelven al llavero/memoria y se borra el archivo. La preferencia vive en `config.json` (`aiKeysInFile`).
  - Variable de entorno **`JAIDEN_AI_KEY`**: se usa como clave del perfil *activo* cuando este no tiene
    ninguna guardada (útil en CI/uso avanzado). Cuenta como `hasKey` y se redacta como cualquier clave.
  Las claves se reemplazan por `***` en cualquier texto de error y nunca se registran ni se devuelven.
- **Dialectos**: `openai` → `POST {base}/chat/completions` (base con `/v1`);
  `anthropic` → `POST {base}/v1/messages` con `anthropic-version` (base sin `/v1`). Autenticación
  por `authStyle` (`bearer`, `x-api-key`, `none`) y cabeceras extra del perfil. No se envían
  temperature/top_p/top_k/thinking. SSE → `text`, `reasoning`, `done` (stopReason normalizado
  `end|max_tokens|other`, usage si llega) o `error`.
- **Errores**: HTTP no 2xx → `"El proveedor respondió <status>: <mensaje>"` (incluye
  `metadata.raw` de OpenRouter), con `status` y `retryAfterSeconds` (cabecera `Retry-After` o
  `retry_after_seconds` del cuerpo). Fallos de red → mensaje en español.
- **Comandos**: `ai_get_config`, `ai_save_profile`, `ai_delete_profile`, `ai_set_active_profile`,
  `ai_set_key`, `ai_set_key_file_storage`, `ai_set_permissions`, `ai_list_models`,
  `ai_test_connection`, `ai_web_fetch(url)`, `ai_chat(request, onEvent)` (devuelve el id
  de petición al instante y transmite en una tarea tokio; los errores previos —perfil inexistente,
  sin clave, mensajes inválidos— son el `Err` del propio comando), `ai_cancel_chat(requestId)`
  (aborta la tarea y **no envía ningún evento más**; un id desconocido no es error).
- **HTTP**: un `reqwest::Client` compartido (rustls, gzip, connect timeout 15 s, sin timeout total
  en streams, 60 s en listar modelos / probar conexión). User-Agent `Jaiden/<versión>`.
- **Pruebas en vivo**: `JAIDEN_TEST_OPENROUTER_KEY=… cargo test -- --ignored live_ --nocapture`.

### Herramientas y permisos

- **Bucle** (`src/lib/ai/chat.svelte.ts`): el modelo responde en streaming; las llamadas a
  herramientas llegan como eventos `toolCall` (Rust ensambla los argumentos de ambos dialectos en
  `wire.rs`), el frontend las ejecuta y reenvía los resultados (mensajes `tool`, que Rust traduce a
  `tool_calls`/`role: tool` en OpenAI y a `tool_use`/`tool_result` en Anthropic). Máximo 8 rondas por
  mensaje del usuario; «Detener» aborta el bucle, rechaza aprobaciones pendientes y cancela la
  ejecución en curso. Si el proveedor responde que no admite herramientas, se reintenta sin ellas.
- **Herramientas** (`tools.ts`): `read_sheet`, `read_cell`, `insert_cell`, `edit_cell`,
  `delete_cell`, `run_cells`, `evaluate`, `web_fetch`. Actúan sobre la hoja a través de `ToolHost`,
  que implementa `app/aiHost.svelte.ts` sobre `SheetSession`: cada mutación usa los métodos de la
  sesión, que registran un paso de deshacer y llaman a `touch()`, igual que una edición del usuario,
  así que Ctrl+Z la revierte. Las celdas de gráfico aparecen en el contexto como `(gráfico)` con su
  comando, su formulario (`Formulario: {...}`, con `params`) y sus constantes con su valor
  (`Constantes (deslizadores): a = 2`); `insert_cell` con `type: "plot"` y `edit_cell` sobre
  una celda de gráfico reciben el formulario en `plot` (el mismo JSON del archivo; también un comando
  en `source`), validado con `validateSpec` (los errores vuelven al modelo por campo). Como toda
  celda de gráfico, se redibuja sola tras insertarla o editarla.
- **`evaluate`** (`evaluate.ts`) usa una segunda instancia del motor (otro Worker) como borrador: se
  siembra reproduciendo las celdas de cálculo de la hoja (con caché) y la expresión corre ahí; el
  motor y las celdas de la hoja no se tocan. Si la expresión define algo, se resiembra después.
- **`web_fetch`** (`ai/webfetch.rs`): solo GET http/https, sin credenciales en la URL, resuelve el
  DNS y rechaza IPs locales/privadas/link-local (también en cada redirección, máx. 3; la conexión se
  fija a la IP comprobada), 10 s en total, 1 MB de cuerpo, HTML a texto, salida de ~20 000 caracteres.
- **Permisos globales** en `ai.json` (`permissions`, con `serde(default)`; los archivos antiguos
  cargan con los valores por defecto): leer la hoja (sí/no), insertar, modificar/borrar, ejecutar,
  evaluar e internet (`allow`/`ask`/`block`). Lo bloqueado no se envía al modelo; «Preguntar» muestra
  una tarjeta de aprobación en el chat. El perfil tiene además `useTools` (por defecto activado).

## Pruebas

- **Unitarias del frontend** (`pnpm test`, Vitest): `src/**/*.test.ts`, junto a cada módulo.
- **Rust** (`cargo test` en `src-tauri/`): en el mismo archivo que el código.
- **De extremo a extremo** (`pnpm e2e` → `scripts/e2e.sh`, solo Linux): `e2e/` es un paquete aparte
  (WebdriverIO 9 + mocha, versiones exactas, su propio lockfile) que maneja el binario real
  (`src-tauri/target/debug/jaiden`, compilado con `pnpm tauri build --debug --no-bundle`) a través de
  `tauri-driver` y `WebKitWebDriver`.
  - `e2e/wdio.conf.js`: por **cada archivo de pruebas** crea una carpeta temporal y arranca
    `tauri-driver` con `XDG_CONFIG_HOME`/`XDG_DATA_HOME`/`XDG_CACHE_HOME`/`XDG_STATE_HOME`/`HOME`
    dentro de ella (así `app_config_dir`/`app_data_dir`, la caché de WebKit y `memory.rs` usan esa
    carpeta) y `DBUS_SESSION_BUS_ADDRESS` apuntando a un socket inexistente (sin llavero del SO: el
    almacén de claves cae a memoria). Quita `JAIDEN_AI_KEY` del entorno y pone
    `JAIDEN_DISABLE_UPDATES=1` (ninguna comprobación de actualizaciones real).
  - `e2e/scenarios.js`: `config.json` sembrado por archivo (`memoryLimitMb: null` para no relanzar
    bajo `systemd-run`; `welcomeShown` decide Inicio o bienvenida) y argumentos de la app. Abrir y
    guardar se prueban sin diálogos nativos: la hoja (`e2e/fixtures/ejemplo.jaiden`, copiada a la
    carpeta temporal) se pasa como argumento (`get_launch_path`) y Ctrl+S guarda en esa ruta; la
    prueba lee el archivo (gzip) desde Node.
  - `e2e/specs/*.e2e.js`: Inicio, bienvenida, cálculo (resultado, decimal, error, celda aislada,
    deshacer una eliminación), gráficos (píxeles del canvas con `getImageData`), abrir/guardar,
    ajustes y tema. Sin `data-testid`: roles, `aria-label` y textos. No se prueban los diálogos
    nativos (abrir/guardar como/exportar PDF) ni el asistente.
  - CI: `.github/workflows/e2e.yml` (ubuntu-22.04, `webkit2gtk-driver` + Xvfb, `tauri-driver` en
    caché). Fuera de `checks.yml`: no bloquea la release.

## Identidad gráfica

Los activos de marca (icono, marca para la interfaz, colores) viven en `branding/`; ver `branding/README.md`. Los iconos de `src-tauri/icons/` se generan desde `branding/jaiden-icon.svg`, y la marca de la barra superior es `src/lib/components/Mark.svelte`.
