<script lang="ts">
  import { onMount, tick } from "svelte";
  import { chat, clearChat, resolveApproval, retryLast, sendMessage, stopChat } from "../ai/chat.svelte";
  import { activeProfile, aiState, currentPermissions, notReadyReason, refreshAiConfig } from "../ai/config.svelte";
  import { TOOL_LABELS } from "../ai/tools";
  import { privacyNote } from "../ai/presets";
  import type { CodeBlockKind } from "../ai/prompt";
  import { requestFocus, ui } from "../ui/state.svelte";
  import AiMessage from "./AiMessage.svelte";
  import Icon from "./Icon.svelte";

  let {
    buildContext,
    oninsert,
    onsettings,
    onpermissions,
    onreveal,
    onclose,
  }: {
    buildContext: () => string;
    oninsert: (kind: CodeBlockKind, code: string) => void;
    onsettings: () => void;
    onpermissions: () => void;
    /** Scroll to and focus a cell by id (clicked from a tool card). */
    onreveal: (cellId: string) => void;
    onclose: () => void;
  } = $props();

  const WIDTH_KEY = "jaiden.aiPanelWidth";
  const MIN_W = 300;
  const MAX_W = 700;
  function loadWidth(): number {
    try {
      const v = Number(localStorage.getItem(WIDTH_KEY));
      if (Number.isFinite(v) && v >= MIN_W && v <= MAX_W) return v;
    } catch {
      /* sin almacenamiento */
    }
    return 400;
  }
  let width = $state(loadWidth());
  function saveWidth() {
    try {
      localStorage.setItem(WIDTH_KEY, String(Math.round(width)));
    } catch {
      /* ignorar */
    }
  }
  const clamp = (w: number) => Math.min(MAX_W, Math.max(MIN_W, w));

  function onResizeDown(e: PointerEvent) {
    e.preventDefault();
    const startX = e.clientX;
    const startW = width;
    const move = (ev: PointerEvent) => (width = clamp(startW + (startX - ev.clientX)));
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      saveWidth();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }
  function onResizeKey(e: KeyboardEvent) {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    width = clamp(width + (e.key === "ArrowLeft" ? 24 : -24));
    saveWidth();
  }

  const profile = $derived(activeProfile(aiState.config));
  const reason = $derived(aiState.loaded ? notReadyReason(profile) : "loading");
  const ready = $derived(reason === "");

  let list: HTMLDivElement | undefined = $state();
  let input: HTMLTextAreaElement | undefined = $state();
  let stick = true;

  function onScroll() {
    if (!list) return;
    stick = list.scrollHeight - list.scrollTop - list.clientHeight < 60;
  }
  $effect(() => {
    // Follow the stream unless the user scrolled up.
    void chat.messages.length;
    void chat.messages[chat.messages.length - 1]?.content;
    void chat.messages[chat.messages.length - 1]?.reasoning;
    void chat.messages[chat.messages.length - 1]?.toolCalls?.map((c) => c.status).join();
    void chat.error;
    if (stick && list) tick().then(() => list && (list.scrollTop = list.scrollHeight));
  });
  $effect(() => {
    if (input) {
      void chat.draft;
      input.style.height = "auto";
      input.style.height = Math.min(input.scrollHeight, 160) + "px";
    }
  });

  export function focusInput() {
    input?.focus();
  }

  onMount(() => {
    refreshAiConfig();
    tick().then(() => ready && input?.focus());
  });

  function submit(text = chat.draft) {
    if (!ready || chat.streaming || !text.trim()) return;
    stick = true;
    sendMessage(text, buildContext);
  }
  function onInputKey(e: KeyboardEvent) {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      submit();
    } else if (e.key === "Escape") {
      e.stopPropagation();
      requestFocus(ui.selectedId);
    }
  }

  // Compact summary of the permissions (header indicator).
  const perms = $derived(currentPermissions(aiState.config));
  const modeText = { allow: "permitido", ask: "pregunta antes", block: "bloqueado" } as const;
  const permItems = $derived([
    { icon: "eye", label: TOOL_LABELS.read_sheet, mode: perms.readSheet ? "allow" : "block" },
    { icon: "plus", label: "Insertar celdas", mode: perms.insert },
    { icon: "text", label: "Modificar y borrar celdas", mode: perms.modify },
    { icon: "play", label: TOOL_LABELS.run_cells, mode: perms.run },
    { icon: "calc", label: TOOL_LABELS.evaluate, mode: perms.evaluate },
    { icon: "globe", label: TOOL_LABELS.web_fetch, mode: perms.internet },
  ] as const);
  const permTitle = $derived("Permisos del asistente (clic para cambiarlos):\n" + permItems.map((p) => `• ${p.label}: ${modeText[p.mode]}`).join("\n"));
  const toolsOn = $derived(profile?.useTools !== false);

  const SUGGESTIONS = [
    "Explica el resultado de la celda seleccionada",
    "¿Hay errores en la hoja?",
    "Propón una celda para graficar f(x)",
  ];

  const emptyText = $derived(
    reason === "no-profile"
      ? "Conecta un modelo de IA para preguntar sobre tu hoja. Funciona con OpenRouter, OpenAI, Anthropic, Ollama y otros."
      : reason === "no-key"
        ? `El perfil «${profile?.name}» todavía no tiene una llave de API.`
        : reason === "no-model"
          ? `El perfil «${profile?.name}» no tiene un modelo elegido.`
          : "",
  );
</script>

<aside class="ai-panel" style="width:{width}px" aria-label="Asistente de IA">
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
  <div
    class="resize"
    role="separator"
    aria-orientation="vertical"
    aria-label="Ajustar ancho del asistente"
    tabindex="0"
    onpointerdown={onResizeDown}
    onkeydown={onResizeKey}
  ></div>

  <header>
    <div class="ttl">
      <span class="ic"><Icon name="sparkle" size={16} /></span>
      <div class="names">
        <b>Asistente</b>
        {#if profile}
          <button class="who" title="Abrir ajustes del asistente" onclick={onsettings}>{profile.name}{profile.model ? ` · ${profile.model}` : ""}</button>
        {:else if aiState.loaded}
          <button class="who" onclick={onsettings}>Sin configurar</button>
        {/if}
      </div>
    </div>
    <div class="hbtns">
      <button title="Limpiar conversación" aria-label="Limpiar conversación" disabled={chat.messages.length === 0 && !chat.error} onclick={clearChat}><Icon name="trash" size={15} /></button>
      <button title="Ajustes del asistente" aria-label="Ajustes del asistente" onclick={onsettings}><Icon name="settings" size={15} /></button>
      <button title="Cerrar (Ctrl+Shift+A)" aria-label="Cerrar asistente" onclick={onclose}><Icon name="x" size={15} /></button>
    </div>
  </header>

  {#if profile && ready}
    <div class="strip">
      <button class="perms" title={permTitle} aria-label="Permisos del asistente" onclick={onpermissions}>
        <Icon name="shield" size={12} />
        {#if toolsOn}
          <span class="picons">
            {#each permItems as p (p.icon)}
              <span class="pi {p.mode}"><Icon name={p.icon} size={13} /></span>
            {/each}
          </span>
        {:else}
          <span>Sin herramientas</span>
        {/if}
      </button>
      <span class="privacy" title="{privacyNote(profile.baseUrl)}. Las celdas, sus resultados y tus preguntas se envían al proveedor del perfil activo.">{privacyNote(profile.baseUrl)}</span>
    </div>
  {/if}

  {#if !ready}
    <div class="empty">
      {#if reason === "loading"}
        <span class="spinner lg delayed" role="status" aria-label="Cargando"></span>
      {:else}
        <span class="big"><Icon name="sparkle" size={26} /></span>
        <p>{emptyText}</p>
        {#if aiState.failed}<p class="muted">No se pudo leer la configuración del asistente.</p>{/if}
        <button class="cta" onclick={onsettings}>Configurar asistente</button>
        <p class="muted small">La llave se guarda en tu equipo y nunca se guarda dentro de la hoja.</p>
      {/if}
    </div>
  {:else}
    <div class="list" bind:this={list} onscroll={onScroll} role="log" aria-live="polite" aria-label="Conversación">
      {#if chat.messages.length === 0}
        <div class="hello">
          <p>
            {#if toolsOn}
              Pregúntame sobre tu hoja. Puedo leerla, explicar resultados y, con tu permiso, insertar, editar y ejecutar celdas. Cada cambio se puede deshacer con Ctrl+Z.
            {:else}
              Pregúntame sobre tu hoja. Puedo explicar resultados, buscar errores y proponer celdas; no ejecuto nada: tú decides qué insertar.
            {/if}
          </p>
          <div class="chips">
            {#each SUGGESTIONS as s (s)}
              <button class="chip" onclick={() => submit(s)}>{s}</button>
            {/each}
          </div>
        </div>
      {/if}
      {#each chat.messages as m, i (m.id)}
        {#if m.role === "user"}
          <div class="user"><div class="bubble">{m.content}</div></div>
        {:else}
          <div class="assistant">
            <AiMessage
              content={m.content}
              reasoning={m.reasoning}
              toolCalls={m.toolCalls}
              streaming={chat.streaming && i === chat.messages.length - 1}
              {oninsert}
              onrespond={resolveApproval}
              {onreveal}
            />
          </div>
        {/if}
      {/each}
      {#if chat.notice}
        <div class="notice" role="status"><span class="eic"><Icon name="info" size={16} /></span><span>{chat.notice}</span></div>
      {/if}
      {#if chat.error}
        <div class="error" role="alert">
          <span class="eic"><Icon name="alert" size={16} /></span>
          <div class="etxt">
            <span>{chat.error.message}</span>
            <button class="retry" onclick={retryLast}><Icon name="reset" size={13} />Reintentar</button>
          </div>
        </div>
      {/if}
    </div>

    <div class="composer">
      <textarea
        bind:this={input}
        bind:value={chat.draft}
        rows="1"
        placeholder="Escribe tu pregunta…  (Enter envía, Shift+Enter nueva línea)"
        aria-label="Mensaje para el asistente"
        spellcheck="true"
        onkeydown={onInputKey}
      ></textarea>
      {#if chat.streaming}
        <button class="send stop" title="Detener la respuesta" aria-label="Detener la respuesta" onclick={stopChat}><Icon name="stop" size={16} /></button>
      {:else}
        <button class="send" title="Enviar (Enter)" aria-label="Enviar" disabled={!chat.draft.trim()} onclick={() => submit()}><Icon name="send" size={16} /></button>
      {/if}
    </div>
  {/if}
</aside>

<style>
  .ai-panel { position: relative; flex: none; display: flex; flex-direction: column; min-width: 0; background: var(--surface); border-left: 1px solid var(--border-strong); height: 100%; animation: slidein 200ms var(--ease); }
  .resize { position: absolute; left: -3px; top: 0; bottom: 0; width: 7px; cursor: col-resize; z-index: 5; }
  .resize:hover, .resize:focus-visible { background: color-mix(in srgb, var(--accent) 45%, transparent); outline: none; }
  header { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 10px 10px 8px 14px; border-bottom: 1px solid var(--border); flex: none; }
  .ttl { display: flex; align-items: center; gap: 10px; min-width: 0; }
  .ic { width: 28px; height: 28px; border-radius: 8px; display: grid; place-items: center; color: var(--accent-fg); background: linear-gradient(135deg, var(--accent), var(--accent-strong)); flex: none; }
  .names { display: flex; flex-direction: column; min-width: 0; line-height: 1.25; }
  .names b { font-size: 14px; font-weight: 650; }
  .who { background: none; border: 0; padding: 0; text-align: left; color: var(--muted); font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 100%; }
  .who:hover { color: var(--accent); text-decoration: underline; }
  .hbtns { display: flex; gap: 1px; flex: none; }
  .hbtns button { background: none; border: 0; color: var(--fg-2); width: 30px; height: 30px; border-radius: 8px; display: grid; place-items: center; }
  .hbtns button:hover:not(:disabled) { background: var(--surface-3); color: var(--fg); }
  .hbtns button:disabled { opacity: 0.35; cursor: default; }
  .strip { display: flex; align-items: center; gap: 8px; padding: 4px 8px 4px 6px; border-bottom: 1px solid var(--border); background: var(--surface-2); flex: none; min-width: 0; }
  .perms { display: inline-flex; align-items: center; gap: 7px; flex: none; padding: 3px 8px; border: 0; border-radius: var(--r-sm); background: none; color: var(--muted); font-size: 11.5px; }
  .perms:hover { background: var(--surface-3); color: var(--fg); }
  .picons { display: inline-flex; gap: 5px; }
  .pi { display: grid; }
  .pi.allow { color: var(--success); }
  .pi.ask { color: var(--warning); }
  .pi.block { color: var(--muted); opacity: 0.45; }
  .notice { display: flex; gap: 8px; padding: 9px 11px; border-radius: 10px; background: var(--accent-soft); border: 1px solid color-mix(in srgb, var(--accent) 35%, transparent); font-size: 12.5px; color: var(--fg-2); }
  .notice .eic { color: var(--accent); }
  .privacy { flex: 1; min-width: 0; font-size: 11.5px; color: var(--muted); text-align: right; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .empty { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; padding: 24px; text-align: center; }
  .empty p { margin: 0; color: var(--fg-2); font-size: 13.5px; max-width: 30ch; }
  .empty .muted { color: var(--muted); }
  .empty .spinner { color: var(--accent); }
  .empty .small { font-size: 12px; }
  .big { color: var(--accent); }
  .cta { background: var(--accent); color: var(--accent-fg); border: 0; border-radius: var(--r-md); padding: 8px 16px; font-weight: 600; font-size: 13.5px; }
  .cta:hover { background: var(--accent-strong); }
  .list { flex: 1; overflow-y: auto; padding: 14px; display: flex; flex-direction: column; gap: 14px; min-height: 0; }
  .hello p { margin: 0 0 10px; color: var(--fg-2); font-size: 13px; }
  .chips { display: flex; flex-direction: column; gap: 6px; align-items: flex-start; }
  .chip { border: 1px solid var(--border-strong); background: var(--surface-2); color: var(--fg-2); border-radius: 999px; padding: 5px 12px; font-size: 12.5px; text-align: left; }
  .chip:hover { border-color: var(--accent); color: var(--fg); background: var(--accent-soft); }
  .user { display: flex; justify-content: flex-end; }
  .bubble { max-width: 88%; background: var(--accent); color: var(--accent-fg); padding: 7px 12px; border-radius: 14px 14px 4px 14px; font-size: 13.5px; line-height: 1.45; white-space: pre-wrap; overflow-wrap: anywhere; }
  .error { display: flex; gap: 8px; padding: 9px 11px; border-radius: 10px; background: var(--danger-soft); border: 1px solid color-mix(in srgb, var(--danger) 40%, transparent); font-size: 13px; }
  .eic { color: var(--danger); display: grid; padding-top: 1px; }
  .etxt { display: flex; flex-direction: column; align-items: flex-start; gap: 7px; min-width: 0; overflow-wrap: anywhere; }
  .retry { display: inline-flex; align-items: center; gap: 6px; border: 1px solid var(--border-strong); background: var(--surface); color: var(--fg); border-radius: 8px; padding: 3px 10px; font-size: 12.5px; font-weight: 550; }
  .retry:hover { background: var(--surface-3); }
  .composer { display: flex; align-items: flex-end; gap: 8px; padding: 10px 12px 12px; border-top: 1px solid var(--border); flex: none; }
  textarea { flex: 1; resize: none; background: var(--surface-2); border: 1px solid var(--border-strong); border-radius: 12px; padding: 8px 12px; font-size: 13.5px; line-height: 1.4; max-height: 160px; min-height: 36px; }
  textarea:focus { outline: none; border-color: var(--accent); }
  .send { width: 36px; height: 36px; flex: none; border-radius: 10px; border: 0; background: var(--accent); color: var(--accent-fg); display: grid; place-items: center; }
  .send:hover:not(:disabled) { background: var(--accent-strong); }
  .send:disabled { opacity: 0.4; cursor: default; }
  .send.stop { background: var(--surface-3); color: var(--fg); border: 1px solid var(--border-strong); }
  @keyframes slidein { from { opacity: 0; transform: translateX(14px); } }

  @media (max-width: 900px) {
    .ai-panel { position: fixed; top: var(--bar-h); right: 0; bottom: 0; height: auto; width: min(420px, 100vw) !important; z-index: 60; box-shadow: var(--shadow-lg); }
    .resize { display: none; }
  }
  @media print { .ai-panel { display: none !important; } }
</style>
