<script lang="ts">
  import { onMount } from "svelte";
  import { EditorState, EditorView, buildExtensions, type Completion, type EditorHandlers } from "../ui/editor";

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
  } = $props();

  let host: HTMLDivElement;
  let view: EditorView | undefined;

  export function focus() {
    view?.focus();
  }

  onMount(() => {
    const handlers = (): EditorHandlers => ({
      shiftEnter: onshiftenter,
      ctrlEnter: onctrlenter,
      altEnter: onaltenter,
      escape: onescape,
      change: onchange,
      focus: onfocus,
      blur: onblur,
    });
    view = new EditorView({
      parent: host,
      state: EditorState.create({
        doc: value,
        extensions: buildExtensions({ lang, placeholder, completions, handlers }),
      }),
    });
    return () => view?.destroy();
  });

  $effect(() => {
    const v = value;
    if (view && v !== view.state.doc.toString()) {
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: v } });
    }
  });
</script>

<div class="editor" bind:this={host}></div>

<style>
  .editor { min-width: 0; }
</style>
