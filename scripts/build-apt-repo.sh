#!/usr/bin/env bash
# Arma el repositorio APT de Jaiden (lo publica GitHub Pages en
# https://beresiartejuan.github.io/jaiden/apt; ver .github/workflows/pages.yml y docs/RELEASING.md).
#
# Uso: scripts/build-apt-repo.sh <carpeta-de-salida>
#
# Descarga los .deb de las últimas APT_KEEP_RELEASES releases publicadas (sin borradores ni
# pre-releases) y deja en <carpeta-de-salida>:
#
#   dists/stable/Release, InRelease (firma en claro), Release.gpg (firma separada)
#   dists/stable/main/binary-{amd64,arm64}/Packages(.gz)
#   dists/stable/main/binary-<arch>/by-hash/{SHA512,SHA256}/<hash> (Acquire-By-Hash: copias de los índices
#     nuevos y de los del despliegue anterior, descargados del sitio en vivo)
#   pool/main/j/jaiden/*.deb
#   jaiden.gpg (clave pública binaria, para signed-by) y jaiden.asc (la misma, armada)
#
# Variables:
#   APT_GPG_PRIVATE_KEY   clave privada GPG armada (obligatoria)
#   APT_GPG_PASSPHRASE    su frase de paso (opcional)
#   GH_REPO               dueño/repo (por defecto beresiartejuan/jaiden); gh usa GH_TOKEN si existe
#   APT_KEEP_RELEASES     cuántas releases conservar (por defecto 3)
#   APT_PREVIOUS_URL      base del repositorio en vivo, de donde se bajan los índices anteriores para
#                         by-hash (por defecto https://beresiartejuan.github.io/jaiden/apt; "" lo desactiva)
#   APT_DEB_DIR           usar los .deb de esta carpeta en vez de descargarlos (pruebas locales)
#
# Requisitos: curl, gh, gpg, apt-ftparchive (paquete apt-utils), dpkg-deb, gzip.
set -euo pipefail

out="${1:-}"
repo="${GH_REPO:-beresiartejuan/jaiden}"
keep="${APT_KEEP_RELEASES:-3}"
pkg=jaiden
suite=stable
component=main
archs=(amd64 arm64)
previous_url="${APT_PREVIOUS_URL-https://beresiartejuan.github.io/jaiden/apt}"

fail() { echo "✗ $*" >&2; exit 1; }
info() { echo "→ $*"; }

[[ -n "$out" ]] || fail "Uso: $0 <carpeta-de-salida>"
[[ -n "${APT_GPG_PRIVATE_KEY:-}" ]] || fail "Falta APT_GPG_PRIVATE_KEY (clave GPG armada para firmar el repositorio)."
[[ "$keep" =~ ^[1-9][0-9]*$ ]] || fail "APT_KEEP_RELEASES debe ser un número positivo."
for t in gpg apt-ftparchive dpkg-deb gzip; do
  command -v "$t" >/dev/null || fail "Falta $t (apt-ftparchive está en el paquete apt-utils)."
done
[[ -n "${APT_DEB_DIR:-}" ]] || command -v gh >/dev/null || fail "Falta gh (GitHub CLI)."

mkdir -p "$out"
out="$(cd "$out" && pwd)"
pool="pool/$component/${pkg:0:1}/$pkg"
rm -rf "$out/dists" "$out/pool"
mkdir -p "$out/$pool"

# ---------------------------------------------------------------- clave GPG (temporal)
GNUPGHOME="$(mktemp -d)"
export GNUPGHOME
chmod 700 "$GNUPGHOME"
cleanup() {
  gpgconf --kill gpg-agent >/dev/null 2>&1 || true
  rm -rf -- "$GNUPGHOME"
}
trap cleanup EXIT

printf '%s\n' "$APT_GPG_PRIVATE_KEY" | gpg --batch --quiet --import 2>/dev/null \
  || fail "No se pudo importar APT_GPG_PRIVATE_KEY (¿es la salida de gpg --armor --export-secret-keys?)."
fpr="$(gpg --batch --with-colons --list-secret-keys | awk -F: '$1 == "fpr" { print $10; exit }')"
[[ -n "$fpr" ]] || fail "APT_GPG_PRIVATE_KEY no contiene una clave secreta."
info "Clave de firma: $fpr"

sign() { # sign <opciones de gpg...>
  local args=(--batch --yes --pinentry-mode loopback --local-user "$fpr" --digest-algo SHA512)
  if [[ -n "${APT_GPG_PASSPHRASE:-}" ]]; then
    printf '%s' "$APT_GPG_PASSPHRASE" | gpg "${args[@]}" --passphrase-fd 0 "$@"
  else
    gpg "${args[@]}" --passphrase '' "$@"
  fi
}

# ---------------------------------------------------------------- paquetes
if [[ -n "${APT_DEB_DIR:-}" ]]; then
  info "Paquetes locales de $APT_DEB_DIR"
  cp -- "$APT_DEB_DIR"/*.deb "$out/$pool/"
else
  mapfile -t tags < <(gh release list --repo "$repo" --exclude-drafts --exclude-pre-releases \
    --limit "$keep" --json tagName --jq '.[].tagName')
  [[ ${#tags[@]} -gt 0 ]] || fail "No hay releases publicadas en $repo."
  for tag in "${tags[@]}"; do
    info "Descargando los .deb de $tag"
    gh release download "$tag" --repo "$repo" --pattern '*.deb' --dir "$out/$pool" --clobber \
      || fail "No se pudieron descargar los .deb de $tag."
  done
fi

shopt -s nullglob
debs=("$out/$pool"/*.deb)
[[ ${#debs[@]} -gt 0 ]] || fail "No se encontró ningún .deb."
for deb in "${debs[@]}"; do
  name="$(dpkg-deb -f "$deb" Package)"
  arch="$(dpkg-deb -f "$deb" Architecture)"
  ver="$(dpkg-deb -f "$deb" Version)"
  [[ "$name" == "$pkg" ]] || fail "$(basename "$deb"): el paquete se llama «$name», no «$pkg»."
  [[ " ${archs[*]} " == *" $arch "* ]] || fail "$(basename "$deb"): arquitectura inesperada «$arch»."
  echo "  $name $ver $arch"
done

# ---------------------------------------------------------------- índices
cd "$out"
for arch in "${archs[@]}"; do
  dir="dists/$suite/$component/binary-$arch"
  mkdir -p "$dir"
  apt-ftparchive --arch "$arch" packages "pool/$component" > "$dir/Packages"
  gzip -9nkf "$dir/Packages"
  grep -q "^Package: $pkg$" "$dir/Packages" || echo "  (aviso: no hay paquetes para $arch)"
done

# Acquire-By-Hash: GitHub Pages cachea cada archivo 10 minutos en su CDN, así que justo tras un
# despliegue apt puede recibir un InRelease nuevo con un Packages viejo (o al revés). Con by-hash
# pide cada índice por su hash y nunca ve un desajuste. Como cada despliegue reemplaza el sitio
# entero, se guardan también los índices del despliegue anterior (los que pediría un InRelease viejo
# en caché).
# apt pide el hash más fuerte que anuncia el Release (SHA512); SHA256 queda por compatibilidad.
by_hash() { # by_hash <archivo> <carpeta binary-<arch>/by-hash>
  local algo h
  for algo in SHA512 SHA256; do
    h="$("${algo,,}sum" "$1" | cut -d' ' -f1)"
    mkdir -p "$2/$algo"
    cp -f -- "$1" "$2/$algo/$h"
  done
}

valid_index() { # valid_index <Packages|Packages.gz> <archivo>
  if [[ "$1" == Packages.gz ]]; then gzip -t "$2" 2>/dev/null; else grep -q '^Package: ' "$2"; fi
}

prev_dir="$(mktemp -d)"
for arch in "${archs[@]}"; do
  dir="dists/$suite/$component/binary-$arch"
  hashdir="$dir/by-hash"
  by_hash "$dir/Packages" "$hashdir"
  by_hash "$dir/Packages.gz" "$hashdir"
  if [[ -z "$previous_url" ]]; then
    continue
  fi
  for f in Packages Packages.gz; do
    url="${previous_url%/}/$dir/$f"
    old="$prev_dir/$arch-$f"
    if curl -fsSL --retry 2 --max-time 60 -o "$old" "$url" 2>/dev/null && valid_index "$f" "$old"; then
      by_hash "$old" "$hashdir"
      info "by-hash: conservado $arch/$f del despliegue anterior"
    else
      echo "  (aviso: no se pudo bajar $url; sigo sin los índices anteriores de $arch/$f)"
    fi
  done
done
rm -rf -- "$prev_dir"

release_tmp="$(mktemp)"
apt-ftparchive \
  -o APT::FTPArchive::Release::Origin=Jaiden \
  -o APT::FTPArchive::Release::Label=Jaiden \
  -o APT::FTPArchive::Release::Suite="$suite" \
  -o APT::FTPArchive::Release::Codename="$suite" \
  -o APT::FTPArchive::Release::Architectures="${archs[*]}" \
  -o APT::FTPArchive::Release::Components="$component" \
  -o APT::FTPArchive::Release::Acquire-By-Hash=yes \
  -o APT::FTPArchive::Release::Description="Jaiden, cuaderno de matemáticas de escritorio" \
  release "dists/$suite" > "$release_tmp"
grep -q '^Acquire-By-Hash: yes$' "$release_tmp" || fail "El Release no tiene Acquire-By-Hash: yes."
mv "$release_tmp" "dists/$suite/Release"
chmod 644 "dists/$suite/Release"

sign --clearsign --output "dists/$suite/InRelease" "dists/$suite/Release"
sign --armor --detach-sign --output "dists/$suite/Release.gpg" "dists/$suite/Release"
gpg --batch --quiet --verify "dists/$suite/InRelease" 2>/dev/null || fail "La firma de InRelease no verifica."
gpg --batch --quiet --verify "dists/$suite/Release.gpg" "dists/$suite/Release" 2>/dev/null || fail "La firma de Release.gpg no verifica."

gpg --batch --export "$fpr" > jaiden.gpg
gpg --batch --armor --export "$fpr" > jaiden.asc

cat > index.html <<'HTML'
<!doctype html>
<html lang="es"><meta charset="utf-8"><title>Repositorio APT de Jaiden</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<body style="font-family: system-ui, sans-serif; max-width: 40rem; margin: 3rem auto; padding: 0 1rem; line-height: 1.5">
<h1>Repositorio APT de Jaiden</h1>
<p>Este es el repositorio de paquetes de Jaiden para Debian, Ubuntu y derivados.
Cómo añadirlo: <a href="../guia/descargar#instalar-con-apt-debian-ubuntu">Descargar → Instalar con apt</a>.</p>
<p>Clave de firma: <a href="jaiden.asc">jaiden.asc</a> (binaria: <a href="jaiden.gpg">jaiden.gpg</a>).</p>
</body></html>
HTML

info "Repositorio APT listo en $out (${#debs[@]} paquetes)."
