import { beforeEach, describe, expect, it, vi } from "vitest";

// plot / plot3d / nintegrate sample in Rust: mock the IPC like engine.test.ts does.
vi.mock("../api", () => ({
  sampleFunction: vi.fn(async () => ({ xs: [0, 1], ys: [0, 1] })),
  sampleSurface: vi.fn(async (a: { nx: number; ny: number }) => ({
    xs: Array.from({ length: a.nx }, (_, i) => i),
    ys: Array.from({ length: a.ny }, (_, i) => i),
    zs: new Array(a.nx * a.ny).fill(0),
  })),
  integrateNumeric: vi.fn(async () => ({ value: 1.77245385, errorEstimate: 1e-9 })),
}));

import { createLocalEngine as createEngine } from "../engine/local";
import { DEFAULT_SETTINGS } from "../types";
import { parseSheet, serializeSheet } from "./model";
import { parsePlotCommand, runParams } from "./plotSpec";
import { TUTORIAL_URL, WELCOME_SOURCES, welcomeSheet } from "./welcome";

const engine = createEngine();

beforeEach(() => engine.reset());

describe("welcome sheet", () => {
  it("is a valid sheet that survives a save/load roundtrip", () => {
    const s = welcomeSheet();
    expect(s.cells.length).toBeGreaterThan(8);
    expect(new Set(s.cells.map((c) => c.id)).size).toBe(s.cells.length);
    expect(parseSheet(serializeSheet(s)).cells.map((c) => c.source)).toEqual(s.cells.map((c) => c.source));
  });

  it("every math and plot cell runs without errors, in order", async () => {
    const kinds: string[] = [];
    for (const [type, source] of WELCOME_SOURCES) {
      if (type === "markdown") continue;
      // A plot cell runs with its constants bound (k = 1, its default).
      const opts = type === "plot" ? { params: runParams(parsePlotCommand(source)!) } : undefined;
      const out = await engine.runCell(source, { ...DEFAULT_SETTINGS }, opts);
      expect(out.items.length, source).toBeGreaterThan(0);
      for (const item of out.items) {
        expect(item.kind, `${source} -> ${JSON.stringify(item)}`).not.toBe("error");
        kinds.push(item.kind);
      }
    }
    // The tutorial shows every kind of output.
    for (const k of ["assign", "result", "plot", "plot3d", "numeric"]) expect(kinds).toContain(k);
  });

  it("covers the promised topics", () => {
    const all = WELCOME_SOURCES.map(([, s]) => s).join("\n");
    for (const needle of [
      "Shift+Enter",
      "diff(",
      "integrate(",
      "solve(",
      "plot(",
      "plot3d(sin(sqrt(x^2+y^2)), x, -6, 6, y, -6, 6)",
      "nintegrate(",
      "+ Gráfico",
      "Ctrl+Shift+A",
      TUTORIAL_URL,
    ]) {
      expect(all, needle).toContain(needle);
    }
    expect(TUTORIAL_URL).toBe("https://beresiartejuan.github.io/jaiden/guia/sintaxis#que-es-nerdamer");
  });

  it("has a plot cell built from its command", () => {
    const plots = welcomeSheet().cells.filter((c) => c.type === "plot");
    expect(plots).toHaveLength(1);
    expect(plots[0].plot!.functions.map((f) => f.expr)).toEqual(["f(x)", "k*sin(x)"]);
    expect(plots[0].source).toBe("plot(f(x), k*sin(x), x, -2, 2)");
  });

  it("applies the app's sheet defaults", () => {
    expect(welcomeSheet({ precision: 20 }).settings.precision).toBe(20);
  });
});
