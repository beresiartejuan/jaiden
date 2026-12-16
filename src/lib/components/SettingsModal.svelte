<script lang="ts">
  import { onMount, untrack } from "svelte";
  import { DEFAULT_SETTINGS, MAX_PROTECTED_NAMES, PROTECTED_NAME_RE, type Settings, type ThemePref } from "../types";
  import { appConfig, updateAppConfig } from "../appConfig.svelte";
  import Modal from "./Modal.svelte";
  import AiSettings from "./AiSettings.svelte";
  import { refreshAiConfig } from "../ai/config.svelte";
  import { getMemoryConfig, setMemoryConfig, type MemoryConfig } from "../api";
  import { mem, showToast, errMsg } from "../ui/state.svelte";

  let {
    settings,
    onclose,
    onchange,
    onrestart,
    section,
  }: { settings: Settings; onclose: () => void; onchange: () => void; onrestart: () => void; section?: "ai" | "ai-permissions" } = $props();

  let aiSection: HTMLDivElement | undefined = $state();
  onMount(() => {
    refreshAiConfig();
    if (section === "ai") aiSection?.scrollIntoView({ block: "start" });
    else if (section === "ai-permissions") document.getElementById("ai-permissions")?.scrollIntoView({ block: "start" });
  });

  // ---------- Aplicación: límite de memoria (global, no va en la hoja) ----------
  const MIN_MB = 512;
  let memCfg = $state<MemoryConfig | null>(null);
  let memText = $state("");
  getMemoryConfig()
    .then((c) => {
      memCfg = c;
      memText = String(c.limitMb ?? Math.min(2048, c.totalRamMb || 2048));
    })
    .catch(() => {});
  const chips = $derived([1024, 2048, 4096, 8192].filter((v) => !memCfg || v <= memCfg.totalRamMb));
  const memInvalid = $derived.by(() => {
    const v = Number(memText);
    if (!Number.isFinite(v) || !Number.isInteger(v) || v < MIN_MB) return `Mínimo ${MIN_MB} MB.`;
    if (memCfg && memCfg.totalRamMb && v > memCfg.totalRamMb) return `Máximo ${memCfg.totalRamMb} MB (RAM total).`;
    return "";
  });
  async function saveMem(limit: number | null) {
    if (!memCfg) return;
    try {
      await setMemoryConfig(limit);
      memCfg.limitMb = limit;
    } catch (e) {
      showToast(errMsg(e), "error");
    }
  }
  function toggleMem(on: boolean) {
    if (on) {
      if (!memInvalid) saveMem(Number(memText));
      else {
        memText = String(Math.min(2048, memCfg?.totalRamMb || 2048));
        saveMem(Number(memText));
      }
    } else saveMem(null);
  }
  function setMemText(v: string) {
    memText = v;
    if (memCfg?.limitMb != null && !memInvalid) saveMem(Number(v));
  }
  const memPending = $derived(!!memCfg && memCfg.supported && memCfg.limitMb !== memCfg.appliedLimitMb);
  const memShownLimit = $derived(mem.limitMb ?? memCfg?.appliedLimitMb ?? null);
  const memPct = $derived(
    mem.currentMb != null && mem.limitMb ? Math.min(100, Math.round((mem.currentMb / mem.limitMb) * 100)) : 0,
  );
  const fmt = (v: number) => Math.round(v).toLocaleString("es");

  // ---------- Aplicación: tema, compresión, predeterminados ----------
  async function saveApp(patch: Parameters<typeof updateAppConfig>[0], ok?: string) {
    try {
      await updateAppConfig(patch);
      if (ok) showToast(ok, "success", 2500);
    } catch (e) {
      showToast(errMsg(e), "error");
    }
  }
  const themes: { v: ThemePref; l: string }[] = [
    { v: "dark", l: "Oscuro" },
    { v: "light", l: "Claro" },
    { v: "system", l: "Sistema" },
  ];
  function useAsDefault() {
    const { theme: _theme, ...defaults } = $state.snapshot(settings) as Settings;
    saveApp({ sheetDefaults: defaults }, "Estos ajustes se usarán en las hojas nuevas.");
  }

  function reset() {
    const keepTheme = settings.theme;
    Object.assign(settings, DEFAULT_SETTINGS, { theme: keepTheme, protectedNames: [] });
    unitText = DEFAULT_SETTINGS.imaginaryUnit;
    nameText = "";
    onchange();
  }
  const UNIT_RE = /^[A-Za-z][A-Za-z0-9_]*$/;
  let unitText = $state(untrack(() => settings.imaginaryUnit));
  const unitError = $derived(
    UNIT_RE.test(unitText) ? "" : "Debe empezar con una letra y usar solo letras, números o guion bajo.",
  );
  function setUnit(v: string) {
    unitText = v;
    if (!UNIT_RE.test(v)) return;
    settings.imaginaryUnit = v;
    onchange();
  }
  // ---------- Nombres protegidos ----------
  let nameText = $state("");
  const nameError = $derived.by(() => {
    const v = nameText.trim();
    if (v === "") return "";
    if (!PROTECTED_NAME_RE.test(v)) return "Debe empezar con una letra o guion bajo y usar solo letras, números o guion bajo.";
    if (settings.protectedNames.includes(v)) return "Ya está en la lista.";
    if (settings.protectedNames.length >= MAX_PROTECTED_NAMES) return `Máximo ${MAX_PROTECTED_NAMES} nombres.`;
    return "";
  });
  // Always assign a new array (never push): the defaults share their array with DEFAULT_SETTINGS.
  function addName() {
    const v = nameText.trim();
    if (v === "" || nameError) return;
    settings.protectedNames = [...settings.protectedNames, v];
    nameText = "";
    onchange();
  }
  function removeName(name: string) {
    settings.protectedNames = settings.protectedNames.filter((n) => n !== name);
    onchange();
  }
  function onNameKey(e: KeyboardEvent) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    addName();
  }

  function num(key: "precision" | "plotSamples" | "plotXMin" | "plotXMax", e: Event) {
    const v = (e.currentTarget as HTMLInputElement).valueAsNumber;
    if (!Number.isFinite(v)) return;
    settings[key] = key === "precision" || key === "plotSamples" ? Math.max(1, Math.round(v)) : v;
    onchange();
  }
</script>

<Modal title="Ajustes" {onclose} width={620}>
  <div class="grp">Cálculo</div>
  <label class="row">
    <span class="lbl"><b>Mostrar aproximación decimal</b><small>Junto al resultado exacto se muestra su valor numérico.</small></span>
    <input class="sw" type="checkbox" bind:checked={settings.showDecimal} onchange={onchange} />
  </label>
  <label class="row">
    <span class="lbl"><b>Precisión</b><small>Dígitos significativos de las aproximaciones decimales.</small></span>
    <input class="num" type="number" min="1" max="50" value={settings.precision} onchange={(e) => num("precision", e)} />
  </label>
  <div class="row">
    <span class="lbl">
      <b>Unidad imaginaria</b>
      <small>Símbolo para √−1. Usa j si trabajas en ingeniería eléctrica; así i queda libre como variable.</small>
      {#if unitError}<small class="err">{unitError}</small>{/if}
    </span>
    <div class="unit">
      <div class="seg">
        <button class:on={settings.imaginaryUnit === "i"} onclick={() => setUnit("i")}>i</button>
        <button class:on={settings.imaginaryUnit === "j"} onclick={() => setUnit("j")}>j</button>
      </div>
      <input
        class="num txt"
        class:bad={!!unitError}
        type="text"
        maxlength="16"
        spellcheck="false"
        aria-label="Unidad imaginaria"
        aria-invalid={!!unitError}
        value={unitText}
        oninput={(e) => setUnit((e.currentTarget as HTMLInputElement).value.trim())}
      />
    </div>
  </div>
  <label class="row">
    <span class="lbl"><b>Ejecución automática</b><small>Ejecuta la celda al salir de ella si cambió.</small></span>
    <input class="sw" type="checkbox" bind:checked={settings.autoRun} onchange={onchange} />
  </label>

  <div class="grp">Gráficos</div>
  <label class="row">
    <span class="lbl"><b>Muestras por serie</b><small>Puntos calculados por cada curva.</small></span>
    <input class="num" type="number" min="10" max="100000" value={settings.plotSamples} onchange={(e) => num("plotSamples", e)} />
  </label>
  <label class="row">
    <span class="lbl"><b>X mínimo</b><small>Rango por defecto cuando plot no indica uno.</small></span>
    <input class="num" type="number" value={settings.plotXMin} onchange={(e) => num("plotXMin", e)} />
  </label>
  <label class="row">
    <span class="lbl"><b>X máximo</b><small>Extremo derecho del rango por defecto.</small></span>
    <input class="num" type="number" value={settings.plotXMax} onchange={(e) => num("plotXMax", e)} />
  </label>

  <div class="grp">Nombres protegidos</div>
  <label class="row">
    <span class="lbl"><b>Proteger funciones de Nerdamer</b><small>Evita escribir cosas como <code>sin = 3</code>, que rompen los cálculos siguientes.</small></span>
    <input class="sw" type="checkbox" bind:checked={settings.protectBuiltins} onchange={onchange} />
  </label>
  <label class="row">
    <span class="lbl"><b>Proteger también letras sueltas (C, S)</b><small>Nerdamer las usa para las integrales de Fresnel. Desactivado, puedes usar <code>C</code> como constante de integración.</small></span>
    <input class="sw" type="checkbox" bind:checked={settings.protectShortNames} onchange={onchange} disabled={!settings.protectBuiltins} />
  </label>
  <div class="names">
    <span class="lbl">
      <b>Tu lista</b>
      <small>Otros nombres que no puedes asignar, como <code>g</code> o <code>c</code>. Se aplica aunque desactives lo de arriba.</small>
    </span>
    <div class="add">
      <input
        class="num grow"
        class:bad={!!nameError}
        type="text"
        maxlength="32"
        spellcheck="false"
        placeholder="nombre"
        aria-label="Nombre a proteger"
        aria-invalid={!!nameError}
        bind:value={nameText}
        onkeydown={onNameKey}
      />
      <button class="btn" disabled={nameText.trim() === "" || !!nameError} onclick={addName}>Añadir</button>
    </div>
    {#if nameError}<small class="err">{nameError}</small>{/if}
    <ul class="tags">
      {#each settings.protectedNames as n (n)}
        <li class="tag"><code>{n}</code><button class="x" aria-label="Quitar {n}" onclick={() => removeName(n)}>×</button></li>
      {:else}
        <li class="none">Ninguno todavía.</li>
      {/each}
    </ul>
  </div>

  <div class="row">
    <span class="lbl">
      <b>Usar como predeterminado para hojas nuevas</b>
      <small>Guarda los ajustes de cálculo, nombres protegidos y gráficos de arriba como punto de partida de cada hoja nueva (no cambia las hojas existentes).</small>
    </span>
    <button class="btn" onclick={useAsDefault}>Usar como predeterminado</button>
  </div>

  <div class="grp app">Aplicación</div>
  <p class="scope">Se aplica a toda la aplicación, no se guarda en la hoja.</p>
  <div class="row">
    <span class="lbl"><b>Tema</b><small>«Sistema» sigue la apariencia de tu sistema operativo.</small></span>
    <div class="seg" role="radiogroup" aria-label="Tema">
      {#each themes as t (t.v)}
        <button class:on={appConfig.theme === t.v} role="radio" aria-checked={appConfig.theme === t.v} onclick={() => saveApp({ theme: t.v })}>{t.l}</button>
      {/each}
    </div>
  </div>
  <label class="row">
    <span class="lbl">
      <b>Comprimir las hojas al guardar</b>
      <small>Las hojas .jaiden se guardan en gzip (mucho más pequeñas). Se abren igual, y <code>zcat hoja.jaiden</code> devuelve el JSON. Desactívalo si versionas las hojas con Git: sin comprimir los diffs se leen bien.</small>
    </span>
    <input class="sw" type="checkbox" checked={appConfig.compressSheets} onchange={(e) => saveApp({ compressSheets: e.currentTarget.checked })} />
  </label>
  {#if !memCfg || memCfg.supported}
  <label class="row">
    <span class="lbl">
      <b>Limitar memoria</b>
      <small>Tope de RAM para Jaiden y su motor web (cgroup de systemd). Por defecto es 1 GB (sin límite si tu equipo tiene menos de 1,5 GB de RAM). Si se alcanza, el sistema puede cerrar el proceso del motor y la pantalla quedaría en blanco: guarda a menudo.</small>
    </span>
    <input
      class="sw"
      type="checkbox"
      disabled={!memCfg?.supported}
      checked={memCfg?.limitMb != null}
      onchange={(e) => toggleMem(e.currentTarget.checked)}
    />
  </label>
  {/if}
  {#if memCfg?.supported && memCfg.limitMb != null}
    <div class="row">
      <span class="lbl">
        <b>Límite (MB)</b>
        <span class="chips">
          {#each chips as c (c)}
            <button class="chip" class:on={Number(memText) === c} onclick={() => setMemText(String(c))}>{c / 1024} GB</button>
          {/each}
        </span>
        {#if memInvalid}<small class="err">{memInvalid}</small>{/if}
      </span>
      <input
        class="num"
        class:bad={!!memInvalid}
        type="number"
        min={MIN_MB}
        max={memCfg.totalRamMb}
        aria-label="Límite de memoria en MB"
        value={memText}
        oninput={(e) => setMemText(e.currentTarget.value)}
      />
    </div>
  {/if}
  <div class="usage">
    <div class="bar" role="progressbar" aria-valuenow={memPct} aria-valuemin="0" aria-valuemax="100">
      <i class:warn={memPct >= 85} style="width: {memShownLimit ? memPct : 0}%"></i>
    </div>
    <small>
      {#if mem.currentMb == null}Uso actual: …
      {:else if memShownLimit}Uso actual: {fmt(mem.currentMb)} MB de {fmt(memShownLimit)} MB
      {:else}Uso actual: {fmt(mem.currentMb)} MB (sin límite){/if}
    </small>
  </div>
  {#if memCfg}
    <div class="status">
      {#if !memCfg.supported}
        <small>Uso de memoria de Jaiden y su motor web. El límite solo se puede fijar en Linux (con systemd).</small>
      {:else if memCfg.reason}
        <small class="err">No se pudo aplicar el límite: {memCfg.reason}</small>
      {:else if memPending}
        <small>Pendiente: reinicia para aplicar.</small>
      {:else if memCfg.appliedLimitMb != null}
        <small>Aplicado: {fmt(memCfg.appliedLimitMb)} MB.</small>
      {:else}
        <small>Sin límite.</small>
      {/if}
      {#if memPending}<button class="btn primary" onclick={onrestart}>Reiniciar ahora</button>{/if}
    </div>
  {/if}

  <div class="grp app">Actualizaciones</div>
  <label class="row">
    <span class="lbl">
      <b>Buscar actualizaciones al iniciar</b>
      <small>Como mucho una vez al día, sin interrumpir: si hay una versión nueva aparece un aviso. Con el AppImage puedes instalarla desde la app; con apt o un paquete instalado a mano, te dice cómo. También puedes buscar cuando quieras desde Más → Buscar actualizaciones.</small>
    </span>
    <input class="sw" type="checkbox" checked={appConfig.checkUpdates} onchange={(e) => saveApp({ checkUpdates: e.currentTarget.checked })} />
  </label>

  <div class="grp app" bind:this={aiSection}>Asistente de IA</div>
  <AiSettings />

  {#snippet footer()}
    <button class="btn" onclick={reset}>Restablecer</button>
    <button class="btn primary" data-autofocus onclick={onclose}>Listo</button>
  {/snippet}
</Modal>

<style>
  .grp { font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: var(--accent); font-weight: 650; margin: 14px 0 2px; }
  .row { display: flex; align-items: center; justify-content: space-between; gap: 18px; padding: 10px 0; border-bottom: 1px solid var(--border); }
  .row:last-of-type { border-bottom: 0; }
  .lbl { display: flex; flex-direction: column; gap: 1px; }
  .lbl b { font-weight: 550; font-size: 14px; }
  .lbl small { color: var(--muted); font-size: 12.5px; }
  .num { width: 96px; background: var(--surface-2); border: 1px solid var(--border-strong); border-radius: 8px; padding: 5px 9px; font-family: var(--font-mono); font-size: 13px; text-align: right; }
  .num:focus { outline: none; border-color: var(--accent); }
  .unit { display: flex; align-items: center; gap: 8px; flex: none; }
  .txt { width: 72px; text-align: left; }
  .txt.bad { border-color: var(--danger, #e5484d); }
  .lbl small.err { color: var(--danger, #e5484d); }
  .sw { appearance: none; width: 38px; height: 22px; border-radius: 999px; background: var(--surface-3); border: 1px solid var(--border-strong); position: relative; flex: none; cursor: pointer; transition: background var(--t); margin: 0; }
  .sw::after { content: ""; position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 50%; background: var(--fg-2); transition: transform var(--t) var(--ease), background var(--t); }
  .sw:checked { background: var(--accent); border-color: var(--accent); }
  .sw:checked::after { transform: translateX(16px); background: var(--accent-fg); }
  .seg { display: flex; background: var(--surface-2); border: 1px solid var(--border-strong); border-radius: 9px; padding: 2px; }
  .seg button { border: 0; background: none; padding: 4px 14px; border-radius: 7px; font-size: 13px; color: var(--fg-2); }
  .seg button.on { background: var(--accent); color: var(--accent-fg); font-weight: 600; }
  .grp.app { margin-top: 22px; padding-top: 14px; border-top: 1px solid var(--border-strong); }
  .scope { margin: 0 0 4px; color: var(--muted); font-size: 12.5px; }
  .num.bad { border-color: var(--danger, #e5484d); }
  .chips { display: flex; gap: 6px; margin-top: 4px; }
  .chip { border: 1px solid var(--border-strong); background: var(--surface-2); border-radius: 999px; padding: 2px 10px; font-size: 12px; color: var(--fg-2); }
  .chip.on { background: var(--accent); border-color: var(--accent); color: var(--accent-fg); }
  .usage { padding: 10px 0 4px; display: flex; flex-direction: column; gap: 5px; }
  .usage small, .status small { color: var(--muted); font-size: 12.5px; }
  .bar { height: 8px; border-radius: 999px; background: var(--surface-3); overflow: hidden; }
  .bar i { display: block; height: 100%; background: var(--accent); transition: width var(--t); }
  .bar i.warn { background: var(--danger, #e5484d); }
  .status { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 6px 0; }
  .status small.err { color: var(--danger, #e5484d); }
  code { font-family: var(--font-mono); font-size: 12px; }
  .sw:disabled { opacity: 0.45; cursor: not-allowed; }
  .names { display: flex; flex-direction: column; gap: 8px; padding: 10px 0; border-bottom: 1px solid var(--border); }
  .names > small.err { color: var(--danger, #e5484d); font-size: 12.5px; }
  .add { display: flex; gap: 8px; }
  .grow { flex: 1; width: auto; min-width: 0; text-align: left; }
  .tags { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; }
  .tag { display: inline-flex; align-items: center; gap: 2px; background: var(--surface-2); border: 1px solid var(--border-strong); border-radius: 999px; padding: 2px 4px 2px 10px; }
  .tag code { font-size: 12px; }
  .tag .x { border: 0; background: none; color: var(--muted); font-size: 15px; line-height: 1; padding: 2px 6px; border-radius: 999px; cursor: pointer; }
  .tag .x:hover { color: var(--fg-2); background: var(--surface-3); }
  .none { color: var(--muted); font-size: 12.5px; }
</style>
