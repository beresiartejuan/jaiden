import { beforeEach, describe, expect, it, vi } from "vitest";
import { open, save } from "@tauri-apps/plugin-dialog";
import { readSheet, writeBinary, writeSheet } from "../api";
import type { Sheet } from "../types";
import { DEFAULT_SETTINGS } from "../types";
import { serializeSheet } from "./model";
import { exportMarkdownDialog, openSheetDialog, saveSheetAsDialog, saveSheet, titleFromPath } from "./files";

vi.mock("@tauri-apps/plugin-dialog", () => ({
  open: vi.fn(),
  save: vi.fn(),
}));

vi.mock("../api", () => ({
  readSheet: vi.fn(),
  writeSheet: vi.fn(),
  writeBinary: vi.fn(),
}));

const openMock = vi.mocked(open);
const saveMock = vi.mocked(save);
const readMock = vi.mocked(readSheet);
const writeMock = vi.mocked(writeSheet);
const writeBinMock = vi.mocked(writeBinary);

function sampleSheet(): Sheet {
  return {
    format: "jaiden",
    version: 2,
    title: "Mi hoja",
    settings: { ...DEFAULT_SETTINGS },
    cells: [{ id: "c1", type: "math", source: "a = 3" }],
  };
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe("titleFromPath", () => {
  it.each([
    ["/a/b/Mi hoja.jaiden", "Mi hoja"],
    ["C:\\Users\\ana\\Mi hoja.jaiden", "Mi hoja"],
    ["relativa/nota.md", "nota"],
    ["/x/notas.final.v2.markdown", "notas.final.v2"],
    ["/x/sin-extension", "sin-extension"],
    ["/x/trailing/", "Sin título"],
    ["hoja.jaiden", "hoja"],
    ["/x/.oculto", ".oculto"],
  ])("%s -> %s", (path, expected) => {
    expect(titleFromPath(path)).toBe(expected);
  });
});

describe("openSheetDialog", () => {
  it("opens a .jaiden file and parses it", async () => {
    openMock.mockResolvedValue("/home/ana/Mi hoja.jaiden");
    readMock.mockResolvedValue(serializeSheet(sampleSheet()));

    const result = await openSheetDialog();

    expect(openMock).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Abrir hoja",
        filters: [
          { name: "Hojas Jaiden", extensions: ["jaiden"] },
          { name: "Markdown", extensions: ["md", "markdown"] },
        ],
      }),
    );
    expect(readMock).toHaveBeenCalledWith("/home/ana/Mi hoja.jaiden");
    expect(result).toMatchObject({ path: "/home/ana/Mi hoja.jaiden", kind: "jaiden" });
    expect(result?.sheet.title).toBe("Mi hoja");
    expect(result?.sheet.cells).toMatchObject([{ type: "math", source: "a = 3" }]);
  });

  it("opens a .md file and imports it with the file name as title", async () => {
    openMock.mockResolvedValue("/home/ana/apuntes.md");
    readMock.mockResolvedValue("# Otro título\n\n```nerdamer\nx^2\n```\n");

    const result = await openSheetDialog();

    expect(result).not.toBeNull();
    expect(result?.kind).toBe("markdown");
    expect(result?.path).toBe("/home/ana/apuntes.md");
    expect(result?.sheet.title).toBe("apuntes");
    expect(result?.sheet.cells.map((c) => [c.type, c.source])).toEqual([
      ["markdown", "# Otro título"],
      ["math", "x^2"],
    ]);
  });

  it("returns null when the dialog is cancelled", async () => {
    openMock.mockResolvedValue(null);

    await expect(openSheetDialog()).resolves.toBeNull();
    expect(readMock).not.toHaveBeenCalled();
  });

  it("propagates parse errors for invalid files", async () => {
    openMock.mockResolvedValue("/x/roto.jaiden");
    readMock.mockResolvedValue("{");

    await expect(openSheetDialog()).rejects.toThrow("El archivo no es un JSON válido.");
  });
});

describe("saveSheet", () => {
  it("writes the serialized sheet", async () => {
    writeMock.mockResolvedValue(undefined);

    await saveSheet(sampleSheet(), "/x/Mi hoja.jaiden");

    expect(writeMock).toHaveBeenCalledWith("/x/Mi hoja.jaiden", serializeSheet(sampleSheet()), false);
  });

  it("sends pretty JSON uncompressed by default and compact JSON when compressing", async () => {
    writeMock.mockResolvedValue(undefined);
    await saveSheet(sampleSheet(), "/x/a.jaiden", true);
    expect(writeMock).toHaveBeenLastCalledWith("/x/a.jaiden", JSON.stringify(JSON.parse(serializeSheet(sampleSheet()))), true);
    await saveSheet(sampleSheet(), "/x/a.jaiden", false);
    expect(writeMock.mock.calls.at(-1)?.[1]).toContain("\n  ");
  });

  it("refuses to overwrite a Markdown file with JSON", async () => {
    await expect(saveSheet(sampleSheet(), "/x/apuntes.md")).rejects.toThrow();
    expect(writeMock).not.toHaveBeenCalled();
  });
});

describe("saveSheetAsDialog", () => {
  it("appends the .jaiden extension when missing and saves", async () => {
    saveMock.mockResolvedValue("/home/ana/nueva");
    writeMock.mockResolvedValue(undefined);

    const path = await saveSheetAsDialog(sampleSheet(), "Mi hoja");

    expect(saveMock).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Guardar hoja como",
        defaultPath: "Mi hoja.jaiden",
        filters: [{ name: "Hojas Jaiden", extensions: ["jaiden"] }],
      }),
    );
    expect(path).toBe("/home/ana/nueva.jaiden");
    expect(writeMock).toHaveBeenCalledWith("/home/ana/nueva.jaiden", serializeSheet(sampleSheet()), false);
  });

  it("sends compact JSON with compress=true when compressing", async () => {
    saveMock.mockResolvedValue("/home/ana/c.jaiden");
    writeMock.mockResolvedValue(undefined);
    await saveSheetAsDialog(sampleSheet(), "x", true);
    const compact = serializeSheet(sampleSheet(), true);
    expect(compact).not.toContain("\n");
    expect(writeMock).toHaveBeenCalledWith("/home/ana/c.jaiden", compact, true);
  });

  it("keeps an existing .jaiden extension", async () => {
    saveMock.mockResolvedValue("/home/ana/Otra.JAIDEN");
    writeMock.mockResolvedValue(undefined);

    await expect(saveSheetAsDialog(sampleSheet())).resolves.toBe("/home/ana/Otra.JAIDEN");
    expect(saveMock).toHaveBeenCalledWith(expect.objectContaining({ defaultPath: "Mi hoja.jaiden" }));
  });

  it("returns null without writing when cancelled", async () => {
    saveMock.mockResolvedValue(null);

    await expect(saveSheetAsDialog(sampleSheet())).resolves.toBeNull();
    expect(writeMock).not.toHaveBeenCalled();
  });
});

describe("exportMarkdownDialog", () => {
  it("asks for a Markdown path, writes the export and returns the path", async () => {
    saveMock.mockResolvedValue("/home/ana/salida");
    writeMock.mockResolvedValue(undefined);
    const outputs = {
      c1: { items: [{ kind: "assign" as const, line: 1, latex: "a = 3" }], durationMs: 1 },
    };

    const path = await exportMarkdownDialog(sampleSheet(), outputs);

    expect(saveMock).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Exportar a Markdown",
        defaultPath: "Mi hoja.md",
        filters: [{ name: "Markdown", extensions: ["md", "markdown"] }],
      }),
    );
    expect(path).toBe("/home/ana/salida.md");
    const [writtenPath, contents] = writeMock.mock.calls[0];
    expect(writtenPath).toBe("/home/ana/salida.md");
    expect(contents).toContain("```nerdamer\na = 3\n```");
    expect(contents).toContain("$$ a = 3 $$");
  });

  it("writes each plot as PNG into <basename>_archivos and references it", async () => {
    saveMock.mockResolvedValue("/home/ana/salida.md");
    writeMock.mockResolvedValue(undefined);
    writeBinMock.mockResolvedValue(undefined);
    const plot = {
      kind: "plot" as const, line: 1, variable: "x", xMin: 0, xMax: 1, vars: {},
      series: [{ label: "f(x)", latex: "f", expr: "x", xs: [], ys: [] }],
    };
    const outputs = { c1: { items: [plot, plot], durationMs: 1 } };
    const png = vi.fn(async () => new Uint8Array([1, 2]));

    await exportMarkdownDialog(sampleSheet(), outputs, { plotPng: png });

    expect(png).toHaveBeenCalledWith("c1", 0);
    expect(png).toHaveBeenCalledWith("c1", 1);
    expect(writeBinMock.mock.calls.map((c) => c[0])).toEqual([
      "/home/ana/salida_archivos/grafico-1.png",
      "/home/ana/salida_archivos/grafico-2.png",
    ]);
    const contents = writeMock.mock.calls[0][1];
    expect(contents).toContain("![Gráfico de f(x)](salida_archivos/grafico-1.png)");
    expect(contents).toContain("![Gráfico de f(x)](salida_archivos/grafico-2.png)");
  });

  it("keeps an existing .md extension", async () => {
    saveMock.mockResolvedValue("/home/ana/salida.markdown");
    writeMock.mockResolvedValue(undefined);

    await expect(exportMarkdownDialog(sampleSheet())).resolves.toBe("/home/ana/salida.markdown");
    expect(writeMock.mock.calls[0][0]).toBe("/home/ana/salida.markdown");
  });

  it("returns null without writing when cancelled", async () => {
    saveMock.mockResolvedValue(null);

    await expect(exportMarkdownDialog(sampleSheet())).resolves.toBeNull();
    expect(writeMock).not.toHaveBeenCalled();
  });
});
