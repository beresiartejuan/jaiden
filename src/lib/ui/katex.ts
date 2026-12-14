import katex from "katex";

const cache = new Map<string, string>();

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function renderLatex(src: string, display = false): string {
  const key = (display ? "D" : "I") + src;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  let html: string;
  try {
    html = katex.renderToString(src, { displayMode: display, throwOnError: false, output: "html", strict: "ignore" });
  } catch {
    html = `<code>${esc(src)}</code>`;
  }
  if (cache.size > 1500) cache.delete(cache.keys().next().value as string); // oldest first
  cache.set(key, html);
  return html;
}
