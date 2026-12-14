<script lang="ts">
  import { tick } from "svelte";
  import Editor from "./Editor.svelte";
  import { renderMarkdown } from "../ui/markdown";
  import { ui } from "../ui/state.svelte";

  let {
    id,
    source,
    onchange,
    onnext,
  }: { id: string; source: string; onchange: (v: string) => void; onnext: () => void } = $props();

  // svelte-ignore state_referenced_locally
  let editing = $state(source === "");
  let editor = $state<ReturnType<typeof Editor>>();
  let view: HTMLDivElement | undefined = $state();
  const showEditor = $derived(editing && !ui.printing);
  const html = $derived(showEditor ? "" : renderMarkdown(source));

  async function edit() {
    editing = true;
    await tick();
    editor?.focus();
  }

  async function finish(next: boolean) {
    editing = false;
    await tick();
    if (next) onnext();
    else view?.focus();
  }

  $effect(() => {
    void ui.focusTick;
    if (ui.focusId !== id) return;
    if (editing) editor?.focus();
    else view?.focus();
  });

  async function onlink(e: MouseEvent) {
    const a = (e.target as HTMLElement).closest("a");
    if (!a) return;
    e.preventDefault();
    const href = a.getAttribute("href");
    if (href && /^https?:/.test(href)) {
      try {
        const { openUrl } = await import("@tauri-apps/plugin-opener");
        await openUrl(href);
      } catch {
        window.open(href, "_blank");
      }
    }
  }
</script>

{#if showEditor}
  <div class="edit">
    <Editor
      bind:this={editor}
      lang="markdown"
      value={source}
      placeholder="Escribe Markdown… usa $x^2$ para matemáticas"
      {onchange}
      onescape={() => finish(false)}
      onshiftenter={() => finish(true)}
      onctrlenter={() => finish(false)}
    />
  </div>
{:else}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
  <div
    class="md"
    class:empty={source.trim() === ""}
    bind:this={view}
    tabindex="0"
    role="article"
    ondblclick={edit}
    onclick={onlink}
    onkeydown={(e) => {
      if (e.key === "Enter" && e.target === view) {
        e.preventDefault();
        edit();
      }
    }}
  >
    {#if source.trim() === ""}
      <span class="ph">Texto vacío: doble clic o Enter para escribir</span>
    {:else}
      {@html html}
    {/if}
  </div>
{/if}

<style>
  .edit { background: var(--surface-2); border-radius: 0 var(--radius) var(--radius) 0; }
  .md { padding: 12px 22px; outline: none; min-height: 44px; overflow-wrap: anywhere; }
  .ph { color: var(--muted); font-style: italic; }
  .md > :global(:first-child) { margin-top: 0; }
  .md > :global(:last-child) { margin-bottom: 0; }
  .md :global(h1), .md :global(h2), .md :global(h3), .md :global(h4) { line-height: 1.25; letter-spacing: -0.02em; margin: 1.1em 0 0.45em; font-weight: 700; }
  .md :global(h1) { font-size: 1.85em; }
  .md :global(h2) { font-size: 1.4em; }
  .md :global(h3) { font-size: 1.15em; }
  .md :global(p) { margin: 0.6em 0; color: var(--fg-2); }
  .md :global(strong) { color: var(--fg); }
  .md :global(a) { color: var(--accent); text-decoration: none; border-bottom: 1px solid color-mix(in srgb, var(--accent) 40%, transparent); }
  .md :global(code) { font-family: var(--font-mono); font-size: 0.86em; background: var(--surface-3); padding: 1px 6px; border-radius: 6px; color: var(--fg); }
  .md :global(pre) { background: var(--surface-2); border: 1px solid var(--border); padding: 12px 14px; border-radius: 10px; overflow-x: auto; }
  .md :global(pre code) { background: none; padding: 0; }
  .md :global(blockquote) { margin: 0.8em 0; padding: 2px 14px; border-left: 3px solid var(--accent); color: var(--muted); }
  .md :global(ul), .md :global(ol) { color: var(--fg-2); padding-left: 1.5em; margin: 0.5em 0; }
  .md :global(li) { margin: 0.2em 0; }
  .md :global(table) { border-collapse: collapse; margin: 0.8em 0; }
  .md :global(th), .md :global(td) { border: 1px solid var(--border-strong); padding: 5px 12px; }
  .md :global(th) { background: var(--surface-2); }
  .md :global(hr) { border: 0; border-top: 1px solid var(--border); margin: 1.2em 0; }
  .md :global(kbd) { font-family: var(--font-mono); font-size: 0.82em; background: var(--surface-3); border: 1px solid var(--border-strong); border-bottom-width: 2px; border-radius: 5px; padding: 0 5px; }
  .md :global(.katex-display) { margin: 0.8em 0; overflow-x: auto; overflow-y: hidden; }
</style>
