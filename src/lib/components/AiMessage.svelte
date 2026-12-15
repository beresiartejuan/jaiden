<script lang="ts">
  import { splitMessage, type CodeBlockKind } from "../ai/prompt";
  import { renderMarkdown } from "../ui/markdown";
  import { showToast } from "../ui/state.svelte";
  import type { Decision, ToolCallState } from "../ai/chat.svelte";
  import AiToolCard from "./AiToolCard.svelte";
  import Icon from "./Icon.svelte";

  let {
    content,
    reasoning,
    streaming,
    toolCalls = [],
    oninsert,
    onrespond,
    onreveal,
  }: {
    content: string;
    reasoning: string;
    streaming: boolean;
    toolCalls?: ToolCallState[];
    oninsert: (kind: CodeBlockKind, code: string) => void;
    onrespond: (id: string, d: Decision) => void;
    onreveal: (cellId: string) => void;
  } = $props();

  const segments = $derived(splitMessage(content));
  let done = $state<Record<string, string>>({});

  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      showToast("Copiado al portapapeles.", "success", 1800);
    } catch {
      showToast("No se pudo copiar.", "error");
    }
  }
  function insert(key: string, kind: CodeBlockKind, code: string) {
    oninsert(kind, code);
    done[key] = "Insertada";
    setTimeout(() => delete done[key], 2200);
  }
</script>

<div class="msg">
  {#if reasoning}
    <details class="reasoning">
      <summary>Razonamiento</summary>
      <div class="rtext">{reasoning}</div>
    </details>
  {/if}
  {#each segments as seg, i (i)}
    {#if seg.type === "text"}
      <div class="md">{@html renderMarkdown(seg.text)}</div>
    {:else}
      <div class="proposal">
        <div class="phead">
          <span class="kind"><Icon name={seg.kind === "nerdamer" ? "calc" : "text"} size={14} />{seg.kind === "nerdamer" ? "Celda de cálculo propuesta" : "Celda de texto propuesta"}</span>
        </div>
        <pre class={seg.kind === "nerdamer" ? "mono" : "mono wrap"}>{seg.code}</pre>
        <div class="pactions">
          <button class="primary" disabled={streaming} onclick={() => insert(`${i}`, seg.kind, seg.code)}>
            <Icon name={done[`${i}`] ? "check" : "plus"} size={14} />
            {done[`${i}`] ?? (seg.kind === "nerdamer" ? "Insertar como celda de cálculo" : "Insertar como celda de texto")}
          </button>
          <button onclick={() => copy(seg.code)}><Icon name="copy" size={14} />Copiar</button>
        </div>
      </div>
    {/if}
  {/each}
  {#each toolCalls as c (c.id)}
    <AiToolCard call={c} {onrespond} {onreveal} />
  {/each}
  {#if streaming && toolCalls.length === 0 && (content || reasoning)}<span class="caret" aria-hidden="true"></span>{/if}
  {#if streaming && !content && !reasoning && toolCalls.length === 0}
    <span class="think" role="status"><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>Pensando…</span>
  {/if}
</div>

<style>
  .msg { font-size: 13.5px; line-height: 1.5; overflow-wrap: anywhere; min-width: 0; }
  .md > :global(:first-child) { margin-top: 0; }
  .md > :global(:last-child) { margin-bottom: 0; }
  .md :global(h1), .md :global(h2), .md :global(h3), .md :global(h4) { line-height: 1.25; margin: 0.9em 0 0.4em; font-weight: 650; font-size: 1.05em; }
  .md :global(p) { margin: 0.5em 0; color: var(--fg); }
  .md :global(a) { color: var(--accent); }
  .md :global(code) { font-family: var(--font-mono); font-size: 0.86em; background: var(--surface-3); padding: 1px 5px; border-radius: 5px; }
  .md :global(pre) { background: var(--surface-2); border: 1px solid var(--border); padding: 9px 11px; border-radius: 9px; overflow-x: auto; }
  .md :global(pre code) { background: none; padding: 0; }
  .md :global(ul), .md :global(ol) { padding-left: 1.3em; margin: 0.4em 0; }
  .md :global(blockquote) { margin: 0.6em 0; padding: 1px 12px; border-left: 3px solid var(--accent); color: var(--muted); }
  .md :global(table) { border-collapse: collapse; margin: 0.6em 0; display: block; overflow-x: auto; }
  .md :global(th), .md :global(td) { border: 1px solid var(--border-strong); padding: 3px 9px; }
  .md :global(.katex-display) { margin: 0.6em 0; overflow-x: auto; overflow-y: hidden; }
  .reasoning { margin: 0 0 8px; border: 1px solid var(--border); border-radius: 9px; background: var(--surface-2); }
  .reasoning summary { cursor: pointer; padding: 5px 10px; font-size: 12px; color: var(--muted); user-select: none; }
  .rtext { padding: 2px 10px 8px; font-size: 12px; color: var(--muted); white-space: pre-wrap; max-height: 220px; overflow-y: auto; }
  .proposal { margin: 8px 0; border: 1px solid var(--border-strong); border-radius: 10px; background: var(--surface-2); overflow: hidden; }
  .phead { padding: 6px 10px; border-bottom: 1px solid var(--border); font-size: 11.5px; color: var(--accent); font-weight: 600; }
  .kind { display: inline-flex; align-items: center; gap: 6px; }
  .proposal pre { margin: 0; padding: 9px 11px; overflow-x: auto; font-size: 12.5px; line-height: 1.5; color: var(--fg); }
  .proposal pre.wrap { white-space: pre-wrap; }
  .mono { font-family: var(--font-mono); }
  .pactions { display: flex; flex-wrap: wrap; gap: 6px; padding: 7px 8px; border-top: 1px solid var(--border); }
  .pactions button { display: inline-flex; align-items: center; gap: 6px; border: 1px solid var(--border-strong); background: var(--surface); color: var(--fg-2); border-radius: 8px; padding: 4px 10px; font-size: 12.5px; font-weight: 550; }
  .pactions button:hover:not(:disabled) { background: var(--surface-3); color: var(--fg); }
  .pactions button:disabled { opacity: 0.5; cursor: default; }
  .pactions .primary { background: var(--accent); border-color: var(--accent); color: var(--accent-fg); }
  .pactions .primary:hover:not(:disabled) { background: var(--accent-strong); color: var(--accent-fg); }
  .caret { display: inline-block; width: 7px; height: 14px; margin-left: 2px; vertical-align: text-bottom; background: var(--accent); border-radius: 2px; animation: blink 1s steps(2, start) infinite; }
  .think { display: inline-flex; align-items: center; gap: 8px; color: var(--muted); margin-left: 6px; font-size: 13px; }
  .dots { display: inline-flex; gap: 3px; }
  .dots i { width: 5px; height: 5px; border-radius: 50%; background: var(--accent); animation: bounce 1.1s ease-in-out infinite; }
  .dots i:nth-child(2) { animation-delay: 0.15s; }
  .dots i:nth-child(3) { animation-delay: 0.3s; }
  @keyframes bounce { 0%, 60%, 100% { opacity: 0.3; transform: none; } 30% { opacity: 1; transform: translateY(-3px); } }
  @keyframes blink { to { visibility: hidden; } }
</style>
