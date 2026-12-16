import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildLatestJson, checkSignature, readSignatures } from "./latest-json.mjs";

/** A .sig like the ones `tauri build` writes (base64 of a minisign signature). */
function sig(file, version, { trusted } = {}) {
  const comment = trusted ?? `timestamp:1797383722\tfile:${file}${version ? `\tversion:${version}` : ""}`;
  const text = [
    "untrusted comment: signature from tauri secret key",
    "RURhxzJM+xtmC0Dbf9k8Cw6yAf8RxpQhCo7JHUGXZi9/0+RjPqdXaw3IOvPuycYRVuNxYi4oiRbsdU4ZwmtHWHoNMpvQsX91SAM=",
    `trusted comment: ${comment}`,
    "VNXencLVVWEyIHEQYZQISWjKhrYM1kMIfCEWAiV19VVauyzbaWGPtULiVz1HmiPM6Dzbq83h0z/XQ58Qq1TgDw==",
    "",
  ].join("\n");
  return Buffer.from(text).toString("base64");
}

const both = (v) => ({
  "linux-x86_64": sig(`Jaiden_${v}_amd64.AppImage`, v),
  "linux-aarch64": sig(`Jaiden_${v}_aarch64.AppImage`, v),
  "windows-x86_64": sig(`Jaiden_${v}_x64-setup.exe`, v),
});

describe("latest.json", () => {
  it("has the shape the Tauri updater expects", () => {
    const j = buildLatestJson({ version: "0.9.0", pubDate: "2026-12-20T10:11:12.345Z", signatures: both("0.9.0") });
    expect(Object.keys(j)).toEqual(["version", "notes", "pub_date", "platforms"]);
    expect(j.version).toBe("0.9.0");
    expect(j.pub_date).toBe("2026-12-20T10:11:12Z");
    expect(j.notes).toMatch(/^Jaiden 0\.9\.0\. Novedades: https:\/\/beresiartejuan\.github\.io\/jaiden\/novedades$/);
    expect(Object.keys(j.platforms)).toEqual(["linux-x86_64", "linux-aarch64", "windows-x86_64"]);
    expect(j.platforms["linux-x86_64"]).toEqual({
      signature: both("0.9.0")["linux-x86_64"],
      url: "https://github.com/beresiartejuan/jaiden/releases/download/v0.9.0/Jaiden_0.9.0_amd64.AppImage",
    });
    expect(j.platforms["linux-aarch64"].url).toBe(
      "https://github.com/beresiartejuan/jaiden/releases/download/v0.9.0/Jaiden_0.9.0_aarch64.AppImage",
    );
    expect(j.platforms["windows-x86_64"]).toEqual({
      signature: both("0.9.0")["windows-x86_64"],
      url: "https://github.com/beresiartejuan/jaiden/releases/download/v0.9.0/Jaiden_0.9.0_x64-setup.exe",
    });
  });

  it("fails clearly when the Windows installer signature is missing", () => {
    const { "windows-x86_64": _w, ...sinWindows } = both("0.9.0");
    expect(() => buildLatestJson({ version: "0.9.0", pubDate: "2026-12-20T10:00:00Z", signatures: sinWindows })).toThrow(
      /Falta la firma de Jaiden_0\.9\.0_x64-setup\.exe \(windows-x86_64\)/,
    );
    // A signature made for the AppImage cannot stand in for the installer.
    expect(() =>
      buildLatestJson({ version: "0.9.0", pubDate: "2026-12-20T10:00:00Z", signatures: { ...both("0.9.0"), "windows-x86_64": sig("Jaiden_0.9.0_amd64.AppImage", "0.9.0") } }),
    ).toThrow(/otro archivo/);
  });

  it("refuses missing or wrong signatures", () => {
    const s = both("0.9.0");
    expect(() => buildLatestJson({ version: "0.9.0", pubDate: "2026-12-20T10:00:00Z", signatures: { "linux-x86_64": s["linux-x86_64"] } })).toThrow(
      /Falta la firma de Jaiden_0\.9\.0_aarch64\.AppImage/,
    );
    // Signed for another version (a tampered manifest could pair it with a newer number).
    expect(() => buildLatestJson({ version: "0.9.1", pubDate: "2026-12-20T10:00:00Z", signatures: { ...both("0.9.1"), "linux-x86_64": sig("Jaiden_0.9.1_amd64.AppImage", "0.9.0") } })).toThrow(
      /versión 0\.9\.0, no para 0\.9\.1/,
    );
    expect(() => checkSignature(sig("Jaiden_0.9.0_amd64.AppImage", ""), { file: "Jaiden_0.9.0_amd64.AppImage", version: "0.9.0" })).toThrow(/sin versión/);
    expect(() => checkSignature(sig("otro.AppImage", "0.9.0"), { file: "Jaiden_0.9.0_amd64.AppImage", version: "0.9.0" })).toThrow(/otro archivo/);
    expect(() => checkSignature("no es base64!", { file: "x", version: "0.9.0" })).toThrow(/base64/);
    expect(() => checkSignature(Buffer.from("hola\nmundo").toString("base64"), { file: "x", version: "0.9.0" })).toThrow(/minisign/);
  });

  it("validates version and date", () => {
    expect(() => buildLatestJson({ version: "v0.9.0", pubDate: "2026-12-20T10:00:00Z", signatures: both("0.9.0") })).toThrow(/Versión inválida/);
    expect(() => buildLatestJson({ version: "0.9.0", pubDate: "ayer", signatures: both("0.9.0") })).toThrow(/Fecha inválida/);
  });

  it("reads the .sig files next to the AppImages and the installer", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "latest-json-"));
    try {
      const s = both("0.9.0");
      fs.writeFileSync(path.join(dir, "Jaiden_0.9.0_amd64.AppImage.sig"), s["linux-x86_64"]);
      fs.writeFileSync(path.join(dir, "Jaiden_0.9.0_aarch64.AppImage.sig"), s["linux-aarch64"]);
      fs.writeFileSync(path.join(dir, "Jaiden_0.9.0_x64-setup.exe.sig"), s["windows-x86_64"]);
      fs.writeFileSync(path.join(dir, "Jaiden_0.9.0_amd64.deb.sig"), "ignorada");
      expect(readSignatures(dir, "0.9.0")).toEqual(s);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
