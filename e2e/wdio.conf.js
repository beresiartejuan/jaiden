// Pruebas E2E del binario real de Jaiden con tauri-driver + WebKitWebDriver (Linux).
// Basado en el ejemplo oficial: https://v2.tauri.app/develop/tests/webdriver/example/webdriverio/
//
// Aislamiento: cada archivo de pruebas arranca la app con su propio tauri-driver y su propio
// directorio temporal (XDG_CONFIG_HOME, XDG_DATA_HOME, XDG_CACHE_HOME, XDG_STATE_HOME y HOME), así
// nunca se tocan config.json, ai.json, keys.json ni las instantáneas de recuperación del usuario.
// DBUS_SESSION_BUS_ADDRESS apunta a un socket que no existe: el llavero del SO no es accesible y
// el asistente usa el almacén en memoria (además, ninguna prueba guarda claves ni llama a la red).
//
// Variables de entorno:
//   JAIDEN_E2E_APP       binario a probar (por defecto src-tauri/target/debug/jaiden)
//   JAIDEN_E2E_TMP       carpeta temporal de la ejecución (por defecto, una nueva en el tmp del SO)
//   TAURI_DRIVER         ruta de tauri-driver (por defecto, el del PATH o ~/.cargo/bin)
//   WEBKIT_WEBDRIVER     ruta de WebKitWebDriver si no está en el PATH (--native-driver)
//   JAIDEN_E2E_KEEP=1    no borrar la carpeta temporal al terminar (para inspeccionarla)

import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { scenarioFor } from "./scenarios.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const app = path.resolve(process.env.JAIDEN_E2E_APP ?? path.join(root, "src-tauri/target/debug/jaiden"));
const PORT = 4444;
const NATIVE_PORT = 4445;

// Se evalúa primero en el lanzador: los workers heredan la variable y comparten la carpeta.
const ownTmp = !process.env.JAIDEN_E2E_TMP;
if (ownTmp) process.env.JAIDEN_E2E_TMP = fs.mkdtempSync(path.join(os.tmpdir(), "jaiden-e2e-"));
const runDir = process.env.JAIDEN_E2E_TMP;

function tauriDriverPath() {
  if (process.env.TAURI_DRIVER) return process.env.TAURI_DRIVER;
  const cargo = path.join(os.homedir(), ".cargo", "bin", "tauri-driver");
  return fs.existsSync(cargo) ? cargo : "tauri-driver";
}

/** Espera a que algo escuche en el puerto (tauri-driver tarda unos ms en arrancar). */
async function waitForPort(port, timeoutMs = 10000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const ok = await new Promise((resolve) => {
      const s = net.connect(port, "127.0.0.1");
      s.once("connect", () => (s.end(), resolve(true)));
      s.once("error", () => resolve(false));
    });
    if (ok) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`tauri-driver no escucha en el puerto ${port}`);
}

/** Entorno de tauri-driver (y por herencia, de WebKitWebDriver y de la app). */
function driverEnv(dirs, dir) {
  const e = { ...process.env, ...dirs };
  // La clave de IA por entorno nunca llega a la app: ninguna prueba habla con un proveedor.
  delete e.JAIDEN_AI_KEY;
  // Nunca se buscan actualizaciones de verdad (ni la comprobación automática al iniciar).
  e.JAIDEN_DISABLE_UPDATES = "1";
  // Sin bus de sesión: ni llavero del SO ni servicios del escritorio del usuario.
  e.DBUS_SESSION_BUS_ADDRESS = `unix:path=${path.join(dir, "no-dbus")}`;
  e.NO_AT_BRIDGE = "1"; // sin bus de accesibilidad (evita avisos de AT-SPI)
  return e;
}

let driver;
let closing = false;

function stopDriver() {
  closing = true;
  if (driver && driver.exitCode === null) driver.kill();
  driver = undefined;
}

export const config = {
  host: "127.0.0.1",
  port: PORT,
  runner: "local",
  specs: ["./specs/**/*.e2e.js"],
  maxInstances: 1,
  capabilities: [
    {
      maxInstances: 1,
      "tauri:options": { application: app },
    },
  ],
  logLevel: "warn",
  bail: 0,
  waitforTimeout: 10000,
  connectionRetryTimeout: 60000,
  connectionRetryCount: 1,
  reporters: ["spec"],
  framework: "mocha",
  mochaOpts: { ui: "bdd", timeout: 60000 },

  onPrepare() {
    if (!fs.existsSync(app)) {
      throw new Error(`No existe el binario ${app}. Ejecuta scripts/e2e.sh (lo compila) o define JAIDEN_E2E_APP.`);
    }
  },

  /** Carpeta y config propias para este archivo de pruebas; arranca tauri-driver con ese entorno. */
  async beforeSession(_config, capabilities, specs) {
    const spec = path.basename(specs[0] ?? "spec");
    const dir = fs.mkdtempSync(path.join(runDir, spec.replace(/\.e2e\.js$/, "") + "-"));
    const env = {
      XDG_CONFIG_HOME: path.join(dir, "config"),
      XDG_DATA_HOME: path.join(dir, "data"),
      XDG_CACHE_HOME: path.join(dir, "cache"),
      XDG_STATE_HOME: path.join(dir, "state"),
      HOME: path.join(dir, "home"),
    };
    for (const d of Object.values(env)) fs.mkdirSync(d, { recursive: true });

    const scenario = scenarioFor(spec, dir);
    if (scenario.config) {
      const cfgDir = path.join(env.XDG_CONFIG_HOME, "com.jaiden.app");
      fs.mkdirSync(cfgDir, { recursive: true });
      fs.writeFileSync(path.join(cfgDir, "config.json"), JSON.stringify(scenario.config, null, 2));
    }
    capabilities["tauri:options"] = { application: app, args: scenario.args ?? [] };

    // Para las pruebas (mismo proceso que el worker).
    process.env.JAIDEN_E2E_SESSION_DIR = dir;
    process.env.JAIDEN_E2E_CONFIG_DIR = path.join(env.XDG_CONFIG_HOME, "com.jaiden.app");
    process.env.JAIDEN_E2E_DATA_DIR = path.join(env.XDG_DATA_HOME, "com.jaiden.app");

    const args = ["--port", String(PORT), "--native-port", String(NATIVE_PORT)];
    if (process.env.WEBKIT_WEBDRIVER) args.push("--native-driver", process.env.WEBKIT_WEBDRIVER);
    closing = false;
    driver = spawn(tauriDriverPath(), args, {
      stdio: [null, process.stdout, process.stderr],
      env: driverEnv(env, dir),
    });
    driver.on("error", (e) => {
      console.error("No se pudo ejecutar tauri-driver:", e.message);
      process.exit(1);
    });
    driver.on("exit", (code) => {
      if (!closing) {
        console.error("tauri-driver terminó de forma inesperada con código", code);
        process.exit(1);
      }
    });
    await waitForPort(PORT);
  },

  afterSession() {
    stopDriver();
  },

  onComplete() {
    if (ownTmp && process.env.JAIDEN_E2E_KEEP !== "1") fs.rmSync(runDir, { recursive: true, force: true });
  },
};

// afterSession no corre si la sesión no llegó a crearse.
for (const sig of ["exit", "SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(sig, () => {
    stopDriver();
    if (sig !== "exit") process.exit(1);
  });
}
