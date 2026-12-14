import { describe, expect, it } from "vitest";
import { acquireLive, liveCount, releaseLive, touchLive } from "./plot3dPool";

describe("plot3dPool", () => {
  it("evicts the least recently used beyond the cap", () => {
    const evicted: string[] = [];
    for (const id of ["a", "b", "c"]) acquireLive(id, () => evicted.push(id), 3);
    touchLive("a");
    acquireLive("d", () => evicted.push("d"), 3);
    expect(evicted).toEqual(["b"]);
    expect(liveCount()).toBe(3);
    ["a", "c", "d"].forEach(releaseLive);
    expect(liveCount()).toBe(0);
  });
});
