#!/usr/bin/env bash
# Escribe la clave pública del updater en src-tauri/tauri.conf.json (plugins.updater.pubkey).
#
# Uso: scripts/set-updater-pubkey.sh <ruta-al-.pub>
#   El .pub lo crea `pnpm tauri signer generate -w ~/.tauri/jaiden.key` (→ ~/.tauri/jaiden.key.pub).
#   Solo la clave PÚBLICA va al repositorio; la privada va en el secreto TAURI_SIGNING_PRIVATE_KEY.
#   Ver docs/RELEASING.md.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
conf="$root/src-tauri/tauri.conf.json"
pub="${1:-}"

fail() { echo "✗ $*" >&2; exit 1; }
[[ -n "$pub" ]] || fail "Uso: $0 <ruta-al-.pub>"
[[ -f "$pub" ]] || fail "No existe $pub"
case "$pub" in
  *.pub) ;;
  *) fail "$pub no termina en .pub: ¿es la clave privada? Nunca la pongas en tauri.conf.json." ;;
esac

python3 - "$conf" "$pub" <<'EOF'
import base64, json, sys
conf, pub = sys.argv[1], sys.argv[2]
key = open(pub, encoding="utf-8").read().strip()
try:
    text = base64.b64decode(key, validate=True).decode("utf-8")
except Exception:
    sys.exit("✗ El archivo no contiene una clave en base64 (debe ser el .pub de `tauri signer generate`).")
lines = text.splitlines()
if len(lines) < 2 or not lines[0].startswith("untrusted comment: minisign public key") or not lines[1].startswith("RW"):
    sys.exit("✗ No es una clave pública minisign (¿pasaste la clave privada?).")
with open(conf, encoding="utf-8") as f:
    c = json.load(f)
c.setdefault("plugins", {}).setdefault("updater", {})["pubkey"] = key
with open(conf, "w", encoding="utf-8") as f:
    f.write(json.dumps(c, indent=2, ensure_ascii=False) + "\n")
print(f"✓ Clave pública {lines[0].rsplit(' ', 1)[-1]} escrita en {conf}")
EOF
