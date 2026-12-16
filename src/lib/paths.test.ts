import { describe, expect, it } from "vitest";
import { baseName, displayDir, fileName, sanitizeFileName, titleFromPath } from "./paths";

describe("fileName / baseName / titleFromPath", () => {
  it("agree on normal paths", () => {
    expect(fileName("/home/ana/hoja.jaiden")).toBe("hoja.jaiden");
    expect(fileName("C:\\Users\\Ana\\hoja.jaiden")).toBe("hoja.jaiden");
    expect(fileName("hoja.jaiden")).toBe("hoja.jaiden");
    expect(baseName("/a/b/hoja.jaiden")).toBe("hoja");
    expect(baseName("C:\\x\\notas.v2.md")).toBe("notas.v2");
    expect(baseName("/a/.oculto")).toBe(".oculto");
  });
  it.each([
    ["/a/b/Mi hoja.jaiden", "Mi hoja"],
    ["C:\\Users\\ana\\Mi hoja.jaiden", "Mi hoja"],
    ["relativa/nota.md", "nota"],
    ["/x/notas.final.v2.markdown", "notas.final.v2"],
    ["/x/sin-extension", "sin-extension"],
    ["hoja.jaiden", "hoja"],
    ["/x/.oculto", ".oculto"],
    ["/", "Sin título"],
    ["", "Sin título"],
  ])("titleFromPath %s -> %s", (path, expected) => {
    expect(titleFromPath(path)).toBe(expected);
  });
  it("ignore trailing and repeated separators and empty names", () => {
    expect(fileName("/x/trailing/")).toBe("trailing");
    expect(fileName("C:\\x\\y\\")).toBe("y");
    expect(fileName("/a//b.jaiden")).toBe("b.jaiden");
    expect(fileName("/")).toBe("");
    expect(fileName("")).toBe("");
    expect(baseName("/x/dir.v1/")).toBe("dir");
    expect(titleFromPath("/x/trailing/")).toBe("trailing");
  });
});

describe("displayDir", () => {
  it("keeps short folders and shows the root", () => {
    expect(displayDir("/home/ana/hoja.jaiden")).toBe("/home/ana");
    expect(displayDir("/hoja.jaiden")).toBe("/");
    expect(displayDir("/tmp/x.jaiden", null)).toBe("/tmp");
  });
  it("shows ~ for the home folder, only at a segment boundary", () => {
    expect(displayDir("/home/ana/docs/hoja.jaiden", "/home/ana")).toBe("~/docs");
    expect(displayDir("/home/ana/hoja.jaiden", "/home/ana/")).toBe("~");
    expect(displayDir("/home/anabel/x.jaiden", "/home/ana")).toBe("/home/anabel");
    expect(displayDir("C:\\Users\\Ana\\Docs\\x.jaiden", "C:\\Users\\Ana")).toBe("~\\Docs");
  });
  it("elides the middle of long folders, keeping root and tail", () => {
    const p = "/home/ana/documentos/universidad/segundo-año/algebra-lineal/hoja.jaiden";
    const s = displayDir(p, null, 36);
    expect(s.startsWith("/home/…/")).toBe(true);
    expect(s.endsWith("algebra-lineal")).toBe(true);
    expect(s.length).toBeLessThan(p.length);
    const w = displayDir("C:\\Users\\Ana\\Documentos\\Universidad\\Segundo\\Algebra\\hoja.jaiden", null, 30);
    expect(w.startsWith("C:\\…\\")).toBe(true);
    expect(w.endsWith("Algebra")).toBe(true);
    const h = displayDir("/mnt/datos/universidad/segundo/algebra-lineal/practicas/hoja.jaiden", "/home/ana", 30);
    expect(h).toContain("…");
    expect(h.endsWith("practicas")).toBe(true);
  });
  it("handles mixed separators the same as slashes", () => {
    expect(displayDir("C:\\Users/Ana\\x.jaiden")).toBe("C:/Users/Ana");
    expect(displayDir("/home/ana\\docs/x.jaiden", "/home/ana")).toBe("~/docs");
  });
});

describe("Windows paths", () => {
  it("handle drives, UNC shares and mixed separators", () => {
    expect(fileName("C:\\Users\\Ana\\Docs\\hoja.jaiden")).toBe("hoja.jaiden");
    expect(fileName("C:/Users\\Ana/hoja.jaiden")).toBe("hoja.jaiden");
    expect(fileName("\\\\servidor\\carpeta\\hoja.jaiden")).toBe("hoja.jaiden");
    expect(titleFromPath("\\\\servidor\\carpeta\\Mi hoja.jaiden")).toBe("Mi hoja");
    expect(titleFromPath("C:\\")).toBe("C:");
    expect(baseName("D:\\datos\\notas.v2.md")).toBe("notas.v2");
  });
  it("displayDir keeps the drive root and UNC share", () => {
    expect(displayDir("C:\\hoja.jaiden")).toBe("C:\\");
    expect(displayDir("C:\\Users\\Ana\\hoja.jaiden")).toBe("C:\\Users\\Ana");
    expect(displayDir("\\\\servidor\\carpeta\\hoja.jaiden")).toBe("\\\\servidor\\carpeta");
    expect(displayDir("\\\\servidor\\carpeta\\a\\hoja.jaiden")).toBe("\\\\servidor\\carpeta\\a");
  });
  it("displayDir shows ~ for home ignoring case, only at a segment boundary", () => {
    expect(displayDir("C:\\users\\ana\\Docs\\x.jaiden", "C:\\Users\\Ana")).toBe("~\\Docs");
    expect(displayDir("C:\\Users\\Ana\\x.jaiden", "C:\\Users\\Ana\\")).toBe("~");
    expect(displayDir("C:\\Users\\Anabel\\x.jaiden", "C:\\Users\\Ana")).toBe("C:\\Users\\Anabel");
    expect(displayDir("C:/Users/Ana/Docs/x.jaiden", "C:\\Users\\Ana")).toBe("~/Docs");
  });
  it("displayDir elides long UNC folders keeping the share", () => {
    const s = displayDir("\\\\srv\\datos\\universidad\\segundo\\algebra-lineal\\practicas\\hoja.jaiden", null, 34);
    expect(s.startsWith("\\\\srv\\datos\\…\\")).toBe(true);
    expect(s.endsWith("practicas")).toBe(true);
  });
});

describe("sanitizeFileName", () => {
  it("replaces characters invalid on Windows", () => {
    expect(sanitizeFileName('a/b\\c:d*e?f"g<h>i|j')).toBe("a_b_c_d_e_f_g_h_i_j");
  });
  it("drops trailing dots and spaces, avoids device names, falls back to the default", () => {
    expect(sanitizeFileName("Hoja. . ")).toBe("Hoja");
    expect(sanitizeFileName("CON")).toBe("CON_");
    expect(sanitizeFileName("nul.txt")).toBe("nul_.txt");
    expect(sanitizeFileName("Consola")).toBe("Consola");
    expect(sanitizeFileName("  ")).toBe("Sin título");
  });
});
