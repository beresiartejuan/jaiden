import { describe, expect, it } from "vitest";
import { timeAgo } from "./timeAgo";

describe("timeAgo", () => {
  const now = new Date(2026, 11, 15, 12).getTime();
  const ago = (s: number) => timeAgo(now - s * 1000, now);
  const D = 86400;
  it("uses one scale from seconds to weeks", () => {
    expect(ago(5)).toBe("ahora");
    expect(ago(300)).toBe("hace 5 min");
    expect(ago(3 * 3600)).toBe("hace 3 h");
    expect(ago(D)).toBe("ayer");
    expect(ago(3 * D)).toBe("hace 3 días");
    expect(ago(10 * D)).toBe("hace 10 días");
    expect(ago(13 * D)).toBe("hace 13 días");
    expect(ago(14 * D)).toBe("hace 2 semanas");
    expect(ago(30 * D)).toBe("hace 4 semanas");
    expect(ago(56 * D)).toBe("hace 8 semanas");
  });
  it("falls back to the date after that", () => {
    expect(timeAgo(new Date(2026, 2, 12, 9).getTime(), now)).toBe("12 mar 2026");
    expect(timeAgo(new Date(2025, 0, 1).getTime(), now)).toBe("1 ene 2025");
  });
  it("treats the future as now", () => {
    expect(timeAgo(now + 10_000, now)).toBe("ahora");
  });
});
