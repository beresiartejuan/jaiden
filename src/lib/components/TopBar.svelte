<script lang="ts">
  import Icon from "./Icon.svelte";
  let {
    title = $bindable(),
    dirty,
    theme,
    running,
    ontitle,
    onnew,
    onopen,
    onsave,
    onsaveas,
    onexport,
    onexportpdf,
    onrunall,
    onstop,
    onsettings,
    ontheme,
    onai,
    aiOpen = false,
  }: {
    title: string;
    dirty: boolean;
    theme: "dark" | "light";
    running: boolean;
    ontitle: () => void;
    onnew: () => void;
    onopen: () => void;
    onsave: () => void;
    onsaveas: () => void;
    onexport: () => void;
    onexportpdf: () => void;
    onrunall: () => void;
    /** Stop the computation in progress (shown instead of "Ejecutar todo" while running). */
    onstop?: () => void;
    onsettings: () => void;
    ontheme: () => void;
    onai: () => void;
    aiOpen?: boolean;
  } = $props();

  // Swap "Ejecutar todo" for "Detener" only if the run lasts a moment (no flicker on quick runs).
  let showStop = $state(false);
  $effect(() => {
    if (!running) {
      showStop = false;
      return;
    }
    const t = setTimeout(() => (showStop = true), 400);
    return () => clearTimeout(t);
  });
</script>

<header class="bar">
  <div class="brand">
    <span class="mark"><Icon name="mark" size={18} /></span>
    <input
      class="title"
      bind:value={title}
      oninput={ontitle}
      placeholder="Sin título"
      spellcheck="false"
      aria-label="Título de la hoja"
      onkeydown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
    />
    <span class="dot" class:on={dirty} title="Cambios sin guardar"></span>
  </div>
  <div class="actions">
    <button title="Nuevo (Ctrl+N)" aria-label="Nuevo" onclick={onnew}><Icon name="new" /></button>
    <button title="Abrir (Ctrl+O)" aria-label="Abrir" onclick={onopen}><Icon name="open" /></button>
    <button title="Guardar (Ctrl+S)" aria-label="Guardar" onclick={onsave}><Icon name="save" /></button>
    <button title="Guardar como (Ctrl+Shift+S)" aria-label="Guardar como" onclick={onsaveas}><Icon name="saveas" /></button>
    <button title="Exportar Markdown" aria-label="Exportar Markdown" onclick={onexport}><Icon name="export" /></button>
    <button title="Exportar PDF (Ctrl+P)" aria-label="Exportar PDF" onclick={onexportpdf}><Icon name="pdf" /></button>
    <span class="sep"></span>
    {#if showStop && onstop}
      <button class="primary stop" title="Detener el cálculo" onclick={onstop}>
        <Icon name="stop" size={16} /><span>Detener</span>
      </button>
    {:else}
      <button class="primary" title="Ejecutar todo (Ctrl+Shift+Enter)" onclick={onrunall} disabled={running}>
        <Icon name="playall" size={16} /><span>Ejecutar todo</span>
      </button>
    {/if}
    <span class="sep"></span>
    <button class:on={aiOpen} title="Asistente (Ctrl+Shift+A)" aria-label="Asistente" aria-pressed={aiOpen} onclick={onai}><Icon name="sparkle" /></button>
    <button title="Ajustes" aria-label="Ajustes" onclick={onsettings}><Icon name="settings" /></button>
    <button title={theme === "dark" ? "Tema claro" : "Tema oscuro"} aria-label="Cambiar tema" onclick={ontheme}>
      <Icon name={theme === "dark" ? "sun" : "moon"} />
    </button>
  </div>
</header>

<style>
  .bar { display: flex; align-items: center; justify-content: space-between; gap: 16px; height: 52px; padding: 0 16px; flex: none; background: var(--bg-bar); backdrop-filter: blur(12px); border-bottom: 1px solid var(--border); z-index: 10; }
  .brand { display: flex; align-items: center; gap: 10px; min-width: 0; }
  .mark { width: 30px; height: 30px; border-radius: 9px; display: grid; place-items: center; color: var(--accent-fg); background: linear-gradient(135deg, var(--accent), var(--accent-strong)); box-shadow: 0 2px 10px color-mix(in srgb, var(--accent) 40%, transparent); flex: none; }
  .title { background: transparent; border: 1px solid transparent; border-radius: 8px; padding: 4px 8px; font-size: 15px; font-weight: 600; letter-spacing: -0.01em; min-width: 80px; width: clamp(120px, 28vw, 340px); transition: background var(--t), border-color var(--t); }
  .title:hover { background: var(--surface); }
  .title:focus { outline: none; background: var(--surface); border-color: var(--accent); }
  .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--accent); opacity: 0; transform: scale(0.4); transition: all var(--t); flex: none; }
  .dot.on { opacity: 1; transform: none; }
  .actions { display: flex; align-items: center; gap: 2px; }
  .sep { width: 1px; height: 20px; background: var(--border-strong); margin: 0 6px; }
  button { background: none; border: 0; color: var(--fg-2); height: 34px; min-width: 34px; border-radius: 9px; display: inline-flex; align-items: center; justify-content: center; gap: 7px; transition: background var(--t), color var(--t); }
  button:hover:not(:disabled) { background: var(--surface-3); color: var(--fg); }
  button.on { background: var(--accent-soft); color: var(--accent); }
  .primary { background: var(--accent); color: var(--accent-fg); padding: 0 14px; font-weight: 600; font-size: 13.5px; }
  .primary:hover:not(:disabled) { background: var(--accent-strong); color: var(--accent-fg); }
  .primary:disabled { opacity: 0.6; cursor: progress; }
  .primary.stop, .primary.stop:hover:not(:disabled) { background: var(--danger); color: #fff; }
  @media (max-width: 860px) { .primary span { display: none; } .primary { padding: 0; } }
</style>
