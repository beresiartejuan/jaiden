// Estado inicial de cada archivo de pruebas: config.json sembrado y argumentos de la app.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures");

/**
 * Config base. `memoryLimitMb: null` = sin límite: la app no se relanza bajo `systemd-run`
 * (memory.rs), así el proceso que vigila WebKitWebDriver es el de la app. `welcomeShown: true`
 * arranca en Inicio; el tema fijo hace deterministas las pruebas de tema.
 */
export const BASE_CONFIG = { schemaVersion: 2, memoryLimitMb: null, theme: "light", welcomeShown: true };

/** Copia un fixture a la carpeta de la sesión (la app escribe sobre él al guardar). */
function copyFixture(name, dir) {
  const dest = path.join(dir, "home", name);
  fs.copyFileSync(path.join(fixtures, name), dest);
  return dest;
}

export function scenarioFor(spec, dir) {
  switch (spec) {
    case "bienvenida.e2e.js":
      // Primer arranque: welcomeShown ausente (= false).
      return { config: { schemaVersion: 2, memoryLimitMb: null, theme: "light" } };
    case "archivo.e2e.js":
      // La hoja se pasa como primer argumento, como hace la asociación de archivos.
      return { config: BASE_CONFIG, args: [copyFixture("ejemplo.jaiden", dir)] };
    default:
      return { config: BASE_CONFIG };
  }
}
