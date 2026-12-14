import { Marked } from "marked";
import { renderLatex } from "./katex";

const md = new Marked({
  gfm: true,
  breaks: false,
  renderer: {
    // El HTML crudo se escapa: las hojas pueden venir de terceros.
    html({ text }) {
      return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    },
  },
});

const PH = (kind: string, n: number) => `${kind}${n}`;

/** Renderiza Markdown con matemáticas ($...$ y $$...$$) protegidas del procesador de Markdown. */
export function renderMarkdown(src: string): string {
  const codes: string[] = [];
  const maths: { tex: string; display: boolean }[] = [];

  let text = src.replace(/```[\s\S]*?```|`[^`\n]+`/g, (m) => {
    codes.push(m);
    return PH("c", codes.length - 1);
  });
  text = text.replace(/\$\$([\s\S]+?)\$\$/g, (_m, tex: string) => {
    maths.push({ tex, display: true });
    return PH("m", maths.length - 1);
  });
  text = text.replace(/(?<![\\$])\$(?![\s$])([^$\n]+?)(?<![\s\\])\$(?!\d)/g, (_m, tex: string) => {
    maths.push({ tex, display: false });
    return PH("m", maths.length - 1);
  });
  text = text.replace(/c(\d+)/g, (_m, i: string) => codes[+i]);

  let html = md.parse(text, { async: false }) as string;
  html = html.replace(/m(\d+)/g, (_m, i: string) => {
    const { tex, display } = maths[+i];
    return renderLatex(tex, display);
  });
  return html;
}
