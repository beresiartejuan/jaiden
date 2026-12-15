<script lang="ts">
  import { aiDeleteProfile, aiListModels, aiSaveProfile, aiSetActiveProfile, aiSetKey, aiSetKeyFileStorage, aiTestConnection } from "../ai/api";
  import { aiState, currentPermissions, refreshAiConfig, savePermissions } from "../ai/config.svelte";
  import { AI_PRESETS, hostOf, profileFromPreset } from "../ai/presets";
  import type { AiAuthStyle, AiPermissionMode, AiPermissions, AiProfile, AiProtocol, AiTestResult } from "../ai/types";
  import { errMsg, showToast } from "../ui/state.svelte";

  const config = $derived(aiState.config);

  // ---------- permissions (global) ----------
  const perms = $derived(currentPermissions(config));
  const MODES: { v: AiPermissionMode; l: string }[] = [
    { v: "allow", l: "Permitir" },
    { v: "ask", l: "Preguntar" },
    { v: "block", l: "Bloquear" },
  ];
  const PERM_ROWS: { key: "insert" | "modify" | "run" | "evaluate" | "internet"; label: string; help: string }[] = [
    { key: "insert", label: "Insertar celdas", help: "Añadir celdas nuevas a la hoja (sin ejecutarlas)." },
    { key: "modify", label: "Modificar y borrar celdas", help: "Cambiar el contenido de celdas existentes o eliminarlas." },
    { key: "run", label: "Ejecutar celdas", help: "Ejecutar celdas de cálculo y leer sus resultados; cambia los resultados que ves en la hoja." },
    { key: "evaluate", label: "Evaluar expresiones", help: "Calcular una expresión aparte, sin tocar la hoja ni sus variables." },
    { key: "internet", label: "Acceder a internet", help: "Descargar páginas web públicas por ti (solo lectura, nunca direcciones locales)." },
  ];
  async function setPerm(patch: Partial<AiPermissions>) {
    try {
      await savePermissions({ ...perms, ...patch });
    } catch (e) {
      showToast(errMsg(e), "error");
    }
  }

  // ---------- edit form ----------
  let draft = $state<AiProfile | null>(null);
  let headers = $state<{ k: string; v: string }[]>([]);
  let keyInput = $state("");
  let replacingKey = $state(false);
  let models = $state<string[]>([]);
  let busy = $state<"" | "save" | "models" | "test" | "key">("");
  let test = $state<AiTestResult | null>(null);
  let confirmDelete = $state(false);

  function open(p: AiProfile) {
    draft = $state.snapshot(p) as AiProfile;
    headers = Object.entries(draft.extraHeaders).map(([k, v]) => ({ k, v }));
    keyInput = "";
    replacingKey = false;
    models = [];
    test = null;
    confirmDelete = false;
  }
  function newFromPreset(id: string) {
    const preset = AI_PRESETS.find((p) => p.id === id);
    if (preset) open(profileFromPreset(preset));
  }
  function close() {
    draft = null;
    keyInput = "";
  }

  const urlHint = $derived(
    draft?.protocol === "anthropic"
      ? "Sin /v1 al final: se usa {URL}/v1/messages. Ej.: https://api.anthropic.com"
      : "Con la versión incluida (normalmente /v1): se usa {URL}/chat/completions. Ej.: https://api.openai.com/v1",
  );
  const urlProblem = $derived.by(() => {
    if (!draft) return "";
    const u = draft.baseUrl.trim();
    if (!u) return "Falta la URL base.";
    if (!hostOf(u)) return "La URL no es válida (debe empezar con http:// o https://).";
    if (draft.protocol === "anthropic" && /\/v1\/?$/.test(u)) return "En el protocolo Anthropic la URL va sin /v1 final.";
    return "";
  });

  function cleanDraft(): AiProfile {
    const d = $state.snapshot(draft!) as AiProfile;
    const extra: Record<string, string> = {};
    for (const { k, v } of headers) if (k.trim()) extra[k.trim()] = v;
    return {
      ...d,
      name: d.name.trim() || "Sin nombre",
      baseUrl: d.baseUrl.trim().replace(/\/+$/, ""),
      model: d.model.trim(),
      maxTokens: Math.max(1, Math.round(Number(d.maxTokens) || 4096)),
      anthropicVersion: d.anthropicVersion.trim() || "2023-06-01",
      extraHeaders: extra,
    };
  }

  /** Saves the draft (and a typed key). Returns the stored profile or null on failure. */
  async function persist(): Promise<AiProfile | null> {
    if (!draft) return null;
    if (urlProblem) {
      showToast(urlProblem, "error");
      return null;
    }
    const wasEmpty = (config?.profiles.length ?? 0) === 0;
    try {
      const saved = await aiSaveProfile(cleanDraft());
      if (keyInput.trim()) {
        await aiSetKey(saved.id, keyInput.trim());
        keyInput = ""; // never keep the key in the UI
        replacingKey = false;
      }
      if (wasEmpty || !config?.activeProfileId) await aiSetActiveProfile(saved.id);
      const cfg = await refreshAiConfig();
      const stored = cfg?.profiles.find((p) => p.id === saved.id) ?? saved;
      draft = { ...(draft as AiProfile), id: stored.id, hasKey: stored.hasKey };
      return stored;
    } catch (e) {
      showToast(`No se pudo guardar el perfil: ${errMsg(e)}`, "error");
      return null;
    }
  }

  async function save() {
    busy = "save";
    const p = await persist();
    busy = "";
    if (p) showToast("Perfil guardado.", "success", 2200);
  }

  async function setActive(id: string) {
    try {
      await aiSetActiveProfile(id);
      await refreshAiConfig();
    } catch (e) {
      showToast(`No se pudo activar el perfil: ${errMsg(e)}`, "error");
    }
  }

  async function saveKey() {
    if (!draft?.id || !keyInput.trim()) return;
    busy = "key";
    try {
      await aiSetKey(draft.id, keyInput.trim());
      keyInput = "";
      replacingKey = false;
      await refreshAiConfig();
      draft.hasKey = true;
      showToast("Llave guardada.", "success", 2200);
    } catch (e) {
      showToast(`No se pudo guardar la llave: ${errMsg(e)}`, "error");
    } finally {
      busy = "";
    }
  }
  async function deleteKey() {
    if (!draft?.id) return;
    try {
      await aiSetKey(draft.id, null);
      await refreshAiConfig();
      draft.hasKey = false;
      replacingKey = false;
      showToast("Llave borrada.", "success", 2200);
    } catch (e) {
      showToast(`No se pudo borrar la llave: ${errMsg(e)}`, "error");
    }
  }

  async function listModels() {
    busy = "models";
    try {
      const p = await persist();
      if (!p) return;
      models = await aiListModels(p.id);
      showToast(models.length ? `${models.length} modelos disponibles.` : "El proveedor no devolvió modelos.", "info", 3000);
    } catch (e) {
      showToast(`No se pudieron listar los modelos: ${errMsg(e)}`, "error");
    } finally {
      busy = "";
    }
  }

  async function testConnection() {
    busy = "test";
    test = null;
    try {
      const p = await persist();
      if (!p) return;
      test = await aiTestConnection(p.id);
    } catch (e) {
      test = { ok: false, latencyMs: 0, message: errMsg(e) };
    } finally {
      busy = "";
    }
  }

  async function remove() {
    if (!draft?.id) return close();
    try {
      await aiDeleteProfile(draft.id);
      await refreshAiConfig();
      close();
      showToast("Perfil eliminado.", "success", 2200);
    } catch (e) {
      showToast(`No se pudo eliminar el perfil: ${errMsg(e)}`, "error");
    }
  }

  async function setFileStorage(on: boolean) {
    try {
      await aiSetKeyFileStorage(on);
      await refreshAiConfig();
      showToast(on ? "Llaves guardadas en un archivo local sin cifrar." : "Archivo local de llaves desactivado.", "info", 3500);
    } catch (e) {
      showToast(errMsg(e), "error");
    }
  }

  const protocols: { v: AiProtocol; l: string }[] = [
    { v: "openai", l: "OpenAI (chat/completions)" },
    { v: "anthropic", l: "Anthropic (messages)" },
  ];
  const auths: { v: AiAuthStyle; l: string }[] = [
    { v: "bearer", l: "Bearer (Authorization)" },
    { v: "x-api-key", l: "x-api-key" },
    { v: "none", l: "Sin llave" },
  ];
</script>

<div class="ai">
  <p class="scope">Se aplica a toda la aplicación, no se guarda en la hoja. El asistente puede usar herramientas sobre la hoja según los permisos de más abajo; todo cambio se puede deshacer con Ctrl+Z.</p>

  {#if config}
    <p class="store" class:warn={config.keyStorage !== "keyring"}>
      {#if config.keyStorage === "keyring"}
        Las llaves se guardan en el llavero del sistema.
      {:else if config.keyStorage === "file"}
        Las llaves se guardan en un archivo local (<code>keys.json</code> en la carpeta de configuración). <b>No está cifrado</b>: solo lo protegen los permisos del archivo (0600, únicamente tu usuario). Cualquiera con acceso a tu cuenta o a una copia de seguridad podría leerlas.
      {:else}
        Las llaves viven solo en memoria: no hay llavero disponible y se pierden al cerrar Jaiden.
      {/if}
    </p>
    {#if config.keyStorage === "memory"}
      <p class="store warn">
        Si prefieres no volver a escribirlas, puedes guardarlas en un archivo local <b>sin cifrar</b> (solo protegido por permisos 0600). Úsalo únicamente en un equipo que controles.
        <button class="btn sm" onclick={() => setFileStorage(true)}>Guardar en archivo local</button>
      </p>
    {:else if config.keyStorage === "file"}
      <p class="store">
        <button class="btn sm" onclick={() => setFileStorage(false)}>Dejar de usar el archivo local</button>
      </p>
    {/if}
    <p class="store">También puedes definir la variable de entorno <code>JAIDEN_AI_KEY</code>: se usa como llave del perfil activo cuando este no tiene una guardada.</p>
  {:else if aiState.failed}
    <p class="store warn">No se pudo leer la configuración del asistente.</p>
  {/if}

  <div class="plist" role="radiogroup" aria-label="Perfil activo">
    {#each config?.profiles ?? [] as p (p.id)}
      <div class="prow" class:editing={draft?.id === p.id}>
        <label class="radio">
          <input type="radio" name="ai-active" checked={config?.activeProfileId === p.id} onchange={() => setActive(p.id)} />
          <span class="pname"><b>{p.name}</b><small>{p.model || "sin modelo"} · {hostOf(p.baseUrl) || p.baseUrl}{p.authStyle !== "none" ? (p.hasKey ? " · llave ✓" : " · sin llave") : ""}</small></span>
        </label>
        <button class="btn sm" onclick={() => open(p)}>Editar</button>
      </div>
    {:else}
      <p class="muted">Todavía no hay perfiles. Crea uno desde una plantilla.</p>
    {/each}
  </div>

  <div class="newrow">
    <select
      aria-label="Nuevo perfil desde plantilla"
      value=""
      onchange={(e) => {
        newFromPreset(e.currentTarget.value);
        e.currentTarget.value = "";
      }}
    >
      <option value="" disabled>Nuevo perfil desde plantilla…</option>
      {#each AI_PRESETS as p (p.id)}<option value={p.id}>{p.label}</option>{/each}
    </select>
  </div>

  {#if draft}
    <form class="form" onsubmit={(e) => { e.preventDefault(); save(); }}>
      <div class="ftitle">{draft.id ? "Editar perfil" : "Nuevo perfil"}</div>

      <label class="f"><span>Nombre</span><input type="text" bind:value={draft.name} /></label>

      <div class="two">
        <label class="f"><span>Protocolo</span>
          <select bind:value={draft.protocol}>{#each protocols as p (p.v)}<option value={p.v}>{p.l}</option>{/each}</select>
        </label>
        <label class="f"><span>Autenticación</span>
          <select bind:value={draft.authStyle}>{#each auths as a (a.v)}<option value={a.v}>{a.l}</option>{/each}</select>
        </label>
      </div>

      <label class="f"><span>URL base</span>
        <input type="text" class="mono" class:bad={!!urlProblem} bind:value={draft.baseUrl} spellcheck="false" placeholder="https://…" />
        <small class:err={!!urlProblem}>{urlProblem || urlHint}</small>
      </label>

      <label class="f"><span>Modelo</span>
        <div class="inline">
          <input type="text" class="mono" list="ai-models" bind:value={draft.model} spellcheck="false" autocomplete="off" placeholder="Elige uno con «Listar modelos» o escríbelo" />
          <button type="button" class="btn" disabled={busy !== ""} onclick={listModels}>{busy === "models" ? "Listando…" : "Listar modelos"}</button>
        </div>
        <datalist id="ai-models">{#each models as m (m)}<option value={m}></option>{/each}</datalist>
        {#if models.length}<small>{models.length} modelos: escribe para filtrar la lista.</small>{/if}
      </label>

      <div class="two">
        <label class="f"><span>Máx. tokens de respuesta</span><input type="number" min="1" bind:value={draft.maxTokens} /></label>
        {#if draft.protocol === "anthropic"}
          <label class="f"><span>anthropic-version</span><input type="text" class="mono" bind:value={draft.anthropicVersion} spellcheck="false" /></label>
        {/if}
      </div>

      <label class="check">
        <input type="checkbox" bind:checked={draft.useTools} />
        <span>Usar herramientas con este modelo</span>
      </label>
      <small class="hint">Si el modelo o el proveedor no admite herramientas, desactívalo: el asistente solo propondrá celdas en bloques de código que tú insertas.</small>

      <div class="f">
        <span>Cabeceras extra</span>
        {#each headers as h, i (i)}
          <div class="hrow">
            <input type="text" class="mono" placeholder="Nombre" aria-label="Nombre de cabecera" bind:value={h.k} spellcheck="false" />
            <input type="text" class="mono" placeholder="Valor" aria-label="Valor de cabecera" bind:value={h.v} spellcheck="false" />
            <button type="button" class="btn sm" aria-label="Quitar cabecera" onclick={() => headers.splice(i, 1)}>×</button>
          </div>
        {/each}
        <div><button type="button" class="btn sm" onclick={() => headers.push({ k: "", v: "" })}>+ Añadir cabecera</button></div>
        <small>No pongas secretos aquí: usa el campo de llave.</small>
      </div>

      {#if draft.authStyle !== "none"}
        <div class="f">
          <span>Llave de API</span>
          {#if draft.hasKey && !replacingKey}
            <div class="inline">
              <span class="saved">Guardada ✓</span>
              <button type="button" class="btn sm" onclick={() => (replacingKey = true)}>Reemplazar</button>
              <button type="button" class="btn sm danger" onclick={deleteKey}>Borrar</button>
            </div>
          {:else}
            <div class="inline">
              <input type="password" class="mono" bind:value={keyInput} autocomplete="off" spellcheck="false" placeholder={draft.hasKey ? "Nueva llave" : "Pega tu llave"} aria-label="Llave de API" />
              {#if draft.id}
                <button type="button" class="btn" disabled={!keyInput.trim() || busy !== ""} onclick={saveKey}>Guardar llave</button>
              {/if}
              {#if replacingKey}<button type="button" class="btn sm" onclick={() => { replacingKey = false; keyInput = ""; }}>Cancelar</button>{/if}
            </div>
            <small>{draft.id ? "Solo se escribe: nunca se vuelve a mostrar." : "Se guardará junto con el perfil. Solo se escribe: nunca se vuelve a mostrar."}</small>
          {/if}
        </div>
      {/if}

      {#if test}
        <div class="test" class:ok={test.ok} role="status">
          {test.ok ? "Conexión correcta" : "Falló la conexión"}{test.latencyMs ? ` (${Math.round(test.latencyMs)} ms)` : ""}: {test.message}
        </div>
      {/if}

      <div class="actions">
        <button type="submit" class="btn primary" disabled={busy !== ""}>{busy === "save" ? "Guardando…" : "Guardar perfil"}</button>
        <button type="button" class="btn" disabled={busy !== ""} onclick={testConnection}>{busy === "test" ? "Probando…" : "Probar conexión"}</button>
        <button type="button" class="btn" onclick={close}>Cerrar</button>
        <span class="grow"></span>
        {#if draft.id}
          {#if confirmDelete}
            <span class="conf">¿Eliminar este perfil y su llave?</span>
            <button type="button" class="btn" onclick={() => (confirmDelete = false)}>No</button>
            <button type="button" class="btn danger" onclick={remove}>Sí, eliminar</button>
          {:else}
            <button type="button" class="btn danger" onclick={() => (confirmDelete = true)}>Eliminar perfil</button>
          {/if}
        {/if}
      </div>
    </form>
  {/if}

  <div class="perms" id="ai-permissions">
    <div class="ftitle">Permisos</div>
    <p class="muted">Valen para todos los perfiles. Lo que bloqueas ni siquiera se ofrece al modelo. «Preguntar» muestra una tarjeta en el chat para aprobar cada acción.</p>
    <label class="prow2">
      <span class="ptxt"><b>Leer la hoja</b><small>Enviar la hoja al modelo y dejar que consulte celdas y resultados. Sin esto, el asistente no ve tu hoja.</small></span>
      <input type="checkbox" checked={perms.readSheet} onchange={(e) => setPerm({ readSheet: e.currentTarget.checked })} aria-label="Leer la hoja" />
    </label>
    {#each PERM_ROWS as r (r.key)}
      <label class="prow2">
        <span class="ptxt"><b>{r.label}</b><small>{r.help}</small></span>
        <select value={perms[r.key]} onchange={(e) => setPerm({ [r.key]: e.currentTarget.value as AiPermissionMode })} aria-label={r.label}>
          {#each MODES as m (m.v)}<option value={m.v}>{m.l}</option>{/each}
        </select>
      </label>
    {/each}
  </div>
</div>

<style>
  .perms { margin-top: 16px; padding: 14px; border: 1px solid var(--border-strong); border-radius: 12px; display: flex; flex-direction: column; gap: 4px; }
  .prow2 { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding: 7px 0; border-top: 1px solid var(--border); }
  .perms .ftitle + .muted { margin-bottom: 6px; }
  .ptxt { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
  .ptxt b { font-weight: 550; font-size: 13.5px; }
  .ptxt small { color: var(--muted); font-size: 12px; }
  .prow2 select { width: auto; flex: none; }
  .prow2 input[type="checkbox"], .check input { accent-color: var(--accent); width: 16px; height: 16px; flex: none; }
  .check { display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 550; color: var(--fg-2); cursor: pointer; }
  .hint { color: var(--muted); font-size: 12px; margin-top: -6px; }
  .scope, .store, .muted { margin: 0 0 6px; color: var(--muted); font-size: 12.5px; }
  .store.warn { color: var(--danger); }
  .plist { display: flex; flex-direction: column; border: 1px solid var(--border); border-radius: 10px; margin: 8px 0; overflow: hidden; }
  .plist .muted { padding: 10px 12px; margin: 0; }
  .prow { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 8px 10px; border-bottom: 1px solid var(--border); }
  .prow:last-child { border-bottom: 0; }
  .prow.editing { background: var(--accent-soft); }
  .radio { display: flex; align-items: center; gap: 10px; min-width: 0; cursor: pointer; flex: 1; }
  .radio input { accent-color: var(--accent); margin: 0; }
  .pname { display: flex; flex-direction: column; min-width: 0; }
  .pname b { font-weight: 550; font-size: 14px; }
  .pname small { color: var(--muted); font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .newrow { margin: 6px 0 4px; }
  select, input[type="text"], input[type="password"], input[type="number"] { background: var(--surface-2); border: 1px solid var(--border-strong); border-radius: 8px; padding: 6px 9px; font-size: 13px; min-width: 0; width: 100%; }
  select:focus, input:focus { outline: none; border-color: var(--accent); }
  .newrow select { width: auto; max-width: 100%; }
  .mono { font-family: var(--font-mono); font-size: 12.5px; }
  .bad { border-color: var(--danger) !important; }
  .form { display: flex; flex-direction: column; gap: 12px; margin-top: 10px; padding: 14px; border: 1px solid var(--border-strong); border-radius: 12px; background: var(--surface-2); }
  .form input, .form select { background: var(--surface); }
  .ftitle { font-weight: 650; font-size: 14px; }
  .f { display: flex; flex-direction: column; gap: 4px; }
  .f > span { font-size: 12.5px; font-weight: 550; color: var(--fg-2); }
  .f small { color: var(--muted); font-size: 12px; }
  .f small.err { color: var(--danger); }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  @media (max-width: 520px) { .two { grid-template-columns: 1fr; } }
  .inline { display: flex; gap: 8px; align-items: center; }
  .hrow { display: grid; grid-template-columns: 1fr 1.4fr auto; gap: 6px; }
  .saved { color: var(--success); font-weight: 600; font-size: 13.5px; margin-right: 4px; }
  .actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  .grow { flex: 1; }
  .conf { font-size: 12.5px; color: var(--fg-2); }
  .test { padding: 8px 10px; border-radius: 8px; font-size: 13px; background: var(--danger-soft); border: 1px solid color-mix(in srgb, var(--danger) 40%, transparent); overflow-wrap: anywhere; }
  .test.ok { background: color-mix(in srgb, var(--success) 12%, transparent); border-color: color-mix(in srgb, var(--success) 45%, transparent); }
  .btn { border: 1px solid var(--border-strong); background: var(--surface-2); border-radius: 9px; padding: 6px 12px; font-weight: 550; font-size: 13px; white-space: nowrap; transition: background var(--t); }
  .form .btn { background: var(--surface); }
  .btn:hover:not(:disabled) { background: var(--surface-3); }
  .btn:disabled { opacity: 0.55; cursor: default; }
  .btn.sm { padding: 3px 10px; font-size: 12.5px; }
  .btn.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-fg); }
  .btn.primary:hover:not(:disabled) { background: var(--accent-strong); }
  .btn.danger { color: var(--danger); }
  .btn.danger:hover:not(:disabled) { background: var(--danger-soft); }
</style>
