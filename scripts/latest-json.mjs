#!/usr/bin/env node
// Genera latest.json, el manifiesto que consulta el updater de Jaiden
// (plugins.updater.endpoints en src-tauri/tauri.conf.json → releases/latest/download/latest.json).
//
// Uso:
//   node scripts/latest-json.mjs --version 0.9.0 --assets <carpeta> [--repo dueño/repo] [--pub-date <RFC 3339>] > latest.json
//
// <carpeta> tiene los .sig de la release (los genera `tauri build` con createUpdaterArtifacts):
// Jaiden_<v>_amd64.AppImage.sig, Jaiden_<v>_aarch64.AppImage.sig y Jaiden_<v>_x64-setup.exe.sig.
// Solo el AppImage y el instalador NSIS de Windows se actualizan desde la app; los .deb/.rpm solo
// avisan (ver docs/RELEASING.md). Si falta alguno, el script falla: toda versión los lleva.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const DEFAULT_REPO = "beresiartejuan/jaiden";
export const NOVEDADES_URL = "https://beresiartejuan.github.io/jaiden/novedades";

/** Plataformas del updater → nombre del archivo que instala el updater en la release. */
export const PLATFORMS = {
  "linux-x86_64": (v) => `Jaiden_${v}_amd64.AppImage`,
  "linux-aarch64": (v) => `Jaiden_${v}_aarch64.AppImage`,
  // Instalador NSIS (sin firma Authenticode); el updater lo ejecuta en modo silencioso.
  "windows-x86_64": (v) => `Jaiden_${v}_x64-setup.exe`,
};

const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

/**
 * Comprueba el contenido de un .sig de Tauri (base64 de una firma minisign) y devuelve su
 * comentario de confianza. Lanza un error si no tiene la forma esperada, si firma otro archivo o
 * si fue firmado para otra versión (el updater usa requireSignedVersion).
 */
export function checkSignature(sig, { file, version }) {
  const text = sig.trim();
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(text)) throw new Error(`La firma de ${file} no es base64.`);
  const decoded = Buffer.from(text, "base64").toString("utf8");
  const lines = decoded.split("\n");
  if (!lines[0]?.startsWith("untrusted comment:") || !lines[2]?.startsWith("trusted comment:")) {
    throw new Error(`La firma de ${file} no es una firma minisign de Tauri.`);
  }
  const trusted = lines[2].slice("trusted comment:".length).trim();
  const fields = Object.fromEntries(
    trusted.split("\t").map((kv) => {
      const i = kv.indexOf(":");
      return i < 0 ? [kv, ""] : [kv.slice(0, i), kv.slice(i + 1)];
    }),
  );
  if (fields.file !== undefined && fields.file !== file) {
    throw new Error(`La firma de ${file} corresponde a otro archivo (${fields.file}).`);
  }
  if (fields.version !== version) {
    throw new Error(
      `La firma de ${file} es para la versión ${fields.version ?? "(sin versión)"}, no para ${version}. ` +
        "Fírmala con `tauri build` o `tauri signer sign --app-version`.",
    );
  }
  return trusted;
}

/**
 * Arma el manifiesto. `signatures` = { "linux-x86_64": "<contenido del .sig>", ... }.
 * Formato: https://v2.tauri.app/plugin/updater/#static-json-file
 */
export function buildLatestJson({ version, pubDate, signatures, repo = DEFAULT_REPO }) {
  if (!SEMVER.test(version)) throw new Error(`Versión inválida: «${version}» (se espera X.Y.Z, sin «v»).`);
  const date = new Date(pubDate);
  if (Number.isNaN(date.getTime())) throw new Error(`Fecha inválida: «${pubDate}».`);
  const platforms = {};
  for (const [platform, assetName] of Object.entries(PLATFORMS)) {
    const file = assetName(version);
    const sig = signatures[platform];
    if (!sig) throw new Error(`Falta la firma de ${file} (${platform}): no está ${file}.sig entre los activos de la release.`);
    checkSignature(sig, { file, version });
    platforms[platform] = {
      signature: sig.trim(),
      url: `https://github.com/${repo}/releases/download/v${version}/${file}`,
    };
  }
  return {
    version,
    notes: `Jaiden ${version}. Novedades: ${NOVEDADES_URL}`,
    // RFC 3339 sin milisegundos (lo que espera el updater).
    pub_date: date.toISOString().replace(/\.\d{3}Z$/, "Z"),
    platforms,
  };
}

/** Lee los .sig de `dir` para `version`. */
export function readSignatures(dir, version) {
  const out = {};
  for (const [platform, assetName] of Object.entries(PLATFORMS)) {
    const file = path.join(dir, `${assetName(version)}.sig`);
    if (fs.existsSync(file)) out[platform] = fs.readFileSync(file, "utf8");
  }
  return out;
}

function parseArgs(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) throw new Error(`Argumento inesperado: ${a}`);
    const v = argv[i + 1];
    if (v === undefined || v.startsWith("--")) throw new Error(`Falta el valor de ${a}`);
    o[a.slice(2)] = v;
    i++;
  }
  return o;
}

function main() {
  const o = parseArgs(process.argv.slice(2));
  if (!o.version || !o.assets) {
    throw new Error("Uso: node scripts/latest-json.mjs --version X.Y.Z --assets <carpeta> [--repo dueño/repo] [--pub-date <RFC 3339>]");
  }
  const version = o.version.replace(/^v/, "");
  const json = buildLatestJson({
    version,
    pubDate: o["pub-date"] ?? new Date().toISOString(),
    signatures: readSignatures(o.assets, version),
    repo: o.repo ?? DEFAULT_REPO,
  });
  process.stdout.write(`${JSON.stringify(json, null, 2)}\n`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (e) {
    console.error(`✗ ${e instanceof Error ? e.message : e}`);
    process.exit(1);
  }
}
