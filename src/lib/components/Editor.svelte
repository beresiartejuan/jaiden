<script lang="ts">
  import { onMount } from "svelte";
  import { tick } from "svelte";
  import { EditorState, EditorView, buildExtensions, staticMathHtml, type Completion, type EditorHandlers } from "../ui/editor";

  let {
    value,
    lang,
    placeholder,
    completions,
    onchange,
    onshiftenter,
    onctrlenter,
    onaltenter,
    onescape,
    onfocus,
    onblur,
    onenter,
    singleLine = false,
    label,
  }: {
    value: string;
    lang: "math" | "markdown";
    placeholder?: string;
    completions?: () => Completion[];
    onchange?: (v: string) => void;
    onshiftenter?: () => void;
    onctrlenter?: () => void;
    onaltenter?: () => void;
    onescape?: () => void;
    onfocus?: () => void;
    onblur?: () => void;
    /** Single-line editors: Enter (when no completion is open). */
    onenter?: () => void;
    /** One line only (the fields of a plot cell). */
    singleLine?: boolean;
    /** Accessible name (default "Editor de cálculo"). */
    label?: string;
  } = $props();

  let host: HTMLDivElement;
  let view: EditorView | undefined;
  // Math cells start as a static highlighted <pre>; the CodeMirror view is built on first interaction
  // (a sheet with hundreds of cells would otherwise create hundreds of views up front).
  // svelte-ignore state_referenced_locally
  let active = $state(lang !== "math");
  const staticHtml = $derived(active ? "" : staticMathHtml(value));

  function create() {
    if (view) return;
    const handlers = (): EditorHandlers => ({
      shiftEnter: onshiftenter,
      ctrlEnter: onctrlenter,
      altEnter: onaltenter,
      escape: onescape,
      change: onchange,
      focus: onfocus,
      blur: onblur,
      enter: onenter,
    });
    view = new EditorView({
      parent: host,
      state: EditorState.create({
        doc: value,
        extensions: buildExtensions({ lang, placeholder, completions, handlers, singleLine, label }),
      }),
    });
  }

  /** Text offset under a screen point inside `pre` (read before the <pre> is removed). */
  function offsetAt(pre: HTMLElement, x: number, y: number): number | null {
    let node: Node | null = null;
    let off = 0;
    // caretPositionFromPoint is the standard; older WebKit only has caretRangeFromPoint.
    const d = document as Document & {
      caretPositionFromPoint?(x: number, y: number): { offsetNode: Node; offset: number } | null;
      caretRangeFromPoint?(x: number, y: number): Range | null;
    };
    if (d.caretPositionFromPoint) {
      const c = d.caretPositionFromPoint(x, y);
      if (c) [node, off] = [c.offsetNode, c.offset];
    } else if (d.caretRangeFromPoint) {
      const r = d.caretRangeFromPoint(x, y);
      if (r) [node, off] = [r.startContainer, r.startOffset];
    }
    if (!node || !pre.contains(node)) return null;
    const r = document.createRange();
    r.setStart(pre, 0);
    r.setEnd(node, off);
    return r.toString().length;
  }

  /** Focuses the editor, creating the view if needed; `at` = screen point to put the caret on. */
  export async function focus(at?: { x: number; y: number; fallback: number | null }) {
    if (!active) {
      active = true;
      await tick(); // removes the static <pre>
    }
    create();
    if (!view) return;
    if (at) {
      const pos = view.posAtCoords({ x: at.x, y: at.y }) ?? at.fallback;
      if (pos !== null) view.dispatch({ selection: { anchor: Math.min(pos, view.state.doc.length) } });
    }
    view.focus();
  }

  onMount(() => {
    if (active) create();
    return () => view?.destroy();
  });

  $effect(() => {
    const v = value;
    if (view && v !== view.state.doc.toString()) {
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: v } });
    }
  });
</script>

<div class="editor" bind:this={host}>
  {#if !active}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions, a11y_no_noninteractive_element_to_interactive_role -->
    <pre
      class="cm-static"
      tabindex="0"
      role="textbox"
      aria-label={label ?? "Editor de cálculo"}
      onmousedown={(e) => {
        e.preventDefault();
        focus({ x: e.clientX, y: e.clientY, fallback: offsetAt(e.currentTarget, e.clientX, e.clientY) });
      }}
      onfocus={() => focus()}
    >{#if value}{@html staticHtml}{:else}<span class="ph">{placeholder ?? ""}</span>{/if}</pre>
  {/if}
</div>

<style>
  .editor { min-width: 0; }
  .cm-static {
    margin: 0; padding: 10px 14px; font-family: var(--font-mono); font-size: 13.5px; line-height: 1.65; color: var(--fg);
    white-space: pre; overflow: auto; outline: none; cursor: text; min-height: calc(1.65em + 20px);
  }
  .cm-static .ph { color: var(--muted); opacity: 0.7; }
  .cm-static :global(.tk-num) { color: var(--syn-num); }
  .cm-static :global(.tk-fn) { color: var(--syn-fn); }
  .cm-static :global(.tk-kw) { color: var(--syn-kw); font-weight: 600; }
  .cm-static :global(.tk-def) { color: var(--syn-def); font-weight: 600; }
  .cm-static :global(.tk-op) { color: var(--syn-op); }
  .cm-static :global(.tk-const) { color: var(--syn-const); }
  .cm-static :global(.tk-cmt) { color: var(--syn-cmt); font-style: italic; }
  @media print { .cm-static { display: none; } }
</style>
