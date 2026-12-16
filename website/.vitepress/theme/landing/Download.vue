<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { observeReveal } from './reveal'

const REL = 'https://github.com/beresiartejuan/jaiden/releases/latest'
const APT = 'https://beresiartejuan.github.io/jaiden/apt'
const APT_CMD = [
  'sudo install -d -m 0755 /etc/apt/keyrings',
  `curl -fsSL ${APT}/jaiden.gpg | sudo tee /etc/apt/keyrings/jaiden.gpg >/dev/null`,
  `echo "deb [arch=amd64,arm64 signed-by=/etc/apt/keyrings/jaiden.gpg] ${APT} stable main" | sudo tee /etc/apt/sources.list.d/jaiden.list`,
  'sudo apt update && sudo apt install jaiden',
].join('\n')
type Arch = 'x86_64' | 'arm64'
type Os = 'linux' | 'windows'
interface Asset { name: string; browser_download_url: string; size: number }

const os = ref<Os>('linux')
const arch = ref<Arch>('x86_64')
const tab = ref('apt')
const state = ref<'loading' | 'ok' | 'error'>('loading')
const version = ref('')
const date = ref('')
const assets = ref<Asset[]>([])
const copied = ref('')
const root = ref<HTMLElement | null>(null)
let off = () => {}
let timer = 0

const find = (re: RegExp) => assets.value.find((a) => re.test(a.name))
const is64 = computed(() => arch.value === 'x86_64')
const files = computed(() => {
  const x = is64.value
  return {
    deb: find(x ? /_amd64\.deb$/ : /_arm64\.deb$/),
    rpm: find(x ? /\.x86_64\.rpm$/ : /\.aarch64\.rpm$/),
    appimage: find(x ? /_amd64\.AppImage$/ : /_aarch64\.AppImage$/),
    tar: find(x ? /_x86_64\.tar\.gz$/ : /_aarch64\.tar\.gz$/),
    pkgbuild: find(x ? /^PKGBUILD-x86_64$/ : /^PKGBUILD-aarch64$/),
    sums: find(x ? /^SHA256SUMS-x86_64\.txt$/ : /^SHA256SUMS-aarch64\.txt$/),
    exe: find(/_x64-setup\.exe$/),
    winSums: find(/^SHA256SUMS-windows-x86_64\.txt$/),
  }
})
const winTabs = computed(() => [
  { id: 'windows', label: 'Windows 10 / 11', prompt: 'PS>',
    note: 'Instalador para Windows 10 y 11 de 64 bits. Se instala para tu usuario, sin pedir permisos de administrador, y Jaiden se actualiza desde la propia app. Al abrirlo, Windows puede mostrar «Windows protegió tu PC»: el instalador no tiene firma de código. Pulsa «Más información» y «Ejecutar de todas formas», o comprueba antes la descarga con el comando de abajo.',
    dl: [files.value.exe], cmd: 'Get-FileHash .\\Jaiden_*_x64-setup.exe -Algorithm SHA256' },
])
const tabs = computed(() => {
  if (os.value === 'windows') return winTabs.value
  const x = is64.value
  const f = files.value
  const deb = x ? 'amd64' : 'arm64', rpm = x ? 'x86_64' : 'aarch64', ai = x ? 'amd64' : 'aarch64'
  return [
    { id: 'apt', prompt: '$', label: 'apt (Debian / Ubuntu)', note: 'Recomendado en Debian, Ubuntu, Linux Mint y Pop!_OS: añade el repositorio de Jaiden y las versiones nuevas llegan con sudo apt upgrade. apt elige x86_64 o ARM64 solo.', dl: [],
      cmd: APT_CMD },
    { id: 'deb', label: '.deb suelto', note: 'Sin añadir el repositorio. Jaiden te avisará cuando haya una versión nueva.', dl: [f.deb], cmd: `sudo apt install ./Jaiden_*_${deb}.deb` },
    { id: 'fedora', label: 'Fedora', note: 'También RHEL, Rocky y AlmaLinux recientes.', dl: [f.rpm], cmd: `sudo dnf install ./Jaiden-*.${rpm}.rpm` },
    { id: 'suse', label: 'openSUSE', note: 'Tumbleweed y Leap.', dl: [f.rpm], cmd: `sudo zypper install ./Jaiden-*.${rpm}.rpm` },
    { id: 'arch', label: 'Arch', note: 'Descarga el tar.gz y el PKGBUILD en la misma carpeta; se instala como jaiden-bin.', dl: [f.tar, f.pkgbuild],
      cmd: `mv PKGBUILD-${x ? 'x86_64' : 'aarch64'} PKGBUILD && makepkg -si` },
    { id: 'appimage', label: 'AppImage', note: 'Funciona en cualquier distribución, sin instalar. Jaiden se actualiza desde la propia app y comprueba la firma de cada versión.', dl: [f.appimage], cmd: `chmod +x Jaiden_*_${ai}.AppImage && ./Jaiden_*_${ai}.AppImage` },
  ]
})
const cur = computed(() => tabs.value.find((t) => t.id === tab.value) || tabs.value[0])
const sumsFile = computed(() => (os.value === 'windows' ? files.value.winSums : files.value.sums))
function setOs(o: Os) {
  os.value = o
  tab.value = o === 'windows' ? 'windows' : 'apt'
}

const fmtSize = (n: number) => (n / 1048576).toFixed(1) + ' MB'
async function copy(text: string, id: string) {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select()
    try { document.execCommand('copy') } catch { /* sin portapapeles */ }
    ta.remove()
  }
  copied.value = id
  clearTimeout(timer)
  timer = window.setTimeout(() => (copied.value = ''), 1800)
}
function onKey(e: KeyboardEvent) {
  const ids = tabs.value.map((t) => t.id)
  let i = ids.indexOf(tab.value)
  if (e.key === 'ArrowRight') i = (i + 1) % ids.length
  else if (e.key === 'ArrowLeft') i = (i - 1 + ids.length) % ids.length
  else return
  e.preventDefault()
  tab.value = ids[i]
  ;(document.getElementById('tab-' + ids[i]) as HTMLElement | null)?.focus()
}

onMounted(async () => {
  if (root.value) off = observeReveal(root.value)
  const nav = navigator as Navigator & { userAgentData?: { architecture?: string } }
  const ua = (navigator.userAgent || '').toLowerCase()
  if (/windows/.test(ua)) setOs('windows')
  if (nav.userAgentData?.architecture === 'arm' || /aarch64|arm64|armv8/.test(ua)) arch.value = 'arm64'
  try {
    const ctl = new AbortController()
    const to = setTimeout(() => ctl.abort(), 8000)
    const r = await fetch('https://api.github.com/repos/beresiartejuan/jaiden/releases/latest', { headers: { Accept: 'application/vnd.github+json' }, signal: ctl.signal })
    clearTimeout(to)
    if (!r.ok) throw new Error(String(r.status))
    const j = await r.json()
    version.value = String(j.tag_name || '').replace(/^v/, '')
    date.value = j.published_at ? new Date(j.published_at).toLocaleDateString('es', { year: 'numeric', month: 'long', day: 'numeric' }) : ''
    assets.value = Array.isArray(j.assets) ? j.assets : []
    state.value = assets.value.length ? 'ok' : 'error'
  } catch {
    state.value = 'error'
  }
})
onBeforeUnmount(() => { off(); clearTimeout(timer) })
</script>

<template>
  <section id="descargar" class="sec" ref="root">
    <header class="head rv">
      <h2>Instala Jaiden en Windows o Linux</h2>
      <p class="sub" v-if="os === 'windows'">Descarga el instalador y ejecútalo. Jaiden se actualiza desde la propia app.</p>
      <p class="sub" v-else>Elige tu distribución y copia el comando. Con el repositorio APT, las versiones nuevas llegan con <code>sudo apt upgrade</code>; el AppImage se actualiza desde la propia app.</p>
    </header>

    <div class="panel rv">
      <div class="top">
        <div class="ver" aria-live="polite">
          <template v-if="state === 'ok'"><span class="tag">v{{ version }}</span><span class="when">{{ date }}</span></template>
          <template v-else-if="state === 'loading'"><span class="tag skel">v0.0.0</span><span class="when skel">cargando…</span></template>
          <template v-else><span class="when">No se pudo consultar la última versión.</span></template>
        </div>
        <div class="arch" role="group" aria-label="Sistema operativo">
          <button type="button" :class="{ on: os === 'linux' }" :aria-pressed="os === 'linux'" @click="setOs('linux')">Linux</button>
          <button type="button" :class="{ on: os === 'windows' }" :aria-pressed="os === 'windows'" @click="setOs('windows')">Windows</button>
        </div>
        <div v-if="os === 'linux'" class="arch" role="group" aria-label="Arquitectura">
          <button type="button" :class="{ on: arch === 'x86_64' }" :aria-pressed="arch === 'x86_64'" @click="arch = 'x86_64'">x86_64</button>
          <button type="button" :class="{ on: arch === 'arm64' }" :aria-pressed="arch === 'arm64'" @click="arch = 'arm64'">ARM64</button>
        </div>
      </div>

      <div class="tabs" role="tablist" aria-label="Método de instalación" @keydown="onKey">
        <button v-for="t in tabs" :key="t.id" :id="'tab-' + t.id" role="tab" type="button" :aria-selected="tab === t.id"
                :aria-controls="'pn-' + t.id" :tabindex="tab === t.id ? 0 : -1" :class="{ on: tab === t.id }" @click="tab = t.id">{{ t.label }}</button>
      </div>

      <div :id="'pn-' + cur.id" class="body" role="tabpanel" :aria-labelledby="'tab-' + cur.id">
        <p class="note">{{ cur.note }}</p>
        <div v-if="cur.dl.length" class="dls">
          <template v-if="state === 'ok'">
            <a v-for="a in cur.dl.filter(Boolean) as Asset[]" :key="a.name" class="dl" :href="a.browser_download_url">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m0 0l-4-4m4 4l4-4M4 20h16" /></svg>
              <span>{{ a.name }}</span><small>{{ fmtSize(a.size) }}</small>
            </a>
          </template>
          <a v-else-if="state === 'error'" class="dl" :href="REL" target="_blank" rel="noopener">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m0 0l-4-4m4 4l4-4M4 20h16" /></svg>
            <span>Ver la última versión en GitHub</span>
          </a>
          <span v-else class="dl skel">Buscando archivos…</span>
        </div>
        <div class="cmd">
          <code><span v-for="(l, i) in cur.cmd.split('\n')" :key="i" class="ln"><span class="pr">{{ cur.prompt ?? '$' }}</span> {{ l }}</span></code>
          <button type="button" class="copy" :aria-label="'Copiar comando: ' + cur.cmd" @click="copy(cur.cmd, cur.id)">
            <svg v-if="copied !== cur.id" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V6a2 2 0 0 1 2-2h9" /></svg>
            <svg v-else viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-10" /></svg>
            <span aria-live="polite">{{ copied === cur.id ? 'Copiado' : 'Copiar' }}</span>
          </button>
        </div>
        <p class="foot">
          <template v-if="os === 'windows'">Windows 10 u 11, 64 bits. WebView2 viene incluido o se descarga durante la instalación.</template>
          <template v-else>Compilado sobre Ubuntu 22.04: requiere glibc ≥ 2.35.</template>
          <template v-if="sumsFile"> · <a :href="sumsFile.browser_download_url">SHA256SUMS</a></template>
          · <a :href="REL" target="_blank" rel="noopener">Todas las versiones</a> · <a :href="os === 'windows' ? '/jaiden/guia/descargar#windows' : '/jaiden/guia/descargar'">Guía de instalación</a>
          · <a href="/jaiden/privacidad#actualizaciones">Qué consulta al buscar actualizaciones</a>
        </p>
      </div>
    </div>
  </section>
</template>

<style scoped>
.panel { max-width: 860px; margin: 0 auto; border-radius: 18px; background: var(--jd-glass-strong); border: 1px solid var(--jd-glass-border); box-shadow: 0 30px 80px -30px var(--jd-glow); backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px); overflow: hidden; }
.top { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; padding: 16px 20px; border-bottom: 1px solid var(--jd-glass-border); min-height: 70px; }
.ver { display: flex; align-items: center; gap: 12px; }
.tag { font-family: var(--vp-font-family-mono); font-weight: 700; font-size: 15px; padding: 3px 12px; border-radius: 999px; color: #fff; background: linear-gradient(135deg, var(--jd-btn-1), var(--jd-btn-2)); }
.when { font-size: 14px; color: var(--vp-c-text-2); }
.skel { opacity: .45; animation: pulse 1.3s ease-in-out infinite; }
@keyframes pulse { 50% { opacity: .2; } }
.arch { display: inline-flex; padding: 3px; border-radius: 10px; background: var(--vp-c-bg-soft); border: 1px solid var(--jd-glass-border); }
.arch button { all: unset; cursor: pointer; padding: 6px 14px; border-radius: 7px; font-size: 13px; font-weight: 600; font-family: var(--vp-font-family-mono); color: var(--vp-c-text-2); }
.arch button.on { background: var(--vp-c-brand-1); color: var(--vp-button-brand-text); }
.arch button:focus-visible, .tabs button:focus-visible, .copy:focus-visible { outline: 2px solid var(--jd-c2); outline-offset: 2px; }
.tabs { display: flex; gap: 4px; padding: 10px 14px 0; overflow-x: auto; overflow-y: hidden; scrollbar-width: thin; border-bottom: 1px solid var(--jd-glass-border); }
.tabs button { all: unset; cursor: pointer; white-space: nowrap; padding: 10px 14px; font-size: 14px; font-weight: 600; color: var(--vp-c-text-2); border-bottom: 2px solid transparent; margin-bottom: -1px; transition: color .2s; }
.tabs button:hover { color: var(--vp-c-text-1); }
.tabs button.on { color: var(--vp-c-brand-1); border-bottom-color: var(--vp-c-brand-1); }
.body { padding: 22px 20px 20px; min-height: 250px; }
.note { margin: 0 0 16px; font-size: 14.5px; color: var(--vp-c-text-2); }
.dls { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 18px; min-height: 48px; }
.dl { display: inline-flex; align-items: center; gap: 10px; padding: 11px 16px; border-radius: 12px; font-size: 14px; font-weight: 600; text-decoration: none; color: var(--vp-c-text-1); background: var(--vp-c-bg-soft); border: 1px solid var(--jd-glass-border); transition: border-color .2s, transform .2s; word-break: break-all; }
a.dl:hover { border-color: var(--jd-c2); transform: translateY(-1px); }
.dl small { color: var(--vp-c-text-3); font-weight: 500; }
.cmd { display: flex; align-items: stretch; border-radius: 12px; background: #0e0f14; border: 1px solid var(--jd-glass-border); overflow: hidden; }
.cmd code { flex: 1; min-width: 0; padding: 14px 16px; overflow-x: auto; white-space: nowrap; font-family: var(--vp-font-family-mono); font-size: 13.5px; color: #e8e9f0 !important; background: none !important; }
.ln { display: block; }
.pr { color: #6fd3a5; user-select: none; margin-right: 6px; }
.copy { all: unset; cursor: pointer; display: inline-flex; align-items: center; gap: 7px; padding: 0 16px; font-size: 13px; font-weight: 600; color: #c9a8f4; border-left: 1px solid rgba(255,255,255,.08); transition: background .2s; }
.copy:hover { background: rgba(168,119,234,.16); }
.foot { margin: 18px 0 0; font-size: 13px; line-height: 1.7; color: var(--vp-c-text-2); }
.foot a { color: var(--vp-c-brand-1); }
@media (max-width: 560px) { .body { padding: 18px 14px; } .dl { width: 100%; } .copy span { display: none; } }
@media (prefers-reduced-motion: reduce) { .skel { animation: none; } }
</style>
