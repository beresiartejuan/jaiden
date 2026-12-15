<script lang="ts">
  import Modal from "./Modal.svelte";
  import Icon from "./Icon.svelte";
  import { GUIDE_URL, filterCheatsheet } from "../cheatsheet";
  import { showToast, errMsg } from "../ui/state.svelte";
  import { openExternal } from "../ui/external";

  let { onclose }: { onclose: () => void } = $props();

  let query = $state("");
  const sections = $derived(filterCheatsheet(query));

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      showToast("Copiado", "success", 1800);
    } catch (e) {
      showToast(`No se pudo copiar: ${errMsg(e)}`, "error");
    }
  }

  async function openGuide(e: MouseEvent) {
    e.preventDefault();
    await openExternal(GUIDE_URL);
  }
</script>

<Modal title="Chuleta de funciones" {onclose} width={760}>
  <div class="search">
    <input type="search" data-autofocus bind:value={query} placeholder="Buscar: derivada, matriz, log…" aria-label="Buscar en la chuleta" spellcheck="false" autocomplete="off" />
  </div>

  {#each sections as s (s.title)}
    <section>
      <h3>{s.title}</h3>
      <div class="tablewrap">
        <table>
          <thead>
            <tr><th>Función</th><th>Ejemplo</th><th>Qué hace</th></tr>
          </thead>
          <tbody>
            {#each s.rows as r (r.example)}
              <tr>
                <td class="fn">{r.fn}</td>
                <td>
                  <button class="ex" title="Copiar: {r.example}" aria-label="Copiar {r.example}" onclick={() => copy(r.example)}>
                    <code>{r.example}</code>
                    <Icon name="copy" size={13} />
                  </button>
                </td>
                <td class="desc">{r.desc}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      {#if s.note}<p class="note">{s.note}</p>{/if}
    </section>
  {:else}
    <p class="empty">Ninguna función coincide con «{query}».</p>
  {/each}

  {#snippet footer()}
    <a class="guide" href={GUIDE_URL} onclick={openGuide}>Ver la guía completa</a>
  {/snippet}
</Modal>

<style>
  .search { position: sticky; top: -14px; margin-top: -14px; z-index: 1; background: var(--surface); padding: 14px 0 10px; }
  .search input {
    width: 100%; box-sizing: border-box; padding: 9px 12px; border-radius: 10px;
    border: 1px solid var(--border-strong); background: var(--surface-2); color: var(--fg); font: inherit; font-size: 14px;
  }
  .search input:focus { outline: none; border-color: var(--accent); }
  section { margin-top: 14px; }
  h3 { margin: 0 0 6px; font-size: 11.5px; font-weight: 650; text-transform: uppercase; letter-spacing: 0.05em; color: var(--muted); }
  .tablewrap { overflow-x: auto; border: 1px solid var(--border); border-radius: 10px; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { text-align: left; padding: 7px 10px; border-bottom: 1px solid var(--border); vertical-align: middle; }
  tbody tr:last-child td { border-bottom: 0; }
  th { font-size: 11.5px; font-weight: 600; color: var(--muted); background: var(--surface-2); white-space: nowrap; }
  .fn { white-space: nowrap; font-weight: 600; color: var(--fg-2); }
  .desc { color: var(--fg-2); min-width: 180px; }
  .ex {
    display: inline-flex; align-items: center; gap: 6px; max-width: 100%; text-align: left;
    padding: 3px 7px; border-radius: 6px; border: 1px solid var(--border); background: var(--surface-2);
    color: var(--fg); cursor: pointer; font: inherit;
  }
  .ex code { font-family: var(--font-mono); font-size: 12.5px; overflow-wrap: anywhere; }
  .ex :global(svg) { flex: none; opacity: 0.45; }
  .ex:hover, .ex:focus-visible { border-color: var(--accent); color: var(--accent); outline: none; }
  .ex:hover :global(svg) { opacity: 1; }
  .note { margin: 6px 2px 0; font-size: 12.5px; color: var(--muted); }
  .empty { margin: 24px 0; text-align: center; color: var(--muted); font-size: 14px; }
  .guide { color: var(--accent); font-weight: 600; font-size: 13.5px; text-decoration: none; }
  .guide:hover { text-decoration: underline; }
</style>
