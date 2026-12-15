<script lang="ts">
  import { onMount, tick } from "svelte";
  import { open } from "@tauri-apps/plugin-dialog";
  import { revealItemInDir } from "@tauri-apps/plugin-opener";
  import Icon from "./Icon.svelte";
  import Modal from "./Modal.svelte";
  import SheetCard from "./SheetCard.svelte";
  import GroupDialog from "./GroupDialog.svelte";
  import { appConfig, commitLibrary, currentLibrary } from "../appConfig.svelte";
  import { forgetPreview, previews } from "../home/previews.svelte";
  import {
    GROUP_COLORS, addToGroup, baseName, createGroup, deleteGroup, filterPaths, newGroupId,
    relocate, removeFromGroup, removeRecent, renameGroup, setGroupColor, toggleGroupCollapsed, togglePinned,
    type GroupColor, type Library,
  } from "../home/library";
  import { errMsg, showToast } from "../ui/state.svelte";

  let {
    returnTitle = null,
    returnDirty = false,
    onreturn,
    onnew,
    onopen,
    onopenpath,
    onwelcome,
  }: {
    /** Title of the sheet kept in memory (null = nothing to go back to). */
    returnTitle?: string | null;
    returnDirty?: boolean;
    onreturn: () => void;
    onnew: () => void;
    onopen: () => void;
    /** Opens a sheet through the unsaved-changes flow of the app. */
    onopenpath: (path: string) => void;
    onwelcome: () => void;
  } = $props();

  let query = $state("");
  let home = $state<string | null>(null);

  onMount(() => {
    import("@tauri-apps/api/path").then((m) => m.homeDir()).then((h) => (home = h)).catch(() => {});
  });

  // ---------- derived lists ----------
  const titles = $derived(Object.fromEntries(Object.entries(previews).map(([p, v]) => [p, v?.title ?? undefined])));
  const searching = $derived(query.trim().length > 0);
  const pinnedList = $derived(filterPaths(appConfig.pinned, query, titles));
  const recentList = $derived(filterPaths(appConfig.recentFiles.filter((p) => !appConfig.pinned.includes(p)), query, titles));
  const blocks = $derived.by(() => {
    const words = query.trim();
    return appConfig.groups
      .map((g) => {
        const nameHit = words && filterPaths([g.name], words).length > 0;
        return { g, files: !words || nameHit ? g.files : filterPaths(g.files, query, titles) };
      })
      .filter((b) => !words || b.files.length > 0);
  });
  const nothingToShow = $derived(searching && !pinnedList.length && !recentList.length && !blocks.length);
  const noLibrary = $derived(!appConfig.recentFiles.length && !appConfig.pinned.length);

  // ---------- library changes ----------
  function apply(fn: (l: Library) => Library) {
    commitLibrary(fn(currentLibrary())).catch((e) => showToast(errMsg(e), "error"));
  }

  async function locate(old: string) {
    try {
      const sel = await open({
        title: `Buscar «${baseName(old)}»`,
        multiple: false,
        filters: [{ name: "Hojas Jaiden", extensions: ["jaiden", "md", "markdown"] }],
      });
      if (!sel || typeof sel !== "string") return;
      apply((l) => relocate(l, old, sel));
      forgetPreview(old);
      showToast(`«${baseName(sel)}» actualizada en recientes, fijadas y grupos.`, "success", 3000);
    } catch (e) {
      showToast(errMsg(e), "error");
    }
  }

  function removeCard(path: string, groupId: string | null) {
    if (groupId) apply((l) => removeFromGroup(l, groupId, path));
    else apply((l) => ({ ...removeRecent(l, path), pinned: l.pinned.filter((p) => p !== path) }));
  }

  async function reveal(path: string) {
    try {
      await revealItemInDir(path);
    } catch (e) {
      showToast(errMsg(e), "error");
    }
  }

  // ---------- menus ----------
  type Menu =
    | { kind: "card"; path: string; groupId: string | null; x: number; y: number; view: "main" | "groups"; opener: HTMLElement }
    | { kind: "group"; id: string; x: number; y: number; opener: HTMLElement };
  let menu = $state<Menu | null>(null);
  let menuEl = $state<HTMLElement | null>(null);

  function openCardMenu(path: string, groupId: string | null, x: number, y: number, opener: HTMLElement) {
    menu = { kind: "card", path, groupId, x, y, view: "main", opener };
  }
  function closeMenu(restoreFocus = false) {
    const o = menu?.opener;
    menu = null;
    if (restoreFocus) o?.focus?.();
  }

  // Keep the menu inside the window and focus its first item whenever its content changes.
  $effect(() => {
    if (!menu || !menuEl) return;
    void (menu.kind === "card" ? menu.view : "g");
    const el = menuEl;
    const m = menu;
    tick().then(() => {
      const r = el.getBoundingClientRect();
      el.style.left = `${Math.max(8, Math.min(m.x - (m.kind === "group" || m.opener.classList.contains("more") ? r.width : 0), window.innerWidth - r.width - 8))}px`;
      el.style.top = `${Math.max(8, Math.min(m.y, window.innerHeight - r.height - 8))}px`;
      (el.querySelector('[role="menuitem"]') as HTMLElement | null)?.focus();
    });
  });

  function menuKey(e: KeyboardEvent) {
    const items = [...(menuEl?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
    const i = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      closeMenu(true);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      items[(i + 1) % items.length]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      items[(i - 1 + items.length) % items.length]?.focus();
    } else if (e.key === "Tab") {
      closeMenu();
    }
  }
  function windowDown(e: MouseEvent) {
    if (menu && !(e.target as HTMLElement).closest(".ctx")) menu = null;
  }

  // ---------- dialogs ----------
  type Dialog =
    | { kind: "new"; addPath: string | null }
    | { kind: "edit"; id: string }
    | { kind: "delete"; id: string };
  let dialog = $state<Dialog | null>(null);

  const editing = $derived.by(() => {
    const d = dialog;
    return d && d.kind !== "new" ? appConfig.groups.find((g) => g.id === d.id) : undefined;
  });

  // ---------- drag and drop ----------
  const DND = "application/x-jaiden-sheet";
  let dragOver = $state<string | null>(null);
  function dragStart(e: DragEvent, path: string) {
    e.dataTransfer?.setData(DND, path);
    e.dataTransfer?.setData("text/plain", path);
    if (e.dataTransfer) e.dataTransfer.effectAllowed = "copy";
  }
  function dragOverGroup(e: DragEvent, id: string) {
    if (!e.dataTransfer?.types.includes(DND)) return;
    e.preventDefault();
    dragOver = id;
  }
  function dropOnGroup(e: DragEvent, id: string) {
    const path = e.dataTransfer?.getData(DND);
    dragOver = null;
    if (!path) return;
    e.preventDefault();
    apply((l) => addToGroup(l, id, path));
  }

  function searchKey(e: KeyboardEvent) {
    if (e.key === "Escape" && query) {
      e.stopPropagation();
      query = "";
    }
  }
</script>

<svelte:window onmousedown={windowDown} onresize={() => (menu = null)} />

<main class="home" onscrollcapture={() => (menu = null)}>
  <div class="wrap">
    <header class="head">
      <div class="titles">
        <h1>Inicio</h1>
        <p>Tus hojas recientes y tus grupos.</p>
      </div>
      <div class="acts">
        {#if returnTitle !== null}
          <button class="btn back" onclick={onreturn} title="Volver a la hoja abierta (Ctrl+Shift+H)">
            <Icon name="undo" size={15} /><span class="clip">Volver a «{returnTitle || "Sin título"}»{returnDirty ? " •" : ""}</span>
          </button>
        {/if}
        <button class="btn primary" onclick={onnew}><Icon name="new" size={16} /><span>Nueva hoja</span></button>
        <button class="btn" onclick={onopen}><Icon name="open" size={16} /><span>Abrir…</span></button>
      </div>
    </header>

    <label class="search">
      <Icon name="search" size={16} />
      <input type="search" bind:value={query} onkeydown={searchKey} placeholder="Buscar por nombre o carpeta" aria-label="Buscar hojas" spellcheck="false" autocomplete="off" />
    </label>

    {#snippet card(path: string, gid: string | null)}
      <SheetCard
        {path}
        {home}
        pinned={appConfig.pinned.includes(path)}
        onopen={() => onopenpath(path)}
        onmenu={(x, y, opener) => openCardMenu(path, gid, x, y, opener)}
        onlocate={() => locate(path)}
        onremove={() => removeCard(path, gid)}
        ondragstart={(e) => dragStart(e, path)}
      />
    {/snippet}

    {#if pinnedList.length > 0}
      <section aria-labelledby="h-pin">
        <h2 id="h-pin">Fijadas</h2>
        <div class="grid">
          {#each pinnedList as p (p)}{@render card(p, null)}{/each}
        </div>
      </section>
    {/if}

    <section aria-labelledby="h-rec">
      <h2 id="h-rec">Recientes</h2>
      {#if noLibrary && !searching}
        <div class="empty">
          <div class="art"><Icon name="home" size={30} /></div>
          <h3>Aún no hay hojas recientes</h3>
          <p>Empieza una hoja nueva, abre una que ya tengas o echa un vistazo a la hoja de bienvenida.</p>
          <div class="acts">
            <button class="btn primary" onclick={onnew}><Icon name="new" size={16} /><span>Nueva hoja</span></button>
            <button class="btn" onclick={onopen}><Icon name="open" size={16} /><span>Abrir…</span></button>
            <button class="btn" onclick={onwelcome}><span>Hoja de bienvenida</span></button>
          </div>
        </div>
      {:else if recentList.length > 0}
        <div class="grid">
          {#each recentList as p (p)}{@render card(p, null)}{/each}
        </div>
      {:else if !searching}
        <p class="hint">Todas tus hojas recientes están fijadas.</p>
      {/if}
    </section>

    <section aria-labelledby="h-grp">
      <div class="sec-head">
        <h2 id="h-grp">Grupos</h2>
        <button class="btn small" onclick={() => (dialog = { kind: "new", addPath: null })}><Icon name="plus" size={14} /><span>Nuevo grupo</span></button>
      </div>
      {#if appConfig.groups.length === 0}
        <p class="hint">Los grupos te sirven para reunir hojas de distintas carpetas, por ejemplo por asignatura o proyecto. Los archivos no se mueven de su sitio. Usa «Añadir a grupo» en el menú de una hoja o arrástrala hasta un grupo.</p>
      {/if}
      {#each blocks as { g, files } (g.id)}
        {@const open_ = searching || !g.collapsed}
        <div class="group" class:over={dragOver === g.id} style="--gc: var(--g-{g.color ?? 'gray'})">
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <div class="ghead" ondragover={(e) => dragOverGroup(e, g.id)} ondragleave={() => dragOver === g.id && (dragOver = null)} ondrop={(e) => dropOnGroup(e, g.id)}>
            <button class="gtoggle" aria-expanded={open_} disabled={searching} onclick={() => apply((l) => toggleGroupCollapsed(l, g.id))}>
              <span class="chev" class:open={open_}><Icon name="chevron" size={14} /></span>
              <span class="gdot"></span>
              <span class="gname">{g.name}</span>
              <span class="gcount">{g.files.length}</span>
            </button>
            <button class="gmore" aria-label="Acciones del grupo {g.name}" aria-haspopup="menu" onclick={(e) => {
              const b = e.currentTarget as HTMLElement;
              const r = b.getBoundingClientRect();
              menu = { kind: "group", id: g.id, x: r.right, y: r.bottom + 4, opener: b };
            }}><Icon name="dots" size={16} /></button>
          </div>
          {#if open_}
            {#if files.length > 0}
              <div class="grid">
                {#each files as p (p)}{@render card(p, g.id)}{/each}
              </div>
            {:else}
              <p class="hint">Grupo vacío. Arrastra hojas hasta aquí o usa «Añadir a grupo».</p>
            {/if}
          {/if}
        </div>
      {/each}
    </section>

    {#if nothingToShow}
      <p class="none">Ninguna hoja coincide con «{query.trim()}».</p>
    {/if}
  </div>
</main>

{#if menu}
  {@const m = menu}
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <div class="ctx" role="menu" bind:this={menuEl} style="left:{m.x}px; top:{m.y}px" tabindex="-1" onkeydown={menuKey}>
    {#if m.kind === "card"}
      {@const lib = currentLibrary()}
      {@const gone = previews[m.path]?.exists === false}
      {#if m.view === "main"}
        {#if gone}
          <button role="menuitem" onclick={() => { closeMenu(); locate(m.path); }}>Buscar…</button>
        {:else}
          <button role="menuitem" onclick={() => { closeMenu(); onopenpath(m.path); }}>Abrir</button>
        {/if}
        <button role="menuitem" onclick={() => { closeMenu(); apply((l) => togglePinned(l, m.path)); }}>{lib.pinned.includes(m.path) ? "Desfijar" : "Fijar"}</button>
        <button role="menuitem" aria-haspopup="menu" onclick={() => { if (menu?.kind === "card") menu.view = "groups"; }}>
          <span>Añadir a grupo</span><Icon name="chevron" size={14} />
        </button>
        {#if m.groupId}
          <button role="menuitem" onclick={() => { closeMenu(); removeCard(m.path, m.groupId); }}>Quitar de este grupo</button>
        {/if}
        {#if lib.recentFiles.includes(m.path)}
          <button role="menuitem" onclick={() => { closeMenu(); apply((l) => removeRecent(l, m.path)); }}>Quitar de recientes</button>
        {/if}
        {#if !gone}
          <button role="menuitem" onclick={() => { closeMenu(); reveal(m.path); }}>Mostrar en carpeta</button>
        {/if}
      {:else}
        <button role="menuitem" class="back" onclick={() => { if (menu?.kind === "card") menu.view = "main"; }}><Icon name="chevron" size={14} /><span>Añadir a grupo</span></button>
        <div class="sepl"></div>
        {#each lib.groups as g (g.id)}
          {@const inG = g.files.includes(m.path)}
          <button role="menuitem" onclick={() => { closeMenu(); apply((l) => (inG ? removeFromGroup(l, g.id, m.path) : addToGroup(l, g.id, m.path))); }}>
            <span class="gdot" style="--gc: var(--g-{g.color ?? 'gray'})"></span>
            <span class="lbl">{g.name}</span>
            {#if inG}<Icon name="check" size={14} />{/if}
          </button>
        {/each}
        <button role="menuitem" onclick={() => { closeMenu(); dialog = { kind: "new", addPath: m.path }; }}><Icon name="plus" size={14} /><span>Nuevo grupo…</span></button>
      {/if}
    {:else}
      {@const g = appConfig.groups.find((x) => x.id === m.id)}
      {#if g}
        <button role="menuitem" onclick={() => { closeMenu(); dialog = { kind: "edit", id: g.id }; }}>Renombrar…</button>
        <div class="colors" role="group" aria-label="Cambiar color">
          {#each GROUP_COLORS as c (c)}
            <button role="menuitem" class="sw" class:sel={g.color === c} style="--gc: var(--g-{c})" aria-label="Color {c}" title={c} onclick={() => { closeMenu(); apply((l) => setGroupColor(l, g.id, c as GroupColor)); }}></button>
          {/each}
        </div>
        <div class="sepl"></div>
        <button role="menuitem" class="danger" onclick={() => { closeMenu(); dialog = { kind: "delete", id: g.id }; }}>Eliminar grupo…</button>
      {/if}
    {/if}
  </div>
{/if}

{#if dialog?.kind === "new"}
  {@const d = dialog}
  <GroupDialog
    title="Nuevo grupo"
    submitLabel="Crear grupo"
    onclose={() => (dialog = null)}
    onsubmit={(name, color) => {
      dialog = null;
      apply((l) => createGroup(l, newGroupId(), name, color, d.addPath ? [d.addPath] : []));
    }}
  />
{:else if dialog?.kind === "edit" && editing}
  {@const id = editing.id}
  <GroupDialog
    title="Renombrar grupo"
    name={editing.name}
    color={editing.color}
    onclose={() => (dialog = null)}
    onsubmit={(name, color) => {
      dialog = null;
      apply((l) => setGroupColor(renameGroup(l, id, name), id, color));
    }}
  />
{:else if dialog?.kind === "delete" && editing}
  {@const id = editing.id}
  <Modal title="Eliminar grupo" onclose={() => (dialog = null)} width={440}>
    <p class="confirm">¿Eliminar el grupo «{editing.name}»? Las hojas que contiene no se borran: seguirán en su carpeta.</p>
    {#snippet footer()}
      <button class="btn" onclick={() => (dialog = null)}>Cancelar</button>
      <button class="btn danger-btn" data-autofocus onclick={() => { dialog = null; apply((l) => deleteGroup(l, id)); }}>Eliminar grupo</button>
    {/snippet}
  </Modal>
{/if}

<style>
  .home {
    --g-blue: #4f8cff; --g-green: #2fae68; --g-orange: #ee8a2b; --g-red: #e5534b;
    --g-purple: #9b6bff; --g-pink: #e05aa0; --g-teal: #1fa7a0; --g-gray: #8b93a1;
    flex: 1; min-width: 0; overflow-y: auto; background: var(--bg);
  }
  .wrap { max-width: 1120px; margin: 0 auto; padding: 28px 24px 12vh; }
  .head { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; flex-wrap: wrap; margin-bottom: 18px; }
  h1 { margin: 0; font-size: 26px; font-weight: 700; letter-spacing: -0.02em; }
  .titles p { margin: 2px 0 0; color: var(--muted); font-size: 13.5px; }
  .acts { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
  .btn { display: inline-flex; align-items: center; gap: 7px; height: 36px; padding: 0 14px; border-radius: 10px; border: 1px solid var(--border-strong); background: var(--surface); color: var(--fg); font-size: 13.5px; font-weight: 580; transition: background var(--t), border-color var(--t); }
  .btn:hover { background: var(--surface-3); }
  .btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .btn.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-fg); }
  .btn.primary:hover { background: var(--accent-strong); border-color: var(--accent-strong); }
  .btn.small { height: 30px; padding: 0 11px; font-size: 12.5px; }
  .btn.back { max-width: min(320px, 100%); }
  .clip { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .danger-btn { background: var(--danger); border-color: var(--danger); color: #fff; }
  .danger-btn:hover { background: var(--danger); filter: brightness(1.08); }
  .search { display: flex; align-items: center; gap: 8px; padding: 0 12px; height: 40px; background: var(--surface); border: 1px solid var(--border); border-radius: 11px; color: var(--muted); margin-bottom: 26px; transition: border-color var(--t); }
  .search:focus-within { border-color: var(--accent); }
  .search input { flex: 1; min-width: 0; border: 0; background: transparent; color: var(--fg); font-size: 14px; outline: none; }
  section { margin-bottom: 30px; }
  h2 { margin: 0 0 10px; font-size: 12px; font-weight: 650; text-transform: uppercase; letter-spacing: 0.05em; color: var(--muted); }
  .sec-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 10px; }
  .sec-head h2 { margin: 0; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 250px), 1fr)); gap: 12px; }
  .hint { margin: 4px 0 0; color: var(--muted); font-size: 13px; max-width: 70ch; line-height: 1.5; }
  .none { text-align: center; color: var(--muted); padding: 32px 0; }
  .empty { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 6px; padding: 34px 20px; border: 1px dashed var(--border-strong); border-radius: var(--radius); background: var(--surface); }
  .empty h3 { margin: 6px 0 0; font-size: 16px; }
  .empty p { margin: 0 0 10px; color: var(--muted); max-width: 46ch; font-size: 13.5px; }
  .empty .acts { justify-content: center; }
  .art { width: 56px; height: 56px; border-radius: 16px; display: grid; place-items: center; color: var(--accent); background: var(--accent-soft); }

  .group { margin-bottom: 16px; padding: 6px 10px 12px; border: 1px solid var(--border); border-left: 3px solid var(--gc); border-radius: var(--radius); background: color-mix(in srgb, var(--surface) 55%, transparent); transition: background var(--t), border-color var(--t); }
  .group.over { background: color-mix(in srgb, var(--gc) 14%, var(--surface)); border-color: var(--gc); }
  .ghead { display: flex; align-items: center; gap: 4px; margin-bottom: 8px; }
  .gtoggle { flex: 1; min-width: 0; display: flex; align-items: center; gap: 8px; background: none; border: 0; color: var(--fg); height: 34px; padding: 0 6px; border-radius: 8px; text-align: left; }
  .gtoggle:hover:not(:disabled) { background: var(--surface-3); }
  .gtoggle:focus-visible, .gmore:focus-visible { outline: 2px solid var(--accent); }
  .gtoggle:disabled { cursor: default; }
  .chev { display: inline-flex; color: var(--muted); transition: transform var(--t); }
  .chev.open { transform: rotate(90deg); }
  .gdot { width: 10px; height: 10px; border-radius: 50%; background: var(--gc); flex: none; }
  .gname { font-weight: 640; font-size: 14.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .gcount { font-size: 12px; color: var(--muted); background: var(--surface-3); border-radius: 999px; padding: 1px 8px; }
  .gmore { width: 30px; height: 30px; display: grid; place-items: center; background: none; border: 0; color: var(--muted); border-radius: 8px; }
  .gmore:hover { background: var(--surface-3); color: var(--fg); }

  .ctx { position: fixed; z-index: 120; min-width: 190px; max-width: 280px; padding: 5px; background: var(--surface-2); border: 1px solid var(--border-strong); border-radius: 12px; box-shadow: var(--shadow-lg); outline: none; }
  .ctx > button[role="menuitem"] { display: flex; align-items: center; gap: 8px; width: 100%; height: 32px; padding: 0 10px; background: none; border: 0; border-radius: 8px; color: var(--fg); font-size: 13.5px; text-align: left; }
  .ctx > button[role="menuitem"] > span:first-child:not(.gdot) { flex: 1; }
  .ctx .lbl { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .ctx button[role="menuitem"]:not(.sw):hover, .ctx button[role="menuitem"]:not(.sw):focus-visible { background: var(--surface-3); outline: none; }
  .ctx .back :global(svg) { transform: rotate(180deg); }
  .ctx .danger { color: var(--danger); }
  .sepl { height: 1px; background: var(--border); margin: 4px 2px; }
  .colors { display: flex; flex-wrap: wrap; gap: 6px; padding: 6px 10px; }
  .sw { width: 20px; height: 20px; border-radius: 50%; border: 2px solid transparent; background: var(--gc); padding: 0; box-shadow: 0 0 0 1px var(--border-strong); }
  .sw.sel { border-color: var(--surface-2); box-shadow: 0 0 0 2px var(--gc); }
  .sw:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .confirm { margin: 4px 0 0; color: var(--fg-2); }
  @media (max-width: 560px) {
    .wrap { padding: 18px 14px 12vh; }
    .acts { width: 100%; }
    .acts .btn { flex: 1; justify-content: center; }
  }
</style>
