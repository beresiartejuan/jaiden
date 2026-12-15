import { describe, expect, it } from "vitest";
import { cssColorToHex } from "./pdfBackground";

describe("cssColorToHex", () => {
  it("keeps and normalises hex colours", () => {
    expect(cssColorToHex("#121318")).toBe("#121318");
    expect(cssColorToHex(" #FFFFFF ")).toBe("#ffffff");
    expect(cssColorToHex("#abc")).toBe("#aabbcc");
  });

  it("converts opaque rgb() to hex", () => {
    expect(cssColorToHex("rgb(18, 19, 24)")).toBe("#121318");
    expect(cssColorToHex("rgb(18 19 24)")).toBe("#121318");
    expect(cssColorToHex("rgba(18, 19, 24, 1)")).toBe("#121318");
    expect(cssColorToHex("rgb(0 0 0 / 100%)")).toBe("#000000");
  });

  it("rejects translucent, out-of-range and unsupported values", () => {
    expect(cssColorToHex("rgba(18, 19, 24, 0.5)")).toBeNull();
    expect(cssColorToHex("rgb(300, 0, 0)")).toBeNull();
    expect(cssColorToHex("oklch(0.2 0.01 280)")).toBeNull();
    expect(cssColorToHex("#12131")).toBeNull();
    expect(cssColorToHex("")).toBeNull();
  });
});
