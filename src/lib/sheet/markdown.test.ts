import { describe, expect, it } from "vitest";
import type { CellOutput, OutputItem, Sheet } from "../types";
import { DEFAULT_SETTINGS } from "../types";
import { exportMarkdown, importMarkdown } from "./markdown";

function sheetOf(cells: Sheet["cells"], title = "Hoja"): Sheet {
  return { format: "jaiden", version: 2, title, settings: { ...DEFAULT_SETTINGS }, cells };
}

function outputOf(items: OutputItem[]): CellOutput {
  return { items, durationMs: 1 };
}

const series = [
  { label: "f(x)", latex: "x^2", expr: "x^2", xs: [], ys: [] },
  { label: "sin(x)", latex: "\\sin(x)", expr: "sin(x)", xs: [], ys: [] },
];

describe("exportMarkdown", () => {
  it("starts with the jaiden header and writes markdown cells as-is", () => {
    const md = exportMarkdown(
      sheetOf([{ id: "m", type: "markdown", source: "# Título\nTexto $x$" }]),
    );
    expect(md.startsWith("<!-- jaiden v1 -->\n\n")).toBe(true);
    expect(md).toContain("# Título\nTexto $x$");
    expect(md).not.toContain("```nerdamer");
  });

  it("writes math cells as nerdamer fenced blocks", () => {
    const md = exportMarkdown(sheetOf([{ id: "a", type: "math", source: "a = 3\ndiff(a, x)" }]));
    expect(md).toContain("```nerdamer\na = 3\ndiff(a, x)\n```");
  });

  it("uses a longer fence when the source contains backticks", () => {
    const md = exportMarkdown(sheetOf([{ id: "a", type: "math", source: "```\nx\n```" }]));
    expect(md).toContain("````nerdamer\n```\nx\n```\n````");
  });

  it("renders a result with its decimal approximation", () => {
    const md = exportMarkdown(
      sheetOf([{ id: "a", type: "math", source: "sqrt(2)" }]),
      {
        a: outputOf([
          { kind: "result", line: 1, inputLatex: "\\sqrt{2}", latex: "\\sqrt{2}", text: "sqrt(2)", decimal: "1.414213562" },
        ]),
      },
    );
    expect(md).toContain("<!-- output -->");
    expect(md).toContain("$$ \\sqrt{2} = \\sqrt{2} $$");
    expect(md).toContain(" ≈ 1.414213562");
    expect(md).toContain("<!-- /output -->");
  });

  it("renders a result without decimal", () => {
    const md = exportMarkdown(sheetOf([{ id: "a", type: "math", source: "1+1" }]), {
      a: outputOf([{ kind: "result", line: 1, inputLatex: "1+1", latex: "2", text: "2" }]),
    });
    expect(md).toContain("$$ 1+1 = 2 $$");
    expect(md).not.toContain("≈");
  });

  it("renders an assignment", () => {
    const md = exportMarkdown(sheetOf([{ id: "a", type: "math", source: "a = 3" }]), {
      a: outputOf([{ kind: "assign", line: 1, latex: "a = 3" }]),
    });
    expect(md).toContain("$$ a = 3 $$");
  });

  it("renders a numeric integral", () => {
    const md = exportMarkdown(sheetOf([{ id: "a", type: "math", source: "nintegrate(x,x,0,1)" }]), {
      a: outputOf([{ kind: "numeric", line: 1, latex: "\\int_0^1 x\\,dx", value: 0.5, errorEstimate: 1e-12 }]),
    });
    expect(md).toContain("$$ \\int_0^1 x\\,dx 0.5 $$");
  });

  it("renders plot3d as text or as an image", () => {
    const sheet = sheetOf([{ id: "a", type: "math", source: "plot3d(x*y, x, y)" }]);
    const item = {
      kind: "plot3d", line: 1, xVar: "x", yVar: "y", xMin: -5, xMax: 5, yMin: -2, yMax: 2, vars: {},
      series: [{ label: "x*y", latex: "", expr: "x*y", nx: 2, ny: 2, xs: [0, 1], ys: [0, 1], zs: [0, 0, 0, 1] }],
    } as OutputItem;
    expect(exportMarkdown(sheet, { a: outputOf([item]) })).toContain("_Superficie 3D de x*y en x ∈ [-5, 5], y ∈ [-2, 2]_");
    const md = exportMarkdown(sheet, { a: outputOf([item]) }, { plotImage: () => "h_archivos/grafico-1.png" });
    expect(md).toContain("![Superficie 3D de x*y](h_archivos/grafico-1.png)");
  });

  it("renders a plot summary with its labels and range", () => {
    const md = exportMarkdown(sheetOf([{ id: "a", type: "math", source: "plot(f(x))" }]), {
      a: outputOf([
        { kind: "plot", line: 1, variable: "x", xMin: -5, xMax: 5, vars: {}, series },
      ]),
    });
    expect(md).toContain("_Gráfico de f(x), sin(x) en [-5, 5]_");
  });

  it("references plot images with relative paths when plotImage is given", () => {
    const sheet = sheetOf([{ id: "a", type: "math", source: "plot(f(x))" }]);
    const outs = {
      a: outputOf([
        { kind: "result", line: 1, inputLatex: "1", latex: "1", text: "1" },
        { kind: "plot", line: 2, variable: "x", xMin: -5, xMax: 5, vars: {}, series } as OutputItem,
      ]),
    };
    const md = exportMarkdown(sheet, outs, {
      plotImage: (id, i) => (id === "a" && i === 1 ? "mi hoja_archivos/grafico-1.png" : undefined),
    });
    expect(md).toContain("![Gráfico de f(x), sin(x)](<mi hoja_archivos/grafico-1.png>)");
    expect(md).not.toContain("_Gráfico de");
    const open = md.indexOf("<!-- output -->");
    expect(md.indexOf("![Gráfico")).toBeGreaterThan(open);
    expect(md.indexOf("![Gráfico")).toBeLessThan(md.indexOf("<!-- /output -->"));
    // import still skips the whole output block
    expect(importMarkdown(md).cells.map((c) => c.type)).toEqual(["math"]);
    const plain = exportMarkdown(sheet, outs, { plotImage: () => "a_archivos/grafico-1.png" });
    expect(plain).toContain("![Gráfico de f(x), sin(x)](a_archivos/grafico-1.png)");
  });

  it("renders a cell-level error (line 0) without a line prefix", () => {
    const md = exportMarkdown(sheetOf([{ id: "a", type: "math", source: "x" }]), {
      a: outputOf([{ kind: "error", line: 0, message: "unidad imaginaria inválida" }]),
    });
    expect(md).toContain("> ⚠️ unidad imaginaria inválida");
    expect(md).not.toContain("Línea 0");
  });

  it("renders an error with its line number", () => {
    const md = exportMarkdown(sheetOf([{ id: "a", type: "math", source: "foo(" }]), {
      a: outputOf([{ kind: "error", line: 2, message: "paréntesis sin cerrar" }]),
    });
    expect(md).toContain("> ⚠️ Línea 2: paréntesis sin cerrar");
  });

  it("does not emit an output block for cells without output", () => {
    const md = exportMarkdown(sheetOf([{ id: "a", type: "math", source: "1" }]), {
      a: outputOf([]),
    });
    expect(md).not.toContain("<!-- output -->");
  });
});

describe("importMarkdown", () => {
  it("round-trips cell types and sources", () => {
    const original = sheetOf([
      { id: "m1", type: "markdown", source: "# Intro\nTexto con $x^2$" },
      { id: "c1", type: "math", source: "f(x) = x^2\ndiff(f(x), x)" },
      { id: "m2", type: "markdown", source: "Conclusión" },
      { id: "c2", type: "math", source: "" },
      { id: "c3", type: "math", source: "a = 3" },
    ]);
    const outputs = {
      c1: outputOf([
        { kind: "assign", line: 1, latex: "f(x) = x^2" },
        { kind: "result", line: 2, inputLatex: "\\frac{d}{dx}f", latex: "2x", text: "2*x", decimal: "2" },
      ]),
      c3: outputOf([{ kind: "error", line: 1, message: "boom" }]),
    };
    const imported = importMarkdown(exportMarkdown(original, outputs), "Hoja");
    expect(imported.cells.map((c) => [c.type, c.source])).toEqual(
      original.cells.map((c) => [c.type, c.source]),
    );
    expect(imported.title).toBe("Hoja");
  });

  it("drops output blocks and the jaiden header", () => {
    const md = [
      "<!-- jaiden v1 -->",
      "",
      "```nerdamer",
      "a = 3",
      "```",
      "",
      "<!-- output -->",
      "$$ a = 3 $$",
      "",
      "> ⚠️ Línea 1: no",
      "<!-- /output -->",
      "",
      "Texto final",
    ].join("\n");
    const sheet = importMarkdown(md);
    expect(sheet.cells.map((c) => [c.type, c.source])).toEqual([
      ["math", "a = 3"],
      ["markdown", "Texto final"],
    ]);
  });

  it("accepts the math-cell info string too", () => {
    const sheet = importMarkdown("```math-cell\nx\n```");
    expect(sheet.cells).toHaveLength(1);
    expect(sheet.cells[0]).toMatchObject({ type: "math", source: "x" });
  });

  it("keeps other fenced code as markdown and ignores its contents as headings", () => {
    const md = "```python\n# comentario\nprint(1)\n```\n\n```nerdamer\nx\n```";
    const sheet = importMarkdown(md, "T");
    expect(sheet.cells.map((c) => [c.type, c.source])).toEqual([
      ["markdown", "```python\n# comentario\nprint(1)\n```"],
      ["math", "x"],
    ]);
  });

  it("uses one markdown cell per run of text between math blocks, skipping empty runs", () => {
    const md = "Uno\n\n```nerdamer\na\n```\n\n\n\n```nerdamer\nb\n```\n\nDos\n\nTres";
    const sheet = importMarkdown(md, "T");
    expect(sheet.cells.map((c) => [c.type, c.source])).toEqual([
      ["markdown", "Uno"],
      ["math", "a"],
      ["math", "b"],
      ["markdown", "Dos\n\nTres"],
    ]);
  });

  it("uses the title argument, then the first heading, then a fallback", () => {
    expect(importMarkdown("# Cabecera\ntexto", "Argumento").title).toBe("Argumento");
    expect(importMarkdown("## Sub\n# Principal\n").title).toBe("Principal");
    expect(importMarkdown("sin encabezado").title).toBe("Importado");
  });

  it("does not treat a heading inside a math block as the title", () => {
    const sheet = importMarkdown("```nerdamer\n# no\n```");
    expect(sheet.title).toBe("Importado");
  });

  it("never returns a sheet without cells", () => {
    const sheet = importMarkdown("<!-- jaiden v1 -->\n\n<!-- output -->\nx\n<!-- /output -->");
    expect(sheet.cells).toHaveLength(1);
    expect(sheet.cells[0].type).toBe("math");
  });

  it("returns a complete sheet with default settings", () => {
    const sheet = importMarkdown("hola");
    expect(sheet.format).toBe("jaiden");
    expect(sheet.version).toBe(2);
    expect(sheet.settings).toEqual(DEFAULT_SETTINGS);
  });
});

describe("isolated cells", () => {
  it("round-trip through the fence info string", () => {
    const md = exportMarkdown(sheetOf([{ id: "a", type: "math", source: "a = 3", isolated: true }, { id: "b", type: "math", source: "a" }]));
    expect(md).toContain("```nerdamer isolated\na = 3\n```");
    const back = importMarkdown(md);
    expect(back.cells.map((c) => !!c.isolated)).toEqual([true, false]);
    expect(back.cells.map((c) => c.source)).toEqual(["a = 3", "a"]);
  });
});
