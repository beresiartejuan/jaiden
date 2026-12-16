// Pure logic of in-app updates (see src-tauri/src/updates.rs and docs/ARCHITECTURE.md
// «Actualizaciones»): when to check, what each install channel may do, links and texts.
import type { UpdateChannel, UpdateChannelInfo } from "../api";

/** Automatic checks: at most one every 24 h. */
export const AUTO_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;
/** Wait after the first screen is up before the automatic check (never delays startup). */
export const AUTO_CHECK_DELAY_MS = 4000;

const SITE = "https://beresiartejuan.github.io/jaiden";
const REPO = "https://github.com/beresiartejuan/jaiden";
export const LINKS = {
  web: `${SITE}/`,
  docs: `${SITE}/documentacion/`,
  novedades: `${SITE}/novedades`,
  download: `${SITE}/guia/descargar`,
  releases: `${REPO}/releases/latest`,
  source: REPO,
  license: `${REPO}/blob/main/LICENSE`,
};

/** What an APT install runs to update (the app never does it itself). */
export const APT_UPGRADE_COMMAND = "sudo apt update && sudo apt upgrade";

/**
 * Whether the automatic startup check should run now. `last` is the previous automatic check
 * (ms); a clock that went backwards counts as "due" so a bad timestamp can't block checks forever.
 */
export function shouldAutoCheck(o: { enabled: boolean; disabled: boolean; last: number | null; now: number }): boolean {
  if (!o.enabled || o.disabled) return false;
  if (o.last == null || !Number.isFinite(o.last)) return true;
  const elapsed = o.now - o.last;
  return elapsed < 0 || elapsed >= AUTO_CHECK_INTERVAL_MS;
}

function parseVersion(v: string): { nums: number[]; pre: string[] } | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(v.trim());
  if (!m) return null;
  return { nums: [+m[1], +m[2], +m[3]], pre: m[4] ? m[4].split(".") : [] };
}

/** Semver order: <0 if a < b, 0 if equal, >0 if a > b. Unparseable versions compare as equal. */
export function compareVersions(a: string, b: string): number {
  const x = parseVersion(a);
  const y = parseVersion(b);
  if (!x || !y) return 0;
  for (let i = 0; i < 3; i++) if (x.nums[i] !== y.nums[i]) return x.nums[i] - y.nums[i];
  // A pre-release sorts before its release (0.9.0-beta.1 < 0.9.0).
  if (!x.pre.length || !y.pre.length) return y.pre.length - x.pre.length;
  for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
    const p = x.pre[i];
    const q = y.pre[i];
    if (p === undefined) return -1;
    if (q === undefined) return 1;
    if (p === q) continue;
    const pn = /^\d+$/.test(p);
    const qn = /^\d+$/.test(q);
    if (pn && qn) return Number(p) - Number(q);
    if (pn !== qn) return pn ? -1 : 1;
    return p < q ? -1 : 1;
  }
  return 0;
}

export type UpdateAction = "install" | "copyCommand" | "notes" | "download";

/** The buttons an "update available" notice offers on each channel. Only "updater" installs. */
export function channelActions(channel: UpdateChannel): UpdateAction[] {
  switch (channel) {
    case "updater":
      return ["install", "notes"];
    case "apt":
      return ["copyCommand", "notes"];
    case "manual":
      return ["notes", "download"];
  }
}

/** How this copy of Jaiden was installed and who updates it, in plain words («Acerca de Jaiden»). */
export function channelDescription(info: Pick<UpdateChannelInfo, "channel" | "bundle">): string {
  if (info.channel === "updater") {
    if (info.bundle === "appimage") return "AppImage. Jaiden se actualiza desde la propia aplicación.";
    if (info.bundle === "nsis") return "Instalador de Windows. Jaiden se actualiza desde la propia aplicación.";
    return "Jaiden se actualiza desde la propia aplicación.";
  }
  if (info.channel === "apt") return "Paquete .deb del repositorio APT de Jaiden. Se actualiza con apt, junto con el resto del sistema.";
  const how: Record<string, string> = {
    deb: "Paquete .deb instalado a mano",
    rpm: "Paquete .rpm",
    pacman: "Paquete de Arch Linux",
    appimage: "AppImage",
    nsis: "Instalador de Windows",
    portable: "Ejecutable de Windows sin instalar (exe portable)",
    windows: "Instalador de Windows",
    macos: "Aplicación de macOS",
  };
  return `${how[info.bundle] ?? "Compilado desde el código u otra instalación"}. Jaiden te avisa cuando hay una versión nueva; la instalas tú.`;
}

/** On the NSIS install the update is only downloaded and verified; the installer runs on restart. */
export function installsOnRestart(info: Pick<UpdateChannelInfo, "bundle"> | null | undefined): boolean {
  return info?.bundle === "nsis";
}

/** Texts of the update flow that differ between "installed already" (Linux) and "installs on restart" (Windows). */
export function updateTexts(info: Pick<UpdateChannelInfo, "bundle"> | null | undefined) {
  const later = installsOnRestart(info);
  return {
    available: later
      ? "Se descarga y se comprueba su firma. Se instala al reiniciar Jaiden."
      : "Se descarga, se comprueba su firma y se instala. Después reinicias Jaiden.",
    working: later ? "Comprobando la firma…" : "Comprobando la firma e instalando…",
    ready: later
      ? "Descargada y verificada; se instala al reiniciar."
      : "La actualización se instaló. Reinicia Jaiden para usarla.",
    about: (version: string) =>
      later
        ? `Jaiden ${version}: descargada y verificada; se instala al reiniciar.`
        : `Jaiden ${version} se instaló; reinicia para usarlo.`,
  };
}

/** Option of the «Cómo lo instalaste» dropdown of .github/ISSUE_TEMPLATE/error.yml. */
export function issueInstallOption(bundle: string): string {
  switch (bundle) {
    case "deb":
      return ".deb";
    case "rpm":
      return ".rpm";
    case "appimage":
      return "AppImage";
    case "nsis":
      return "Instalador de Windows (NSIS)";
    case "portable":
      return "Exe portable de Windows";
    case "none":
      return "Compilado desde el código";
    default:
      return "Otro";
  }
}

/** «Informar un problema»: the error form with version, install type and OS already filled in. */
export function issueUrl(info: Pick<UpdateChannelInfo, "version" | "bundle" | "os">): string {
  const q = new URLSearchParams({
    template: "error.yml",
    version: info.version,
    instalacion: issueInstallOption(info.bundle),
    sistema: info.os,
  });
  return `${REPO}/issues/new?${q.toString()}`;
}

/** "12,3 MB" (Spanish decimal comma). */
export function formatMb(bytes: number): string {
  return `${(bytes / 1024 / 1024).toLocaleString("es", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} MB`;
}

/** Download progress: "3,0 MB de 95,2 MB (3 %)" or, without a known size, "3,0 MB". */
export function progressText(downloaded: number, total: number | null): string {
  if (!total || total <= 0) return formatMb(downloaded);
  const pct = Math.min(100, Math.floor((downloaded / total) * 100));
  return `${formatMb(downloaded)} de ${formatMb(total)} (${pct} %)`;
}
