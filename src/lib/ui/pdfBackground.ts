/**
 * Color de fondo de la hoja (`--bg`) en `#rrggbb`, para que el PDF de tema oscuro
 * lo lleve también en los márgenes (ver src-tauri/src/pdf_background.rs).
 * `null` si el token no se puede leer como color opaco.
 */
export function sheetBackgroundHex(): string | null {
  return cssColorToHex(getComputedStyle(document.documentElement).getPropertyValue("--bg"));
}

/** Convierte `#rgb`, `#rrggbb` o `rgb()` (alfa 1) en `#rrggbb`; `null` en cualquier otro caso. */
export function cssColorToHex(css: string): string | null {
  const s = css.trim().toLowerCase();
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(s);
  if (short) return "#" + short.slice(1).map((c) => c + c).join("");
  if (/^#[0-9a-f]{6}$/.test(s)) return s;
  const rgb = /^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})(?:[\s,/]+([\d.]+)%?)?\s*\)$/.exec(s);
  if (!rgb) return null;
  const [r, g, b] = rgb.slice(1, 4).map(Number);
  if (r > 255 || g > 255 || b > 255) return null;
  if (rgb[4] !== undefined && Number(rgb[4]) !== (rgb[0].includes("%") ? 100 : 1)) return null;
  return "#" + [r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("");
}
