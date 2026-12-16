<script lang="ts">
  // Más → Acerca de Jaiden: version, how it was installed (who updates it), links and licence.
  import Modal from "./Modal.svelte";
  import Mark from "./Mark.svelte";
  import Icon from "./Icon.svelte";
  import type { Updates } from "../app/updater.svelte";
  import { LINKS, channelDescription, issueUrl, updateTexts } from "../app/updates";
  import { openExternal } from "../ui/external";
  import { onMount } from "svelte";

  let { updates, onclose }: { updates: Updates; onclose: () => void } = $props();

  onMount(() => {
    updates.loadInfo();
  });
  const info = $derived(updates.info);
  const phase = $derived(updates.phase);
  const texts = $derived(updateTexts(info));

  const links = $derived([
    { label: "Sitio web", url: LINKS.web, icon: "globe" },
    { label: "Documentación", url: LINKS.docs, icon: "help" },
    { label: "Novedades", url: LINKS.novedades, icon: "sparkle" },
    { label: "Informar un problema", url: info ? issueUrl(info) : `${LINKS.source}/issues/new/choose`, icon: "alert" },
  ]);
</script>

<Modal title="Acerca de Jaiden" {onclose} width={460}>
  <div class="hero">
    <span class="logo"><Mark size={56} /></span>
    <div>
      <h3>Jaiden</h3>
      <p class="ver">Versión {info?.version ?? "—"}</p>
    </div>
  </div>
  <p class="desc">Cuaderno de matemáticas de escritorio: cálculo simbólico con Nerdamer, gráficos 2D y 3D, y exportación a Markdown y PDF.</p>

  <div class="row">
    <span class="k">Instalación</span>
    <span class="v">{info ? channelDescription(info) : "—"}</span>
  </div>
  <div class="row">
    <span class="k">Actualizaciones</span>
    <span class="v upd">
      {#if info?.disabled}
        <span>Desactivadas en esta instalación (<code>JAIDEN_DISABLE_UPDATES</code>).</span>
      {:else}
        <span aria-live="polite">
          {#if phase.kind === "checking"}Buscando…
          {:else if phase.kind === "upToDate"}Tienes la última versión.
          {:else if updates.offered && phase.kind === "ready"}{texts.about(updates.offered)}
          {:else if updates.offered}Jaiden {updates.offered} está disponible.
          {:else if phase.kind === "error"}{phase.message}
          {/if}
        </span>
        <button class="btn sm" disabled={updates.busy} onclick={() => updates.check()}><Icon name="update" size={14} />Buscar actualizaciones</button>
      {/if}
    </span>
  </div>

  <ul class="links">
    {#each links as l (l.label)}
      <li><button class="link" onclick={() => openExternal(l.url)}><Icon name={l.icon} size={15} />{l.label}</button></li>
    {/each}
  </ul>

  <p class="lic">
    © 2026 Juan Beresiarte. Software libre bajo la licencia
    <button class="inline" onclick={() => openExternal(LINKS.license)}>GPL-3.0-or-later</button>.
  </p>

  {#snippet footer()}
    <button class="btn primary" data-autofocus onclick={onclose}>Cerrar</button>
  {/snippet}
</Modal>

<style>
  .hero { display: flex; align-items: center; gap: 16px; padding: 6px 0 10px; }
  .logo { color: var(--fg); display: grid; }
  h3 { margin: 0; font-size: 22px; font-weight: 700; letter-spacing: -0.02em; }
  .ver { margin: 2px 0 0; color: var(--muted); font-variant-numeric: tabular-nums; }
  .desc { margin: 0 0 8px; color: var(--fg-2); font-size: 13.5px; }
  .row { display: flex; gap: 14px; padding: 9px 0; border-top: 1px solid var(--border); font-size: 13.5px; }
  .k { flex: none; width: 118px; color: var(--muted); }
  .v { flex: 1; min-width: 0; }
  .v.upd { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; }
  code { font-family: var(--font-mono); font-size: 12px; }
  .links { list-style: none; margin: 6px 0 0; padding: 10px 0 0; border-top: 1px solid var(--border); display: grid; grid-template-columns: 1fr 1fr; gap: 4px; }
  .link { display: inline-flex; align-items: center; gap: 7px; background: none; border: 0; padding: 5px 6px; border-radius: 7px; color: var(--accent); font-size: 13.5px; text-align: left; }
  .link:hover { background: var(--accent-soft); }
  .lic { margin: 12px 0 0; color: var(--muted); font-size: 12.5px; }
  .inline { background: none; border: 0; padding: 0; color: var(--accent); font: inherit; }
  .inline:hover { text-decoration: underline; }
  @media (max-width: 420px) { .links { grid-template-columns: 1fr; } .row { flex-direction: column; gap: 4px; } }
</style>
