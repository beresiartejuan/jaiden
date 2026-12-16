<script lang="ts">
  // «Jaiden X.Y.Z está disponible»: a small card in a corner, never a modal. What it offers depends
  // on who updates this install (channelActions): the app itself, apt, or the user.
  import Icon from "./Icon.svelte";
  import type { Updates } from "../app/updater.svelte";
  import { APT_UPGRADE_COMMAND, LINKS, channelActions, progressText } from "../app/updates";
  import { openExternal } from "../ui/external";
  import { errMsg, showToast } from "../ui/state.svelte";

  let { updates, dirty }: { updates: Updates; dirty: boolean } = $props();

  const phase = $derived(updates.phase);
  const channel = $derived(updates.info?.channel ?? "manual");
  const actions = $derived(channelActions(channel));
  const pct = $derived(
    phase.kind === "downloading" && phase.total ? Math.min(100, (phase.downloaded / phase.total) * 100) : null,
  );

  async function copyCommand() {
    try {
      await navigator.clipboard.writeText(APT_UPGRADE_COMMAND);
      showToast("Comando copiado.", "success", 1800);
    } catch (e) {
      showToast(`No se pudo copiar: ${errMsg(e)}`, "error");
    }
  }
</script>

{#if updates.bannerOpen && updates.offered}
  <div class="upd" role="region" aria-label="Actualización de Jaiden">
    <div class="head">
      <span class="ic"><Icon name={phase.kind === "error" ? "alert" : "update"} size={18} /></span>
      <b class="ttl">
        {#if phase.kind === "ready"}Jaiden {phase.version} está listo
        {:else}Jaiden {updates.offered} está disponible{/if}
      </b>
      {#if phase.kind !== "downloading" && phase.kind !== "installing"}
        <button class="x" aria-label="Cerrar" title="Más tarde" onclick={() => updates.later()}><Icon name="x" size={14} /></button>
      {/if}
    </div>

    {#if phase.kind === "available"}
      {#if channel === "apt"}
        <p>Instalaste Jaiden desde su repositorio APT. Actualiza con:</p>
        <div class="cmd"><code>{APT_UPGRADE_COMMAND}</code><button class="btn sm" onclick={copyCommand}><Icon name="copy" size={14} />Copiar</button></div>
      {:else if channel === "manual"}
        <p>Hay una versión nueva de Jaiden. Descárgala e instálala como la actual.</p>
      {:else}
        <p>Se descarga, se comprueba su firma y se instala. Después reinicias Jaiden.</p>
      {/if}
      <div class="acts">
        {#each actions as a (a)}
          {#if a === "install"}
            <button class="btn sm primary" onclick={() => updates.install()}>Actualizar</button>
          {:else if a === "notes"}
            <button class="btn sm" onclick={() => openExternal(LINKS.novedades)}>Ver novedades</button>
          {:else if a === "download"}
            <button class="btn sm primary" onclick={() => openExternal(LINKS.releases)}>Descargar</button>
          {/if}
        {/each}
        {#if channel === "updater"}<button class="btn sm" onclick={() => updates.later()}>Más tarde</button>{/if}
      </div>
    {:else if phase.kind === "downloading"}
      <p>Descargando… <span class="num">{progressText(phase.downloaded, phase.total)}</span></p>
      <div class="bar" role="progressbar" aria-label="Descarga de la actualización" aria-valuemin="0" aria-valuemax="100" aria-valuenow={pct == null ? undefined : Math.round(pct)}>
        <i class:indet={pct == null} style={pct == null ? "" : `width: ${pct}%`}></i>
      </div>
    {:else if phase.kind === "installing"}
      <p>Comprobando la firma e instalando…</p>
      <div class="bar" role="progressbar" aria-label="Instalación de la actualización"><i class="indet"></i></div>
    {:else if phase.kind === "ready"}
      <p>La actualización se instaló. Reinicia Jaiden para usarla.</p>
      {#if dirty}<p class="hint">Tienes cambios sin guardar: antes de reiniciar podrás guardarlos.</p>{/if}
      <div class="acts">
        <button class="btn sm primary" onclick={() => updates.restartNow()}>Reiniciar ahora</button>
        <button class="btn sm" onclick={() => updates.later()}>Más tarde</button>
      </div>
    {:else if phase.kind === "error"}
      <p class="err">{phase.message}</p>
      <div class="acts">
        {#if channel === "updater"}<button class="btn sm primary" onclick={() => updates.install()}>Reintentar</button>{/if}
        <button class="btn sm" onclick={() => openExternal(LINKS.releases)}>Descargar</button>
      </div>
    {/if}
  </div>
{/if}

<style>
  .upd {
    position: fixed; left: 18px; bottom: 18px; z-index: 150; width: min(380px, calc(100vw - 36px));
    padding: 12px 12px 12px 14px; background: var(--surface-2); border: 1px solid var(--border-strong);
    border-radius: 12px; box-shadow: var(--shadow-lg); font-size: 13.5px; animation: in 220ms var(--ease);
    display: flex; flex-direction: column; gap: 8px;
  }
  .head { display: flex; align-items: center; gap: 8px; }
  .ic { color: var(--accent); display: grid; }
  .ttl { flex: 1; font-weight: 650; }
  p { margin: 0; color: var(--fg-2); }
  p.hint { color: var(--muted); font-size: 12.5px; }
  p.err { color: var(--danger); }
  .num { font-variant-numeric: tabular-nums; color: var(--muted); }
  .cmd { display: flex; align-items: center; gap: 8px; background: var(--surface); border: 1px solid var(--border); border-radius: 8px; padding: 6px 6px 6px 10px; }
  .cmd code { flex: 1; font-family: var(--font-mono); font-size: 12px; overflow-wrap: anywhere; user-select: all; }
  .acts { display: flex; flex-wrap: wrap; gap: 6px; }
  .x { background: none; border: 0; color: var(--muted); padding: 3px; border-radius: 6px; display: grid; }
  .x:hover { color: var(--fg); background: var(--surface-3); }
  .bar { height: 6px; border-radius: 999px; background: var(--surface-3); overflow: hidden; }
  .bar i { display: block; height: 100%; background: var(--accent); transition: width var(--t); }
  .bar i.indet { width: 35%; animation: slide 1.1s ease-in-out infinite; }
  @keyframes slide { from { transform: translateX(-100%); } to { transform: translateX(290%); } }
  @keyframes in { from { opacity: 0; transform: translateY(10px); } }
  @media print { .upd { display: none; } }
</style>
