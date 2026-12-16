// Hoja de bienvenida (tutorial interactivo). Se muestra en el primer arranque y desde el menú «Más opciones».
// Cada celda de cálculo se ejecuta de verdad en welcome.test.ts: mantenla válida en Nerdamer.
import { DEFAULT_SETTINGS, type Cell, type SheetDefaults } from "../types";
import { makeSheet, newCell, newPlotCell } from "./model";
import { parsePlotCommand } from "./plotSpec";

export const TUTORIAL_URL = "https://beresiartejuan.github.io/jaiden/guia/sintaxis#que-es-nerdamer";

/** [tipo, contenido] de cada celda, en orden. Una celda de gráfico se escribe como su comando plot(...). */
export const WELCOME_SOURCES: readonly (readonly ["markdown" | "math" | "plot", string])[] = [
  [
    "markdown",
    [
      "# Bienvenido a Jaiden",
      "",
      "Un cuaderno de matemáticas: escribes expresiones, obtienes resultados **exactos** en LaTeX y puedes graficar funciones, todo en una misma hoja.",
      "",
      "Una hoja se compone de **celdas**. Hay tres tipos:",
      "",
      "- **Cálculo**: contienen expresiones de [Nerdamer](https://nerdamer.com), una instrucción por línea. Se ejecutan y muestran su resultado debajo.",
      "- **Texto**: Markdown con matemáticas (como esta). Haz doble clic para editarla; **Esc** o **Shift+Enter** la vuelve a renderizar.",
      "- **Gráfico**: un formulario para dibujar funciones sin escribir comandos.",
      "",
      "Usa los botones **+ Cálculo**, **+ Texto** y **+ Gráfico** entre celdas para añadir más.",
    ].join("\n"),
  ],
  [
    "markdown",
    "## 1. Tu primera celda\n\nHaz clic en la celda de abajo y pulsa **Shift+Enter**: la ejecuta y salta a la siguiente. **Ctrl+Enter** ejecuta y se queda; **Ctrl+Shift+Enter** ejecuta toda la hoja.",
  ],
  ["math", "# Las líneas que empiezan con # son comentarios\n2 + 3*4\nsqrt(2)\n(x + 1)^3"],
  [
    "markdown",
    "## 2. Variables y funciones\n\nAsigna con `=`. Las celdas comparten variables y funciones, así que puedes definirlas una vez y usarlas más abajo.",
  ],
  ["math", "a = 5\nf(x) = x^3 - 3*x + a\nf(2)\nf(y + 1)"],
  [
    "markdown",
    "## 3. Cálculo simbólico\n\n`diff` deriva, `integrate` integra y `solve` resuelve ecuaciones (igualadas a cero). También tienes `factor`, `expand`, `simplify`, `limit`, `sum`…",
  ],
  ["math", "diff(f(x), x)\nintegrate(f(x), x)\nsolve(x^2 - 5*x + 6, x)\nfactor(x^2 - 1)"],
  [
    "markdown",
    "## 4. Gráficos 2D\n\n`plot(expr1, expr2, …, x, mín, máx)` dibuja una o varias funciones. En el gráfico: rueda para acercar, arrastra para mover y doble clic para restablecer.",
  ],
  ["math", "plot(f(x), diff(f(x), x), x, -3, 3)"],
  [
    "markdown",
    "## 5. Celdas de gráfico\n\nCon **+ Gráfico** dibujas sin escribir `plot`: eliges 2D o 3D, escribes las funciones y el rango, y el gráfico se actualiza solo. Puede usar lo que definen las celdas de arriba, como `f`. Una letra que la hoja no define, como `k`, es una **constante**: muévela con su deslizador y el gráfico cambia al momento (▶ la anima). Pulsa **Editar** para ver todos sus controles.",
  ],
  ["plot", "plot(f(x), k*sin(x), x, -2, 2)"],
  [
    "markdown",
    "## 6. Superficies 3D\n\n`plot3d(expr, x, xmín, xmáx, y, ymín, ymáx)` dibuja z = f(x, y). Arrastra para girarla.",
  ],
  ["math", "plot3d(sin(sqrt(x^2+y^2)), x, -6, 6, y, -6, 6)"],
  [
    "markdown",
    "## 7. Integrales numéricas\n\nCuando no hay primitiva simple, `nintegrate(expr, x, a, b)` calcula la integral definida con números. Acepta `inf` y `-inf` como límites.",
  ],
  ["math", "# La integral de Gauss: da sqrt(pi)\nnintegrate(e^(-x^2), x, -inf, inf)\nnintegrate(sin(x)/x, x, 1, 10)"],
  [
    "markdown",
    [
      "## 8. Asistente de IA",
      "",
      "Pulsa **Ctrl+Shift+A** para abrir el asistente: lee tu hoja y te propone celdas. Por defecto te pide permiso antes de insertar, cambiar o ejecutar celdas, y no accede a internet; puedes ajustar cada permiso en **Ajustes**, donde también configuras tu proveedor.",
      "",
      "## Para seguir",
      "",
      `- Tutorial completo en línea: [${TUTORIAL_URL}](${TUTORIAL_URL})`,
      "- **Ctrl+S** guarda, **Ctrl+O** abre, **Ctrl+N** crea una hoja nueva, **Ctrl+P** exporta a PDF.",
      "- **Ctrl+Z** / **Ctrl+Shift+Z** deshacen y rehacen cambios en la hoja (añadir, borrar o mover celdas).",
      "- Puedes volver a abrir esta hoja desde el menú **⋯ (Más opciones) → Hoja de bienvenida**.",
    ].join("\n"),
  ],
];

export function welcomeCells(): Cell[] {
  return WELCOME_SOURCES.map(([type, source]) =>
    type === "plot" ? newPlotCell(parsePlotCommand(source)!, DEFAULT_SETTINGS) : newCell(type, source),
  );
}

export function welcomeSheet(defaults?: Partial<SheetDefaults>) {
  return makeSheet("Bienvenido a Jaiden", welcomeCells(), defaults);
}
