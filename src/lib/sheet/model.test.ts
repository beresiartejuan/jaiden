import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../types";
import { cleanProtectedNames, newCell, newCellId, newSheet, parseSheet, serializeSheet } from "./model";

describe("newCellId / newCell / newSheet", () => {
  it("generates short unique ids", () => {
    const ids = new Set(Array.from({ length: 100 }, () => newCellId()));
    expect(ids.size).toBe(100);
    for (const id of ids) expect(id).toHaveLength(8);
  });

  it("creates cells with the given type and source", () => {
    expect(newCell("math")).toMatchObject({ type: "math", source: "" });
    expect(newCell("markdown", "# Hola")).toMatchObject({ type: "markdown", source: "# Hola" });
  });

  it("creates a sheet with default title, settings copy and one empty math cell", () => {
    const sheet = newSheet();
    expect(sheet.title).toBe("Sin título");
    expect(sheet.settings).toEqual(DEFAULT_SETTINGS);
    expect(sheet.settings).not.toBe(DEFAULT_SETTINGS);
    expect(sheet.cells).toHaveLength(1);
    expect(sheet.cells[0]).toMatchObject({ type: "math", source: "" });
  });

  it("applies app-level sheet defaults to new sheets", () => {
    const sheet = newSheet("X", { precision: 20, imaginaryUnit: "j", autoRun: true });
    expect(sheet.settings).toEqual({ ...DEFAULT_SETTINGS, precision: 20, imaginaryUnit: "j", autoRun: true });
  });

  it("uses the given title", () => {
    expect(newSheet("Mi hoja").title).toBe("Mi hoja");
  });
});

describe("serializeSheet / parseSheet", () => {
  it("round-trips a sheet", () => {
    const sheet = {
      format: "jaiden" as const,
      version: 2 as const,
      title: "Cálculo",
      settings: { ...DEFAULT_SETTINGS, precision: 4, theme: "light" as const },
      cells: [
        { id: "c1", type: "markdown" as const, source: "# Título\nTexto con $x^2$" },
        { id: "c2", type: "math" as const, source: "f(x) = x^2\ndiff(f(x), x)" },
      ],
    };
    const back = parseSheet(serializeSheet(sheet));
    expect(back.settings).toEqual(sheet.settings);
    expect(back.title).toBe(sheet.title);
    // v2 never writes cell ids: fresh ones are assigned on read.
    expect(back.cells.map(({ type, source }) => ({ type, source }))).toEqual(
      sheet.cells.map(({ type, source }) => ({ type, source })),
    );
  });

  it("writes pretty JSON with keys in the documented order", () => {
    const text = serializeSheet(newSheet("T"));
    expect(text).toContain('\n  "format": "jaiden"');
    expect(Object.keys(JSON.parse(text))).toEqual(["format", "version", "title", "meta", "cells"]);
  });

  it("rejects invalid JSON", () => {
    expect(() => parseSheet("{not json")).toThrow("El archivo no es un JSON válido.");
  });

  it("rejects wrong format", () => {
    expect(() => parseSheet(JSON.stringify({ format: "otro", version: 1, cells: [] }))).toThrow(
      "El archivo no es una hoja de Jaiden.",
    );
    expect(() => parseSheet("[1, 2]")).toThrow("El archivo no es una hoja de Jaiden.");
    expect(() => parseSheet("null")).toThrow("El archivo no es una hoja de Jaiden.");
  });

  it("rejects a newer version", () => {
    const text = JSON.stringify({ format: "jaiden", version: 3, title: "x", cells: [] });
    expect(() => parseSheet(text)).toThrow(
      "Esta hoja fue creada con una versión más nueva de Jaiden",
    );
  });

  it("rejects an unsupported older or malformed version", () => {
    expect(() => parseSheet(JSON.stringify({ format: "jaiden", version: 0, cells: [] }))).toThrow(
      "Versión de hoja no soportada",
    );
    expect(() => parseSheet(JSON.stringify({ format: "jaiden", cells: [] }))).toThrow(
      "Versión de hoja no soportada",
    );
  });

  it("rejects a missing cells list", () => {
    expect(() => parseSheet(JSON.stringify({ format: "jaiden", version: 1 }))).toThrow(
      "La hoja no tiene una lista de celdas válida.",
    );
  });

  it("rejects malformed cells with their position", () => {
    const badType = JSON.stringify({
      format: "jaiden",
      version: 1,
      cells: [{ id: "a", type: 5, source: "" }],
    });
    expect(() => parseSheet(badType)).toThrow("La celda 1 no es válida.");

    const badSource = JSON.stringify({
      format: "jaiden",
      version: 1,
      cells: [
        { id: "a", type: "math", source: "" },
        { id: "b", type: "math", source: 3 },
      ],
    });
    expect(() => parseSheet(badSource)).toThrow("La celda 2 no es válida.");
  });

  it("defaults the title when missing or blank", () => {
    expect(parseSheet(JSON.stringify({ format: "jaiden", version: 1, cells: [] })).title).toBe(
      "Sin título",
    );
    expect(
      parseSheet(JSON.stringify({ format: "jaiden", version: 1, title: "  ", cells: [] })).title,
    ).toBe("Sin título");
  });
});

describe("parseSheet settings merge", () => {
  it("fills missing settings with defaults and keeps valid values", () => {
    const text = JSON.stringify({
      format: "jaiden",
      version: 1,
      title: "t",
      settings: { precision: 3, theme: "light" },
      cells: [{ id: "a", type: "math", source: "" }],
    });
    const sheet = parseSheet(text);
    expect(sheet.settings).toEqual({ ...DEFAULT_SETTINGS, precision: 3, theme: "light" });
  });

  it("ignores unknown keys and values of the wrong type", () => {
    const text = JSON.stringify({
      format: "jaiden",
      version: 1,
      title: "t",
      settings: {
        showDecimal: "yes",
        precision: "10",
        plotSamples: null,
        plotXMin: 2,
        plotXMax: "big",
        autoRun: true,
        theme: "blue",
        extra: 1,
      },
      cells: [{ id: "a", type: "math", source: "" }],
    });
    const sheet = parseSheet(text);
    expect(sheet.settings).toEqual({ ...DEFAULT_SETTINGS, autoRun: true, plotXMin: 2 });
    expect(sheet.settings).not.toHaveProperty("extra");
  });

  it("keeps a valid imaginaryUnit and falls back to 'i' for an invalid one", () => {
    const mk = (u: unknown) =>
      parseSheet(
        JSON.stringify({ format: "jaiden", version: 1, settings: { imaginaryUnit: u }, cells: [] }),
      ).settings.imaginaryUnit;
    expect(mk("j")).toBe("j");
    expect(mk("")).toBe("i");
    expect(mk("1x")).toBe("i");
    expect(mk("a b")).toBe("i");
    expect(mk(5)).toBe("i");
  });

  it("falls back to defaults when settings is not an object", () => {
    const text = JSON.stringify({ format: "jaiden", version: 1, settings: [1], cells: [] });
    expect(parseSheet(text).settings).toEqual(DEFAULT_SETTINGS);
  });
});

describe("parseSheet ids", () => {
  it("regenerates missing and duplicate ids and keeps the first occurrence", () => {
    const text = JSON.stringify({
      format: "jaiden",
      version: 1,
      cells: [
        { id: "dup", type: "math", source: "a = 1" },
        { id: "dup", type: "math", source: "b = 2" },
        { type: "markdown", source: "# x" },
        { id: "", type: "math", source: "" },
        { id: 42, type: "math", source: "" },
      ],
    });
    const sheet = parseSheet(text);
    expect(sheet.cells.map((c) => c.source)).toEqual(["a = 1", "b = 2", "# x", "", ""]);
    expect(sheet.cells[0].id).toBe("dup");
    const ids = sheet.cells.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(typeof id).toBe("string");
    expect(ids[1]).not.toBe("dup");
  });

  it("does not regenerate a valid id that equals a generated one", () => {
    const text = JSON.stringify({
      format: "jaiden",
      version: 1,
      cells: [
        { id: "c1", type: "math", source: "" },
        { id: "c1", type: "math", source: "" },
        { id: "c2", type: "math", source: "" },
      ],
    });
    const sheet = parseSheet(text);
    expect(sheet.cells[0].id).toBe("c1");
    expect(sheet.cells[2].id).toBe("c2");
  });
});

describe("parseSheet zero-cells guard", () => {
  it("adds an empty math cell when the cells array is empty", () => {
    const sheet = parseSheet(JSON.stringify({ format: "jaiden", version: 1, cells: [] }));
    expect(sheet.cells).toHaveLength(1);
    expect(sheet.cells[0]).toMatchObject({ type: "math", source: "" });
    expect(typeof sheet.cells[0].id).toBe("string");
  });
});

describe("protection settings", () => {
  const sheetWith = (settings: Record<string, unknown>) =>
    parseSheet(JSON.stringify({ format: "jaiden", version: 1, settings, cells: [] })).settings;

  it("old sheets without the new fields get the defaults", () => {
    const s = sheetWith({ precision: 4 });
    expect(s.protectBuiltins).toBe(true);
    expect(s.protectShortNames).toBe(false);
    expect(s.protectedNames).toEqual([]);
  });

  it("keeps valid booleans and a valid list", () => {
    const s = sheetWith({ protectBuiltins: false, protectShortNames: true, protectedNames: ["g", "c"] });
    expect(s).toMatchObject({ protectBuiltins: false, protectShortNames: true, protectedNames: ["g", "c"] });
  });

  it("falls back to the defaults for wrongly typed booleans", () => {
    const s = sheetWith({ protectBuiltins: "no", protectShortNames: 1 });
    expect(s.protectBuiltins).toBe(true);
    expect(s.protectShortNames).toBe(false);
  });

  it("drops invalid entries, duplicates and non-strings from the list", () => {
    expect(cleanProtectedNames(["g", "1x", "", "a b", "g", 3, null, "_t", "c", "é"])).toEqual(["g", "_t", "c"]);
  });

  it("keeps at most 50 names", () => {
    const names = Array.from({ length: 60 }, (_, i) => `n${i}`);
    const out = cleanProtectedNames(names);
    expect(out).toHaveLength(50);
    expect(out[0]).toBe("n0");
    expect(out[49]).toBe("n49");
  });

  it("a non-array list gives an empty list", () => {
    expect(cleanProtectedNames("g")).toEqual([]);
    expect(cleanProtectedNames(undefined)).toEqual([]);
    expect(sheetWith({ protectedNames: { a: 1 } }).protectedNames).toEqual([]);
  });

  it("does not share the default list with parsed sheets", () => {
    const s = sheetWith({});
    s.protectedNames.push("zz");
    expect(DEFAULT_SETTINGS.protectedNames).toEqual([]);
    expect(sheetWith({}).protectedNames).toEqual([]);
  });

  it("new sheets copy the app-level protected names", () => {
    const list = ["g"];
    const sheet = newSheet("X", { ...DEFAULT_SETTINGS, protectedNames: list });
    expect(sheet.settings.protectedNames).toEqual(["g"]);
    expect(sheet.settings.protectedNames).not.toBe(list);
  });

  it("round-trips the protection settings", () => {
    const sheet = newSheet("R", { ...DEFAULT_SETTINGS, protectBuiltins: false, protectedNames: ["m", "k"] });
    expect(parseSheet(serializeSheet(sheet)).settings).toMatchObject({
      protectBuiltins: false,
      protectShortNames: false,
      protectedNames: ["m", "k"],
    });
  });
});
