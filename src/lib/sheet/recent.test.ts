import { describe, expect, it } from "vitest";
import { fileName, shortDir, timeAgo } from "./recent";

describe("fileName", () => {
  it("handles both separators", () => {
    expect(fileName("/home/ana/hoja.jaiden")).toBe("hoja.jaiden");
    expect(fileName("C:\\Users\\Ana\\hoja.jaiden")).toBe("hoja.jaiden");
    expect(fileName("hoja.jaiden")).toBe("hoja.jaiden");
  });
});

describe("shortDir", () => {
  it("keeps short folders as they are", () => {
    expect(shortDir("/home/ana/hoja.jaiden")).toBe("/home/ana");
    expect(shortDir("/hoja.jaiden")).toBe("/");
  });
  it("elides the middle of long folders, keeping the tail", () => {
    const p = "/home/ana/documentos/universidad/segundo-año/algebra-lineal/hoja.jaiden";
    const s = shortDir(p, 36);
    expect(s.startsWith("/home/")).toBe(true);
    expect(s).toContain("…");
    expect(s.endsWith("algebra-lineal")).toBe(true);
    expect(s.length).toBeLessThan(p.length);
  });
  it("works with Windows paths", () => {
    const s = shortDir("C:\\Users\\Ana\\Documentos\\Universidad\\Segundo\\Algebra\\hoja.jaiden", 30);
    expect(s.startsWith("C:\\")).toBe(true);
    expect(s).toContain("…");
    expect(s.endsWith("Algebra")).toBe(true);
  });
});

describe("timeAgo", () => {
  const now = 1_000_000;
  it("uses natural Spanish units", () => {
    expect(timeAgo(now - 10, now)).toBe("hace un momento");
    expect(timeAgo(now - 5 * 60, now)).toBe("hace 5 min");
    expect(timeAgo(now - 3 * 3600, now)).toBe("hace 3 h");
    expect(timeAgo(now - 86400, now)).toBe("hace 1 día");
    expect(timeAgo(now - 3 * 86400, now)).toBe("hace 3 días");
    expect(timeAgo(now + 100, now)).toBe("hace un momento");
  });
});
