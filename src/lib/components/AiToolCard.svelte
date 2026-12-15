<script lang="ts">
  import type { Decision, ToolCallState } from "../ai/chat.svelte";
  import { describeCall, hostOfUrl, isToolName, TOOL_LABELS } from "../ai/tools";
  import Icon from "./Icon.svelte";

  let {
    call,
    onrespond,
    onreveal,
  }: {
    call: ToolCallState;
    onrespond: (id: string, d: Decision) => void;
    onreveal: (cellId: string) => void;
  } = $props();

  let open = $state(false);
  const known = $derived(isToolName(call.name));
  const waiting = $derived(call.status === "approval");
  const title = $derived(
    waiting || call.status === "running" ? (known ? describeCall(call.name as never, call.args) : call.name) : call.summary || (known ? describeCall(call.name as never, call.args) : call.name),
  );
  const label = $derived(known ? TOOL_LABELS[call.name as keyof typeof TOOL_LABELS] : call.name);
  const url = $derived(String(call.args.url ?? ""));
  const urlHost = $derived(hostOfUrl(url));
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const preview = $derived(call.result.length > 4000 ? call.result.slice(0, 4000) + "\n[… recortado en pantalla …]" : call.result);
  const icon = $derived(
    call.status === "done" ? "check" : call.status === "error" ? "alert" : call.status === "denied" ? "x" : call.name === "web_fetch" ? "globe" : call.name === "read_sheet" || call.name === "read_cell" ? "eye" : call.name === "run_cells" ? "play" : call.name === "evaluate" ? "calc" : "plus",
  );
</script>

<div class="card" class:waiting class:bad={call.status === "error" || call.status === "denied"} data-status={call.status}>
  <button class="head" aria-expanded={open || waiting} disabled={waiting} onclick={() => (open = !open)}>
    {#if call.status === "running"}<span class="spinner"></span>{:else}<span class="ic"><Icon name={icon} size={14} /></span>{/if}
    <span class="ttl">{title}{#if call.status === "running"}…{/if}</span>
    {#if !waiting}<span class="chev" class:open><Icon name="chevron" size={13} /></span>{/if}
  </button>

  {#if call.refs.length}
    <div class="refs">
      {#each call.refs as r (r.id)}
        <button class="ref" title="Ir a la celda {r.n}" onclick={() => onreveal(r.id)}>celda {r.n}</button>
      {/each}
    </div>
  {/if}

  {#if waiting}
    <div class="ask">
      <div class="lbl">El asistente quiere: <b>{label}</b></div>
      {#if call.name === "web_fetch"}
        <div class="host">{urlHost || "dirección no válida"}</div>
        <div class="url mono">{url}</div>
      {:else if call.name === "insert_cell"}
        <div class="small">
          Celda de {call.args.type === "markdown" ? "texto" : call.args.type === "plot" ? "gráfico" : "cálculo"}{call.args.after !== undefined ? `, después de la celda ${call.args.after}` : ", después de la celda enfocada (o al final)"}
        </div>
        <pre class="mono">{call.args.plot !== undefined ? JSON.stringify(call.args.plot, null, 2) : str(call.args.source)}</pre>
      {:else if call.name === "edit_cell"}
        <div class="small">Celda {String(call.args.n)}</div>
        <div class="ba">Antes</div>
        <pre class="mono old">{call.before ?? "(no encontrada)"}</pre>
        <div class="ba">Después</div>
        <pre class="mono new">{call.args.plot !== undefined ? JSON.stringify(call.args.plot, null, 2) : str(call.args.source)}</pre>
      {:else if call.name === "delete_cell"}
        <div class="small">Se eliminará la celda {String(call.args.n)}:</div>
        <pre class="mono old">{call.before ?? "(no encontrada)"}</pre>
      {:else if call.name === "run_cells"}
        <div class="small">
          {Array.isArray(call.args.ns) && call.args.ns.length ? `Celdas ${call.args.ns.join(", ")}` : "Toda la hoja (se reinician las variables)"}
        </div>
      {:else if call.name === "evaluate"}
        <pre class="mono">{str(call.args.expression)}</pre>
      {:else}
        <pre class="mono">{JSON.stringify(call.args, null, 2)}</pre>
      {/if}
      <div class="btns">
        <button class="primary" onclick={() => onrespond(call.id, "allow")}>Permitir</button>
        <button title="Permitir esta acción sin preguntar durante el resto de esta conversación" onclick={() => onrespond(call.id, "always")}>Permitir siempre</button>
        <button class="deny" onclick={() => onrespond(call.id, "deny")}>Rechazar</button>
      </div>
    </div>
  {:else if open}
    <div class="body">
      {#if call.name === "web_fetch"}<div class="url mono">{url}</div>{/if}
      {#if call.name === "insert_cell" || call.name === "edit_cell"}<pre class="mono">{str(call.args.source)}</pre>{/if}
      {#if call.name === "evaluate"}<pre class="mono">{str(call.args.expression)}</pre>{/if}
      {#if call.result}
        <div class="ba">Resultado</div>
        <pre class="mono res">{preview}</pre>
      {/if}
    </div>
  {/if}
</div>

<style>
  .card { margin: 8px 0; border: 1px solid var(--border-strong); border-radius: 10px; background: var(--surface-2); overflow: hidden; font-size: 12.5px; }
  .card.waiting { border-color: var(--warning); box-shadow: 0 0 0 3px color-mix(in srgb, var(--warning) 14%, transparent); }
  .card.bad { border-color: color-mix(in srgb, var(--danger) 45%, var(--border-strong)); }
  .head { display: flex; align-items: center; gap: 8px; width: 100%; padding: 6px 10px; background: none; border: 0; color: var(--fg-2); text-align: left; font-size: 12.5px; font-weight: 550; }
  .head:not(:disabled):hover { background: var(--surface-3); color: var(--fg); }
  .head:disabled { cursor: default; }
  .ic { display: grid; color: var(--accent); flex: none; }
  .bad .ic { color: var(--danger); }
  .waiting .ic { color: var(--warning); }
  .head .spinner { width: 13px; height: 13px; color: var(--accent); }
  .ttl { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .chev { display: grid; color: var(--muted); transition: transform var(--t); }
  .chev.open { transform: rotate(90deg); }
  .refs { display: flex; flex-wrap: wrap; gap: 5px; padding: 0 10px 7px; }
  .ref { border: 1px solid var(--border-strong); background: var(--surface); color: var(--accent); border-radius: 999px; padding: 1px 9px; font-size: 11.5px; font-weight: 600; }
  .ref:hover { background: var(--accent-soft); }
  .ask, .body { padding: 2px 10px 10px; display: flex; flex-direction: column; gap: 6px; }
  .lbl { color: var(--fg-2); }
  .small { color: var(--muted); font-size: 12px; }
  .host { font-size: 16px; font-weight: 700; color: var(--fg); overflow-wrap: anywhere; }
  .url { color: var(--muted); font-size: 11.5px; overflow-wrap: anywhere; }
  .ba { font-size: 11px; font-weight: 650; text-transform: uppercase; letter-spacing: 0.04em; color: var(--muted); }
  pre { margin: 0; padding: 7px 9px; background: var(--surface); border: 1px solid var(--border); border-radius: 8px; overflow: auto; max-height: 180px; font-size: 12px; line-height: 1.45; white-space: pre-wrap; overflow-wrap: anywhere; color: var(--fg); }
  pre.old { border-left: 3px solid var(--danger); }
  pre.new { border-left: 3px solid var(--success); }
  pre.res { max-height: 260px; }
  .mono { font-family: var(--font-mono); }
  .btns { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 2px; }
  .btns button { border: 1px solid var(--border-strong); background: var(--surface); color: var(--fg-2); border-radius: 8px; padding: 4px 10px; font-size: 12.5px; font-weight: 550; }
  .btns button:hover { background: var(--surface-3); color: var(--fg); }
  .btns .primary { background: var(--accent); border-color: var(--accent); color: var(--accent-fg); }
  .btns .primary:hover { background: var(--accent-strong); color: var(--accent-fg); }
  .btns .deny { color: var(--danger); }
</style>
