<script lang="ts">
  import type { Snippet } from "svelte";
  import { tick } from "svelte";

  /**
   * Dropdown menu button. Keyboard: Enter/Space/ArrowDown open it on the first item, ArrowUp on the
   * last; arrows/Home/End move, Escape closes and returns focus to the button, Tab closes.
   * Items are buttons with class "menu-item" and role="menuitem"; `children` gets `close`.
   */
  let {
    label,
    title = label,
    align = "left",
    triggerClass = "",
    pressed = false,
    trigger,
    children,
  }: {
    label: string;
    title?: string;
    align?: "left" | "right";
    triggerClass?: string;
    pressed?: boolean;
    trigger: Snippet;
    children: Snippet<[() => void]>;
  } = $props();

  let open = $state(false);
  let btn: HTMLButtonElement;
  let pop = $state<HTMLDivElement>();
  let root: HTMLSpanElement;
  /** Where the button was when the menu was placed (to tell a real scroll from a stale event). */
  let anchor: { top: number; left: number } | null = null;

  const items = () => [...(pop?.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)') ?? [])];

  /** Popups live in <body> (see `portal`): cells clip their content and the bar is a containing block. */
  function portal(node: HTMLElement) {
    document.body.appendChild(node);
    return { destroy: () => node.remove() };
  }
  function place() {
    if (!pop || !btn) return;
    const r = btn.getBoundingClientRect();
    anchor = { top: r.top, left: r.left };
    const m = pop.getBoundingClientRect();
    let left = align === "left" ? r.left : r.right - m.width;
    left = Math.max(8, Math.min(left, window.innerWidth - m.width - 8));
    let top = r.bottom + 6;
    if (top + m.height > window.innerHeight - 8 && r.top - m.height - 6 > 8) top = r.top - m.height - 6;
    pop.style.left = `${left}px`;
    pop.style.top = `${Math.max(8, top)}px`;
  }

  async function show(at: "first" | "last" = "first") {
    open = true;
    await tick();
    place();
    const list = items();
    (at === "first" ? list[0] : list[list.length - 1])?.focus();
  }
  function close(refocus = false) {
    if (!open) return;
    open = false;
    if (refocus) btn?.focus();
  }

  function onTriggerKey(e: KeyboardEvent) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      show(e.key === "ArrowDown" ? "first" : "last");
    }
  }
  function onMenuKey(e: KeyboardEvent) {
    const list = items();
    const i = list.indexOf(document.activeElement as HTMLElement);
    const go = (j: number) => {
      e.preventDefault();
      list[(j + list.length) % list.length]?.focus();
    };
    if (e.key === "ArrowDown") go(i + 1);
    else if (e.key === "ArrowUp") go(i < 0 ? -1 : i - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(-1);
    else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close(true);
    } else if (e.key === "Tab") close();
  }
  /**
   * A scroll closes the menu only if it moved the button. Scroll events are dispatched on the next
   * frame, so the event of a scroll that ended just before the click that opened the menu (a quick
   * wheel + click, or an automated click that scrolls the button into view) arrives after it, and
   * scrolls of unrelated elements (an editor, a wide output) fire too: those must not close it.
   */
  function onScroll(e: Event) {
    if (!open || pop?.contains(e.target as Node)) return;
    const r = btn?.getBoundingClientRect();
    if (r && anchor && Math.abs(r.top - anchor.top) < 1 && Math.abs(r.left - anchor.left) < 1) return;
    close();
  }

  function onWindowDown(e: MouseEvent) {
    const t = e.target as Node;
    if (open && !root.contains(t) && !pop?.contains(t)) close();
  }
</script>

<svelte:window onmousedown={onWindowDown} onresize={() => close()} onscrollcapture={onScroll} />

<span class="anchor" bind:this={root}>
  <button
    bind:this={btn}
    class={triggerClass}
    class:on={open || pressed}
    {title}
    aria-label={label}
    aria-haspopup="menu"
    aria-expanded={open}
    onclick={() => (open ? close() : show())}
    onkeydown={onTriggerKey}
  >
    {@render trigger()}
  </button>
  {#if open}
    <!-- svelte-ignore a11y_interactive_supports_focus -->
    <div class="menu pop" role="menu" aria-label={label} bind:this={pop} use:portal onkeydown={onMenuKey}>
      {@render children(() => close(true))}
    </div>
  {/if}
</span>

<style>
  .anchor { position: relative; display: inline-flex; }
  .pop { position: fixed; top: 0; left: 0; z-index: 120; }
</style>
