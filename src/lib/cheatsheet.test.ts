import { beforeEach, describe, expect, it, vi } from "vitest";

// plot / plot3d / nintegrate sample in Rust: mock the IPC like welcome.test.ts does.
vi.mock("./api", () => ({
  sampleFunction: vi.fn(async () => ({ xs: [0, 1], ys: [0, 1] })),
  sampleSurface: vi.fn(async (a: { nx: number; ny: number }) => ({
    xs: Array.from({ length: a.nx }, (_, i) => i),
    ys: Array.from({ length: a.ny }, (_, i) => i),
    zs: new Array(a.nx * a.ny).fill(0),
  })),
  integrateNumeric: vi.fn(async () => ({ value: 1.77245385, errorEstimate: 1e-9 })),
}));

import { createLocalEngine as createEngine } from "./engine/local";
import { CHEATSHEET, filterCheatsheet } from "./cheatsheet";
import { DEFAULT_SETTINGS } from "./types";

const engine = createEngine();

beforeEach(() => engine.reset());

const examples = CHEATSHEET.flatMap((s) => s.rows.map((r) => ({ section: s.title, fn: r.fn, example: r.example })));

describe("chuleta de funciones", () => {
  it.each(examples)("$section / $fn: `$example` se ejecuta sin errores", async ({ example }) => {
    // Each example runs on a clean engine: none may depend on an earlier cell.
    engine.reset();
    const out = await engine.runCell(example, { ...DEFAULT_SETTINGS });
    expect(out.items.length, example).toBeGreaterThan(0);
    for (const item of out.items) {
      expect(item.kind, `${example} -> ${JSON.stringify(item)}`).not.toBe("error");
    }
  });

  it("filtra sin distinguir mayúsculas ni tildes", () => {
    const rows = filterCheatsheet("ÍNTEGRAL").flatMap((s) => s.rows.map((r) => r.fn));
    expect(rows).toContain("integrate");
    expect(rows).toContain("defint");
    expect(filterCheatsheet("   ")).toEqual(CHEATSHEET);
    expect(filterCheatsheet("zzz-no-existe")).toEqual([]);
  });
});
