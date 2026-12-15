#!/usr/bin/env bash
# Pruebas de extremo a extremo (E2E) de Jaiden: compila el binario real sin empaquetar y lo maneja
# con WebdriverIO a través de tauri-driver + WebKitWebDriver (solo Linux).
#
# Uso: scripts/e2e.sh [--release] [--no-build] [-- <argumentos de wdio, p. ej. --spec specs/calculo.e2e.js>]
#   --release   prueba el perfil release (por defecto, debug: compila más rápido)
#   --no-build  no recompila; usa el binario que ya exista
#
# Variables: WEBKIT_WEBDRIVER (ruta de WebKitWebDriver si no está en el PATH), TAURI_DRIVER,
# JAIDEN_E2E_KEEP=1 (conserva la carpeta temporal para inspeccionarla).
#
# Aislamiento: todo (config.json, ai.json, recuperación, caché de WebKit) va a una carpeta temporal
# que se borra al terminar; ver e2e/wdio.conf.js.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
profile=debug
build=1
wdio_args=()
while [[ $# -gt 0 ]]; do
  case "$1" in
    --release) profile=release ;;
    --no-build) build=0 ;;
    --) shift; wdio_args=("$@"); break ;;
    -h|--help) sed -n '2,13p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) wdio_args+=("$1") ;;
  esac
  shift
done

fail() { echo "✗ $*" >&2; exit 1; }
info() { echo "→ $*"; }

# ---------------------------------------------------------------- requisitos
[[ "$(uname -s)" == Linux ]] || fail "Las pruebas E2E solo funcionan en Linux (tauri-driver no tiene driver nativo en macOS)."
command -v node >/dev/null || fail "Falta Node.js (24 o posterior)."
command -v pnpm >/dev/null || fail "Falta pnpm: https://pnpm.io/installation"
command -v cargo >/dev/null || fail "Falta Rust (cargo): https://rustup.rs"

if [[ -z "${TAURI_DRIVER:-}" ]]; then
  if command -v tauri-driver >/dev/null; then TAURI_DRIVER="$(command -v tauri-driver)"
  elif [[ -x "$HOME/.cargo/bin/tauri-driver" ]]; then TAURI_DRIVER="$HOME/.cargo/bin/tauri-driver"
  else fail "Falta tauri-driver. Instálalo con:  cargo install tauri-driver --locked"
  fi
fi
export TAURI_DRIVER

if [[ -n "${WEBKIT_WEBDRIVER:-}" ]]; then
  [[ -x "$WEBKIT_WEBDRIVER" ]] || fail "WEBKIT_WEBDRIVER=$WEBKIT_WEBDRIVER no es un ejecutable."
elif ! command -v WebKitWebDriver >/dev/null; then
  fail "Falta WebKitWebDriver. En Debian/Ubuntu:  sudo apt install webkit2gtk-driver   (o define WEBKIT_WEBDRIVER con su ruta)"
fi

# Sin pantalla (CI, SSH): Xvfb.
xvfb=()
if [[ -z "${DISPLAY:-}" && -z "${WAYLAND_DISPLAY:-}" ]]; then
  command -v xvfb-run >/dev/null || fail "No hay pantalla (DISPLAY vacío) y falta xvfb-run. Instálalo con:  sudo apt install xvfb"
  xvfb=(xvfb-run -a --server-args="-screen 0 1280x1024x24")
  export GDK_BACKEND=x11
  info "Sin pantalla: se usa Xvfb."
fi

# ---------------------------------------------------------------- compilación
app="$root/src-tauri/target/$profile/jaiden"
if [[ $build == 1 ]]; then
  info "Compilando Jaiden ($profile, sin empaquetar)…"
  flags=(--no-bundle)
  [[ $profile == debug ]] && flags+=(--debug)
  (cd "$root" && pnpm tauri build "${flags[@]}")
fi
[[ -x "$app" ]] || fail "No existe $app (quita --no-build para compilarlo)."
export JAIDEN_E2E_APP="$app"

if [[ ! -d "$root/e2e/node_modules" ]]; then
  info "Instalando las dependencias de e2e/…"
  pnpm --dir "$root/e2e" install --frozen-lockfile
fi

# ---------------------------------------------------------------- carpeta temporal
tmp="$(mktemp -d "${TMPDIR:-/tmp}/jaiden-e2e-XXXXXX")"
export JAIDEN_E2E_TMP="$tmp"
cleanup() {
  if [[ "${JAIDEN_E2E_KEEP:-}" == 1 ]]; then
    echo "Carpeta temporal conservada: $tmp"
  elif [[ -n "$tmp" && -d "$tmp" && "$(basename "$tmp")" == jaiden-e2e-* ]]; then
    rm -rf -- "$tmp"
  fi
}
trap cleanup EXIT
trap 'exit 130' INT TERM

# ---------------------------------------------------------------- pruebas
info "Ejecutando las pruebas E2E (tauri-driver: $TAURI_DRIVER)…"
start=$SECONDS
status=0
(cd "$root/e2e" && "${xvfb[@]}" pnpm exec wdio run wdio.conf.js "${wdio_args[@]}") || status=$?
if [[ $status == 0 ]]; then
  echo "✓ Pruebas E2E superadas en $((SECONDS - start)) s."
else
  echo "✗ Fallaron las pruebas E2E (código $status)." >&2
fi
exit "$status"
