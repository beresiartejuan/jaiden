import { describe, expect, it } from "vitest";
import { isWindows } from "./platform";

describe("isWindows", () => {
  it("detects WebView2 and rejects WebKitGTK / macOS", () => {
    expect(isWindows("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Edg/120")).toBe(true);
    expect(isWindows("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15 (KHTML, like Gecko)")).toBe(false);
    expect(isWindows("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15")).toBe(false);
    expect(isWindows("")).toBe(false);
  });
});
