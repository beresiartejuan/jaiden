// Conformance tests for the .jaiden file format v2 (docs/FORMAT.md).
import { readFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../types";
import { newCell, parseSheet, serializeSheet } from "./model";
import { exportMarkdown } from "./markdown";
import { specToJson } from "./plotSpec";
import { welcomeSheet } from "./welcome";

const GENERATOR = "Jaiden 0.3.0"; // the one written in the fixtures
/** The sheet as format v1 wrote it: full settings, an id per cell, no meta (compact, as gzipped). */
function v1Json(sheet: ReturnType<typeof welcomeSheet>): string {
  const cells = sheet.cells.map((c) => ({ id: c.id, type: c.type, source: c.source, ...(c.plot ? { plot: specToJson(c.plot) } : {}) }));
  return JSON.stringify({ format: "jaiden", version: 1, title: sheet.title, settings: sheet.settings, cells });
}

function fixture(name: string): { text: string; gzip: boolean } {
  const bytes = readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url));
  const gzip = bytes[0] === 0x1f && bytes[1] === 0x8b;
  return { text: new TextDecoder().decode(gzip ? gunzipSync(bytes) : bytes), gzip };
}

const plain = (name: string) => fixture(name).text;
const types = (text: string) => parseSheet(text).cells.map((c) => [c.type, c.source]);

describe("fixtures", () => {
  it("detects the container of each fixture", () => {
    expect(fixture("v1-plain.jaiden").gzip).toBe(false);
    expect(fixture("v1-gzip.jaiden").gzip).toBe(true);
    expect(fixture("v2-plain.jaiden").gzip).toBe(false);
    expect(fixture("v2-gzip.jaiden").gzip).toBe(true);
  });

  it("parses every fixture to the same sheet", () => {
    const expected = [
      ["markdown", "# Título\nTexto con $x^2$ y ñandú"],
      ["math", "f(x) = x^2\ndiff(f(x), x)"],
      ["math", "2 + 3"],
    ];
    for (const name of ["v1-plain", "v1-gzip", "v2-plain", "v2-gzip"]) {
      const sheet = parseSheet(plain(`${name}.jaiden`));
      expect(sheet.version, name).toBe(2);
      expect(sheet.title, name).toBe("Ejemplo");
      expect(sheet.settings, name).toEqual({ ...DEFAULT_SETTINGS, precision: 6, autoRun: true });
      expect(types(plain(`${name}.jaiden`)), name).toEqual(expected);
    }
  });

  it("keeps v1 ids and assigns fresh ones to v2 cells", () => {
    expect(parseSheet(plain("v1-plain.jaiden")).cells[0].id).toBe("a1b2c3d0");
    const ids = parseSheet(plain("v2-plain.jaiden")).cells.map((c) => c.id);
    expect(new Set(ids).size).toBe(3);
  });
});

describe("canonical serialization", () => {
  it("is byte-identical for v2 plain files", () => {
    const text = plain("v2-plain.jaiden");
    expect(serializeSheet(parseSheet(text), false, GENERATOR)).toBe(text);
  });

  it("is byte-identical for v2 compressed files (compact JSON; gzip happens in Rust)", () => {
    const text = plain("v2-gzip.jaiden");
    expect(serializeSheet(parseSheet(text), true, GENERATOR)).toBe(text);
  });

  it("gives the same JSON for the same sheet every time", () => {
    const sheet = parseSheet(plain("v2-plain.jaiden"));
    expect(serializeSheet(sheet)).toBe(serializeSheet(parseSheet(serializeSheet(sheet))));
  });

  it("upgrades v1 to v2 on save: no ids, only non-default settings, meta.generator", () => {
    const out = JSON.parse(serializeSheet(parseSheet(plain("v1-plain.jaiden")), false, GENERATOR));
    expect(Object.keys(out)).toEqual(["format", "version", "title", "settings", "meta", "cells"]);
    expect(out.version).toBe(2);
    expect(out.settings).toEqual({ precision: 6, autoRun: true });
    expect(out.meta).toEqual({ generator: GENERATOR });
    for (const c of out.cells) expect(Object.keys(c)).toEqual(["type", "source"]);
  });

  it("writes plain mode with 2-space indent, LF, trailing newline and lines arrays", () => {
    const text = plain("v2-plain.jaiden");
    expect(text.endsWith("}\n")).toBe(true);
    expect(text).not.toContain("\r");
    expect(text).toContain('"source": [\n        "f(x) = x^2",');
    expect(text).toContain('"source": "2 + 3"');
  });

  it("writes compact mode with single-string sources and no trailing newline", () => {
    const text = serializeSheet(parseSheet(plain("v2-plain.jaiden")), true);
    expect(text).not.toContain("\n    ");
    expect(text.endsWith("}")).toBe(true);
    expect(JSON.parse(text).cells[1].source).toBe("f(x) = x^2\ndiff(f(x), x)");
  });

  it("never writes results, timestamps or cell ids", () => {
    const text = serializeSheet(parseSheet(plain("v1-plain.jaiden")));
    expect(text).not.toMatch(/"id"|output|result|time|date/i);
  });
});

describe("settings", () => {
  it("omits the settings object when everything is default", () => {
    const sheet = parseSheet(JSON.stringify({ format: "jaiden", version: 2, cells: [] }));
    expect(JSON.parse(serializeSheet(sheet))).not.toHaveProperty("settings");
  });

  it("writes only keys that differ, in canonical order, including protectedNames", () => {
    const sheet = parseSheet(JSON.stringify({ format: "jaiden", version: 2, cells: [] }));
    Object.assign(sheet.settings, { theme: "light", precision: 3, protectedNames: ["k"] });
    expect(JSON.parse(serializeSheet(sheet)).settings).toEqual({ precision: 3, protectedNames: ["k"], theme: "light" });
    expect(Object.keys(JSON.parse(serializeSheet(sheet)).settings)).toEqual(["precision", "protectedNames", "theme"]);
  });

  it("fills missing keys with defaults and invalid values with defaults", () => {
    const sheet = parseSheet(
      JSON.stringify({ format: "jaiden", version: 2, settings: { precision: "x", autoRun: true }, cells: [] }),
    );
    expect(sheet.settings).toEqual({ ...DEFAULT_SETTINGS, autoRun: true });
  });
});

describe("sources", () => {
  const mk = (source: unknown) =>
    parseSheet(JSON.stringify({ format: "jaiden", version: 2, cells: [{ type: "math", source }] })).cells[0].source;

  it("accepts a string or an array of lines", () => {
    expect(mk("a\nb")).toBe("a\nb");
    expect(mk(["a", "b"])).toBe("a\nb");
    expect(mk([])).toBe("");
    expect(mk(["a", ""])).toBe("a\n");
  });

  it("rejects arrays with non-strings", () => {
    expect(() => mk(["a", 1])).toThrow("La celda 1 no es válida.");
  });

  it("round-trips trailing and empty lines", () => {
    const sheet = parseSheet(JSON.stringify({ format: "jaiden", version: 2, cells: [{ type: "math", source: "a\n\nb\n" }] }));
    expect(parseSheet(serializeSheet(sheet)).cells[0].source).toBe("a\n\nb\n");
  });
});

describe("container details", () => {
  it("ignores a UTF-8 BOM", () => {
    expect(parseSheet("﻿" + plain("v2-plain.jaiden")).title).toBe("Ejemplo");
  });

  it("rejects versions newer than 2 and malformed versions", () => {
    const mk = (version: unknown) => JSON.stringify({ format: "jaiden", version, cells: [] });
    expect(() => parseSheet(mk(3))).toThrow("Esta hoja fue creada con una versión más nueva de Jaiden");
    expect(() => parseSheet(mk(99))).toThrow("Esta hoja fue creada con una versión más nueva de Jaiden");
    expect(() => parseSheet(mk(2.5))).toThrow("Versión de hoja no soportada");
    expect(() => parseSheet(mk("2"))).toThrow("Versión de hoja no soportada");
    expect(() => parseSheet(mk(null))).toThrow("Versión de hoja no soportada");
  });

  it("creates one empty math cell for an empty list", () => {
    const sheet = parseSheet(JSON.stringify({ format: "jaiden", version: 2, cells: [] }));
    expect(sheet.cells).toMatchObject([{ type: "math", source: "" }]);
  });
});

describe("forward compatibility", () => {
  const text = plain("v2-unknown-fields.jaiden");

  it("reads unknown cell types and keys", () => {
    const sheet = parseSheet(text);
    expect(sheet.cells.map((c) => c.type)).toEqual(["math", "plot3d", "markdown"]);
    expect(sheet.cells[1].source).toBe("surface(x*y)\nen [-1, 1]");
    expect(sheet.cells[1].extra).toEqual({ options: { grid: 8 } });
    expect(sheet.cells[2].extra).toEqual({ tags: ["intro"] });
    expect(sheet.extra).toEqual({ "x-futuro": { a: [1, 2, 3] } });
    expect(sheet.attachments).toHaveProperty("punto.png");
    expect(sheet.meta).toEqual({ generator: GENERATOR, author: "Ana" });
  });

  it("preserves everything byte-for-byte on round trip", () => {
    expect(serializeSheet(parseSheet(text), false, GENERATOR)).toBe(text);
  });

  it("rewrites meta.generator but keeps other meta keys", () => {
    const out = JSON.parse(serializeSheet(parseSheet(text), false, "Jaiden 9.9.9"));
    expect(out.meta).toEqual({ generator: "Jaiden 9.9.9", author: "Ana" });
  });

  it("ignores __proto__ keys", () => {
    const sheet = parseSheet(
      '{"format":"jaiden","version":2,"__proto__":{"x":1},"cells":[{"type":"math","source":"1","id":"z","__proto__":{"y":1}}]}',
    );
    expect(sheet.extra).toBeUndefined();
    expect(sheet.cells[0].extra).toBeUndefined();
  });

  it("exports unknown cells to Markdown as a comment plus a fenced block", () => {
    const md = exportMarkdown(parseSheet(text));
    expect(md).toContain("<!-- jaiden:cell type=plot3d -->\n```\nsurface(x*y)\nen [-1, 1]\n```");
  });
});

describe("size regression", () => {
  it("welcome sheet in v2 compressed is smaller than in v1", () => {
    const sheet = welcomeSheet();
    const size = gzipSync(serializeSheet(sheet, true), { level: 9 }).length;
    expect(size).toBeLessThan(gzipSync(v1Json(sheet), { level: 9 }).length);
  });

  it("random ids are what made files incompressible: v2 beats an id-carrying copy", () => {
    const sheet = welcomeSheet();
    sheet.cells.push(...Array.from({ length: 50 }, (_, i) => newCell("math", `x${i} = ${i}`)));
    const withIds = JSON.stringify({ ...JSON.parse(serializeSheet(sheet, true)), cells: sheet.cells });
    expect(gzipSync(serializeSheet(sheet, true), { level: 9 }).length).toBeLessThan(
      gzipSync(withIds, { level: 9 }).length,
    );
  });
});

describe("isolated cells", () => {
  const sheet = (isolated?: boolean) => {
    const s = parseSheet(JSON.stringify({ format: "jaiden", version: 2, title: "t", cells: [{ type: "math", source: "a = 1", ...(isolated === undefined ? {} : { isolated }) }] }));
    return s;
  };

  it("writes isolated right after source, only when true", () => {
    const json = serializeSheet(sheet(true), false, "G");
    expect(json).toContain('"source": "a = 1",\n      "isolated": true');
    expect(serializeSheet(sheet(false), false, "G")).not.toContain("isolated");
    expect(serializeSheet(sheet(), false, "G")).not.toContain("isolated");
  });

  it("round-trips", () => {
    const json = serializeSheet(sheet(true), false, "G");
    expect(parseSheet(json).cells[0].isolated).toBe(true);
    expect(serializeSheet(parseSheet(json), false, "G")).toBe(json);
    expect(parseSheet(json).cells[0].extra).toBeUndefined();
  });
});

describe("plot cells", () => {
  const text = plain("v2-plot.jaiden");

  it("reads the structured form and the command", () => {
    const sheet = parseSheet(text);
    expect(sheet.cells.map((c) => c.type)).toEqual(["math", "plot", "plot"]);
    expect(sheet.cells[1].plot).toMatchObject({ mode: "2d", x: { var: "x", min: "-2*pi", max: "2*pi" }, yRange: { min: "-5", max: "5" } });
    expect(sheet.cells[2].plot).toMatchObject({ mode: "3d", x: { var: "u" }, y: { var: "v" } });
    for (const c of sheet.cells) expect(c.extra).toBeUndefined();
  });

  it("is byte-identical on round trip (plain and compact)", () => {
    expect(serializeSheet(parseSheet(text), false, GENERATOR)).toBe(text);
    expect(serializeSheet(parseSheet(text), true, GENERATOR)).toBe(JSON.stringify(JSON.parse(text)));
  });

  it("existing files are unchanged by the plot cell support", () => {
    for (const name of ["v2-plain", "v2-unknown-fields"]) {
      const t = plain(`${name}.jaiden`);
      expect(serializeSheet(parseSheet(t), false, GENERATOR), name).toBe(t);
    }
  });
});

