// Relative dates in Spanish, one scale for the whole app (pure, tested).

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/**
 * "ahora", "hace 5 min", "hace 3 h", "ayer", "hace 5 días" (up to 13), "hace 3 semanas" (up to 8),
 * then the date ("12 mar 2026"). Times in the future count as "ahora".
 */
export function timeAgo(ms: number, nowMs = Date.now()): string {
  const min = Math.floor(Math.max(0, nowMs - ms) / 60_000);
  if (min < 1) return "ahora";
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.floor(h / 24);
  if (d === 1) return "ayer";
  if (d < 14) return `hace ${d} días`;
  const w = Math.floor(d / 7);
  if (w <= 8) return `hace ${w} semanas`;
  const date = new Date(ms);
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}
