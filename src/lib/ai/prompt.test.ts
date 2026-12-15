import { describe, expect, it } from "vitest";
import { buildSystemPrompt, extractCodeBlocks, functionNames, splitMessage } from "./prompt";
import { hostOf, privacyNote, profileFromPreset, AI_PRESETS } from "./presets";

describe("buildSystemPrompt", () => {
  const p = buildSystemPrompt("SHEET-CONTENT-123");
  it("contains the sheet and the rules", () => {
    expect(p).toContain("SHEET-CONTENT-123");
    expect(p).toContain("No puedes ejecutar nada");
    expect(p).toContain("```nerdamer");
    expect(p).toContain("markdown-cell");
    expect(p).toContain("nintegrate");
    expect(p).toContain("plot3d(");
    expect(p.indexOf("Reglas")).toBeLessThan(p.indexOf("SHEET-CONTENT-123"));
  });
  it("lists the Nerdamer functions from the completions", () => {
    expect(functionNames()).toContain("diff");
    expect(p).toContain("integrate");
    expect(p).toContain("solve");
  });
});

describe("extractCodeBlocks / splitMessage", () => {
  const md = "Prueba esto:\n\n```nerdamer\nf(x) = x^2\ndiff(f(x), x)\n```\n\nY una nota:\n\n```markdown-cell\n## Título\nTexto $x$\n```\n\n```python\nprint(1)\n```\n";
  it("finds both kinds and ignores other languages", () => {
    expect(extractCodeBlocks(md)).toEqual([
      { kind: "nerdamer", code: "f(x) = x^2\ndiff(f(x), x)" },
      { kind: "markdown-cell", code: "## Título\nTexto $x$" },
    ]);
  });
  it("splits into text and blocks, keeping other fences in text", () => {
    const segs = splitMessage(md);
    expect(segs.map((s) => s.type)).toEqual(["text", "block", "text", "block", "text"]);
    expect(segs[4].type === "text" && segs[4].text).toContain("```python");
  });
  it("ignores an unclosed (still streaming) block", () => {
    expect(extractCodeBlocks("```nerdamer\nf(x) = 1")).toEqual([]);
  });
  it("supports longer fences containing inner fences", () => {
    const m = "````markdown-cell\nmira:\n```\ncode\n```\n````";
    expect(extractCodeBlocks(m)).toEqual([{ kind: "markdown-cell", code: "mira:\n```\ncode\n```" }]);
  });
});

describe("presets", () => {
  it("builds profiles from presets", () => {
    const or = AI_PRESETS.find((x) => x.id === "openrouter-openai")!;
    const prof = profileFromPreset(or);
    expect(prof.id).toBe("");
    expect(prof.maxTokens).toBe(4096);
    expect(prof.anthropicVersion).toBe("2023-06-01");
    expect(prof.extraHeaders["X-OpenRouter-Title"]).toBe("Jaiden");
    expect(AI_PRESETS.find((x) => x.id === "anthropic")!.model).toBe("claude-opus-5-5");
  });
  it("privacy note", () => {
    expect(hostOf("https://openrouter.ai/api/v1")).toBe("openrouter.ai");
    expect(privacyNote("https://openrouter.ai/api/v1")).toBe("El contenido de la hoja se envía a openrouter.ai");
    expect(privacyNote("http://localhost:11434/v1")).toBe("El contenido de la hoja se procesa en tu equipo");
  });
});

describe("buildSystemPrompt with tools", () => {
  it("only mentions the tools that are available", () => {
    const p = buildSystemPrompt("HOJA", { tools: ["read_sheet", "evaluate"] });
    expect(p).toContain("`read_sheet`");
    expect(p).toContain("`evaluate");
    expect(p).not.toContain("`insert_cell");
    expect(p).not.toContain("`web_fetch");
    expect(p).toContain("No puedes ejecutar celdas");
    expect(p).not.toContain("```nerdamer");
    expect(p).toContain("HOJA");
  });
  it("warns about untrusted web content only when web_fetch is offered", () => {
    expect(buildSystemPrompt("x", { tools: ["web_fetch"] })).toContain("no confiable");
    expect(buildSystemPrompt("x", { tools: ["evaluate"] })).not.toContain("no confiable");
  });
  it("omits the sheet when reading is not permitted", () => {
    const p = buildSystemPrompt(null, { tools: ["evaluate"] });
    expect(p).toContain("No tienes permiso para leer la hoja");
    expect(p).toContain("pídeselo al usuario");
  });
  it("uses tuteo, never voseo", () => {
    expect(buildSystemPrompt("x", { tools: ["insert_cell", "run_cells", "web_fetch"] })).not.toMatch(/\bvos\b|\btenés\b|\bpodés\b/i);
  });
});
