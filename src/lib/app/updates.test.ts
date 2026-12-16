import { describe, expect, it } from "vitest";
import {
  AUTO_CHECK_INTERVAL_MS,
  channelActions,
  channelDescription,
  updateTexts,
  compareVersions,
  issueInstallOption,
  issueUrl,
  progressText,
  shouldAutoCheck,
} from "./updates";

describe("shouldAutoCheck", () => {
  const now = 1_800_000_000_000;
  const base = { enabled: true, disabled: false, last: null as number | null, now };

  it("checks the first time and then once every 24 h", () => {
    expect(shouldAutoCheck(base)).toBe(true);
    expect(shouldAutoCheck({ ...base, last: now - 1000 })).toBe(false);
    expect(shouldAutoCheck({ ...base, last: now - AUTO_CHECK_INTERVAL_MS + 1 })).toBe(false);
    expect(shouldAutoCheck({ ...base, last: now - AUTO_CHECK_INTERVAL_MS })).toBe(true);
    expect(shouldAutoCheck({ ...base, last: now - 3 * AUTO_CHECK_INTERVAL_MS })).toBe(true);
  });

  it("respects the setting and JAIDEN_DISABLE_UPDATES", () => {
    expect(shouldAutoCheck({ ...base, enabled: false })).toBe(false);
    expect(shouldAutoCheck({ ...base, disabled: true })).toBe(false);
  });

  it("a timestamp in the future (clock changed) does not block checks", () => {
    expect(shouldAutoCheck({ ...base, last: now + 5 * AUTO_CHECK_INTERVAL_MS })).toBe(true);
  });
});

describe("compareVersions", () => {
  it("orders by semver", () => {
    expect(compareVersions("0.9.0", "0.8.2")).toBeGreaterThan(0);
    expect(compareVersions("0.8.10", "0.8.9")).toBeGreaterThan(0);
    expect(compareVersions("1.0.0", "0.99.99")).toBeGreaterThan(0);
    expect(compareVersions("0.9.0", "0.9.0")).toBe(0);
    expect(compareVersions("v0.9.0", "0.9.0")).toBe(0);
    expect(compareVersions("0.8.2", "0.9.0")).toBeLessThan(0);
  });

  it("pre-releases go before their release", () => {
    expect(compareVersions("0.9.0-beta.1", "0.9.0")).toBeLessThan(0);
    expect(compareVersions("0.9.0", "0.9.0-rc.1")).toBeGreaterThan(0);
    expect(compareVersions("0.9.0-beta.2", "0.9.0-beta.10")).toBeLessThan(0);
    expect(compareVersions("0.9.0-alpha", "0.9.0-beta")).toBeLessThan(0);
    expect(compareVersions("0.9.0-beta", "0.9.0-beta.1")).toBeLessThan(0);
    expect(compareVersions("0.9.0-1", "0.9.0-alpha")).toBeLessThan(0);
  });

  it("garbage compares as equal (never offers a bogus update)", () => {
    expect(compareVersions("latest", "0.9.0")).toBe(0);
  });
});

describe("channel → actions", () => {
  it("only the updater channel installs", () => {
    expect(channelActions("updater")).toEqual(["install", "notes"]);
    expect(channelActions("apt")).toEqual(["copyCommand", "notes"]);
    expect(channelActions("manual")).toEqual(["notes", "download"]);
    expect(channelActions("apt")).not.toContain("install");
    expect(channelActions("manual")).not.toContain("install");
  });

  it("describes the install in plain words", () => {
    expect(channelDescription({ channel: "updater", bundle: "appimage" })).toMatch(/^AppImage\. .*propia aplicación/);
    expect(channelDescription({ channel: "apt", bundle: "deb" })).toMatch(/repositorio APT.*apt/);
    expect(channelDescription({ channel: "manual", bundle: "deb" })).toMatch(/^Paquete \.deb instalado a mano\. .*avisa/);
    expect(channelDescription({ channel: "manual", bundle: "rpm" })).toMatch(/^Paquete \.rpm/);
    expect(channelDescription({ channel: "manual", bundle: "none" })).toMatch(/^Compilado desde el código/);
    expect(channelDescription({ channel: "updater", bundle: "nsis" })).toMatch(/^Instalador de Windows\. .*propia aplicación/);
    expect(channelDescription({ channel: "manual", bundle: "portable" })).toMatch(/^Ejecutable de Windows sin instalar.*avisa/);
  });
});

describe("issue form", () => {
  it("maps the install type to the template's dropdown options", () => {
    expect(issueInstallOption("deb")).toBe(".deb");
    expect(issueInstallOption("rpm")).toBe(".rpm");
    expect(issueInstallOption("appimage")).toBe("AppImage");
    expect(issueInstallOption("none")).toBe("Compilado desde el código");
    expect(issueInstallOption("pacman")).toBe("Otro");
    expect(issueInstallOption("nsis")).toBe("Instalador de Windows (NSIS)");
    expect(issueInstallOption("portable")).toBe("Exe portable de Windows");
  });

  it("prefills version, install type and OS", () => {
    const u = new URL(issueUrl({ version: "0.9.0", bundle: "appimage", os: "Ubuntu 24.04 LTS (x86_64)" }));
    expect(u.origin + u.pathname).toBe("https://github.com/beresiartejuan/jaiden/issues/new");
    expect(u.searchParams.get("template")).toBe("error.yml");
    expect(u.searchParams.get("version")).toBe("0.9.0");
    expect(u.searchParams.get("instalacion")).toBe("AppImage");
    expect(u.searchParams.get("sistema")).toBe("Ubuntu 24.04 LTS (x86_64)");
  });
});

describe("progressText", () => {
  it("shows downloaded / total and the percentage", () => {
    expect(progressText(3 * 1024 * 1024, 100 * 1024 * 1024)).toBe("3,0 MB de 100,0 MB (3 %)");
    expect(progressText(5 * 1024 * 1024, null)).toBe("5,0 MB");
    expect(progressText(200, 100)).toMatch(/\(100 %\)$/);
  });
});

describe("updateTexts", () => {
  it("says the update installs on restart only on the NSIS install", () => {
    expect(updateTexts({ bundle: "nsis" }).about("0.10.0")).toMatch(/descargada y verificada; se instala al reiniciar/);
    expect(updateTexts({ bundle: "nsis" }).ready).toBe("Descargada y verificada; se instala al reiniciar.");
    expect(updateTexts({ bundle: "appimage" }).about("0.10.0")).toBe("Jaiden 0.10.0 se instaló; reinicia para usarlo.");
    expect(updateTexts(null).ready).toMatch(/se instaló/);
  });
});
