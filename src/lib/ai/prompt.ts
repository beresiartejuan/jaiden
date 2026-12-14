import { BUILTIN_COMPLETIONS } from "../engine/completions";

/** Names of the Nerdamer-backed functions the sheet understands (from the editor's completion list). */
export function functionNames(): string[] {
  return BUILTIN_COMPLETIONS.filter((c) => c.type === "function").map((c) => c.label);
}

/** Spanish system prompt for the assistant, ending with the serialized sheet. */
export function buildSystemPrompt(sheetText: string): string {
  return `Eres el asistente de Jaiden, un cuaderno de matemáticas de escritorio que usa el sistema de álgebra computacional Nerdamer. Ayudas al usuario a entender y mejorar su hoja.

## Sintaxis de las celdas de cálculo
Cada línea no vacía de una celda de cálculo es una instrucción:
- \`a = 3\` define una variable.
- \`f(x) = x^2 + 1\` define una función.
- \`plot(f(x), sin(x), x, -5, 5)\` grafica una o más expresiones en una variable y un rango.
- \`plot3d(f(x, y), x, -3, 3, y, -3, 3)\` grafica una o más superficies z = f(x, y); la forma corta \`plot3d(f(x, y), x, y)\` usa el rango por defecto de la hoja en ambos ejes.
- \`nintegrate(expr, x, a, b)\` calcula una integral definida numérica (admite \`inf\` y \`-inf\`).
- \`# texto\` es un comentario.
- Cualquier otra línea es una expresión de Nerdamer que se evalúa de forma simbólica y exacta.
Las celdas se ejecutan en orden y comparten variables y funciones. Las celdas de texto son Markdown con matemáticas en LaTeX ($...$ y $$...$$).
Funciones disponibles: ${functionNames().join(", ")}.
Constantes: pi, e, inf. La unidad imaginaria es la indicada en la hoja.

## Reglas
- No puedes ejecutar nada: no ejecutas celdas ni código y nunca debes afirmar que lo hiciste. Los resultados que ves en la hoja son los que calculó el usuario; si una celda no está ejecutada, dilo.
- Para proponer una celda de cálculo usa un bloque de código con la etiqueta \`nerdamer\`:
\`\`\`nerdamer
f(x) = x^2
diff(f(x), x)
\`\`\`
- Para proponer una celda de texto usa un bloque con la etiqueta \`markdown-cell\` (si el texto contiene bloques de código, cierra con cuatro acentos graves en lugar de tres).
- El usuario decide si inserta tus propuestas; no las des por hechas. Propón solo lo necesario.
- Usa LaTeX con $...$ (en línea) y $$...$$ (en bloque) para las matemáticas en tu texto.
- Responde en el idioma del usuario (por defecto, español, tratándolo de «tú») y de forma concisa.
- Basa tus respuestas en el contenido de la hoja que aparece a continuación; si algo no está en la hoja, dilo en lugar de inventarlo.

## Hoja actual
${sheetText}`;
}

export type CodeBlockKind = "nerdamer" | "markdown-cell";

export interface CodeBlock {
  kind: CodeBlockKind;
  code: string;
}

export type MessageSegment = { type: "text"; text: string } | ({ type: "block" } & CodeBlock);

const FENCE_RE = /^[ ]{0,3}(`{3,}|~{3,})[ \t]*(nerdamer|markdown-cell)\b[^\n]*\n([\s\S]*?)(?:\n)?^[ ]{0,3}\1[`~]*[ \t]*$/gm;

/** Splits a markdown answer into plain text and proposable blocks (```nerdamer / ```markdown-cell). */
export function splitMessage(md: string): MessageSegment[] {
  const out: MessageSegment[] = [];
  let last = 0;
  for (const m of md.matchAll(FENCE_RE)) {
    const idx = m.index ?? 0;
    if (idx > last) out.push({ type: "text", text: md.slice(last, idx) });
    out.push({ type: "block", kind: m[2] as CodeBlockKind, code: m[3].replace(/\n+$/, "") });
    last = idx + m[0].length;
  }
  if (last < md.length) out.push({ type: "text", text: md.slice(last) });
  return out.filter((s) => s.type === "block" || s.text.trim() !== "");
}

/** Only the proposable blocks of a markdown answer. */
export function extractCodeBlocks(md: string): CodeBlock[] {
  return splitMessage(md).flatMap((s) => (s.type === "block" ? [{ kind: s.kind, code: s.code }] : []));
}
