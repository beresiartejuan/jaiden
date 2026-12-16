# Publicar una versión

Cómo sale una versión de Jaiden: qué hace cada flujo de GitHub Actions, en qué orden, qué claves
intervienen y qué secretos necesita el repositorio. El diseño de las actualizaciones dentro de la app
está en [ARCHITECTURE.md → Actualizaciones](ARCHITECTURE.md#actualizaciones).

## Resumen

1. Sube la versión en `package.json`, `src-tauri/Cargo.toml` (y `Cargo.lock`) y `src-tauri/tauri.conf.json`,
   mueve la sección «Sin publicar» de `CHANGELOG.md` y `website/novedades.md` a la versión nueva y haz commit.
2. Crea y sube el tag: `git tag v0.9.0 && git push origin main v0.9.0`.
3. `release.yml` hace el resto. Al terminar, la release tiene los paquetes, la web y `/apt` están
   actualizados y `latest.json` anuncia la versión a las apps instaladas.

## El flujo `release.yml`

Se dispara con un tag `v*` (o a mano, con `workflow_dispatch` y un tag existente).

| Orden | Job | Qué hace |
|---|---|---|
| 1 | `checks` | Reutiliza `checks.yml`: `pnpm check`, `pnpm test`, `pnpm build`, `cargo fmt --check`, `cargo clippy`, `cargo test`. |
| 2 | `create-release` | Crea la release de GitHub (publicada, no borrador) si no existe. |
| 3 | `build-linux` (x86_64 y aarch64) | Comprueba que existen los secretos de firma, que `tauri.conf.json` tiene la clave pública real y que el tag coincide con la versión; compila `.deb`, `.rpm`, AppImage y `.tar.gz` + `PKGBUILD`, firma el AppImage para el updater (`.AppImage.sig`) y sube todo con `SHA256SUMS-<arch>.txt`. |
| 3 | `build-windows` (x86_64) | En paralelo a `build-linux`: llama a `windows-build.yml` con `publish: true` (ver «Windows»). Sube `Jaiden_<v>_x64-setup.exe`, su `.sig` y `SHA256SUMS-windows-x86_64.txt`. |
| 4 | `apt-repo` | Llama a `pages.yml` (flujo reutilizable): compila la web y arma el repositorio APT con los `.deb` recién subidos, y despliega GitHub Pages. Falla si falta la clave GPG. |
| 5 | `latest-json` | Espera también a `build-windows`. Descarga los `.AppImage.sig` y el `-setup.exe.sig`, genera `latest.json` con `scripts/latest-json.mjs` y lo sube a la release. |

**Por qué este orden.** `latest.json` es lo que ven las apps instaladas
(`https://github.com/beresiartejuan/jaiden/releases/latest/download/latest.json`), así que va
**lo último**: cuando una app se entera de la versión nueva, ya existen los AppImage que descargará
(canal updater), el repositorio APT ya la tiene (canal apt, cuyo aviso dice «sudo apt upgrade») y la
release ya tiene los paquetes (canal manual). Mientras la release se construye, `latest/download/latest.json`
da 404 (la release nueva aún no lo tiene): la comprobación automática falla en silencio y se
reintenta al día siguiente. Si un job falla, se vuelve a lanzar con «Re-run failed jobs»; todos los pasos
se pueden repetir (`--clobber`).

El repositorio APT conserva los `.deb` de las **3 últimas** releases publicadas (`APT_KEEP_RELEASES`
en `scripts/build-apt-repo.sh`), así que `apt install jaiden=<versión>` permite volver atrás un poco.

## Windows

`windows-build.yml` (runner `windows-latest`, x86_64) compila con `pnpm tauri build --bundles nsis`
un instalador **NSIS** por usuario (`installMode: currentUser`, sin permisos de administrador),
en español e inglés (según el idioma del sistema), que registra la asociación `.jaiden` y descarga
el bootstrapper de WebView2 si hace falta. `Jaiden_<v>_x64-setup.exe` y su `.exe.sig` (clave del
updater, los mismos secretos `TAURI_SIGNING_PRIVATE_KEY(_PASSWORD)`) salen de `createUpdaterArtifacts`.
`tauri.conf.json` lista `nsis` junto a los destinos de Linux: cada sistema solo construye los
suyos (el bundler ignora los demás con un aviso) y los jobs de Linux pasan `--bundles` explícito.

**Sin firma Authenticode.** El `.exe` no lleva certificado de código: Windows SmartScreen mostrará
«Windows protegió su PC» y el usuario debe elegir «Más información → Ejecutar de todas formas».
Se reduce con reputación (descargas) o comprando un certificado; no hay nada que configurar hoy.
Las sumas están en `SHA256SUMS-windows-x86_64.txt`.

**Updater en Windows.** `latest.json` incluye la plataforma `windows-x86_64` con el `-setup.exe`
y la firma minisign de su `.sig` (`scripts/latest-json.mjs`; si falta, falla y no se publica nada).
Tauri descarga el instalador, verifica la firma y lo ejecuta en modo pasivo; al ser por usuario no
pide elevación. Esa firma (minisign) es independiente de Authenticode: la app solo instala lo firmado
con la clave del updater, aunque SmartScreen no lo conozca.

**Modo de prueba.** Actions → «Instalador de Windows» → Run workflow, eligiendo la rama:
construye el instalador y lo deja como artifact `jaiden-windows-x86_64` (14 días). No crea la
release, no sube nada a ninguna release ni toca `latest.json`. Sin el secreto de firma construye
igual, sin `.sig`. Úsalo antes de crear el tag de una versión que cambie el empaquetado.

`checks.yml` también ejecuta `cargo clippy -D warnings` y `cargo test` en `windows-latest`
(`rust-windows`); es parte de `checks`, así que un fallo ahí bloquea la release igual que en Linux.

**E2E en Windows: pendiente.** `e2e.yml` solo corre en Linux. Para Windows haría falta `tauri-driver`
con `msedgedriver` de la versión de la WebView2 del runner, y adaptar `e2e/wdio.conf.js` y
`scripts/e2e.sh` (binario `jaiden.exe`, aislamiento por `APPDATA`/`LOCALAPPDATA` en vez de `XDG_*`/`HOME`,
sin `xvfb` ni D-Bus, y las rutas `JAIDEN_E2E_*_DIR` de los specs). No es requisito de release.

## `pages.yml`: la web y el repositorio APT

Cada despliegue de GitHub Pages **reemplaza el sitio entero**, así que `pages.yml` siempre vuelve a
armar `/apt` (descarga los `.deb` con `gh release download`; los permisos `contents: read` bastan
en un repositorio público). Se ejecuta:

- al hacer push a `main` que toque `website/`, `scripts/build-apt-repo.sh` o el propio flujo;
- a mano (`workflow_dispatch`);
- desde `release.yml` (`workflow_call`, con `require-apt: true`).

**GitHub Pages ignora un segundo despliegue del mismo commit.** El commit que sube la versión
toca `website/` (novedades), así que su push dispararía un despliegue *antes* de que exista la
release, con `/apt` todavía sin la versión nueva; el despliegue posterior de `release.yml` sería
del mismo commit y Pages lo descartaría (pasó en la 0.9.0). Por eso el job `gate` de `pages.yml`
no despliega un push cuyo `package.json` anuncia una versión sin release publicada: esa web la
publica `release.yml`.

Si falta el secreto `APT_GPG_PRIVATE_KEY`, en los dos primeros casos la web se publica igual **sin**
`/apt` (con un aviso en el resumen del flujo); en una release, el job falla. Por eso el secreto
tiene que existir siempre: un push de documentación sin él borraría el repositorio APT publicado.

Estructura publicada en `https://beresiartejuan.github.io/jaiden/apt/`:

```
apt/
├── jaiden.gpg, jaiden.asc        # clave pública (binaria, para signed-by; y armada)
├── index.html                    # enlace a la guía de instalación
├── dists/stable/{Release,InRelease,Release.gpg}
├── dists/stable/main/binary-{amd64,arm64}/Packages(.gz)
├── dists/stable/main/binary-{amd64,arm64}/by-hash/{SHA512,SHA256}/<hash>   # Acquire-By-Hash
└── pool/main/j/jaiden/Jaiden_<versión>_{amd64,arm64}.deb
```

**Acquire-By-Hash.** GitHub Pages sirve cada archivo con `cache-control: max-age=600`, así que justo
tras un despliegue un cliente podía recibir un `InRelease` nuevo con un `Packages` viejo en la
caché del CDN (o al revés): desajuste de hash y `apt upgrade` fallaba (se arregla repitiendo
pasados unos minutos). El `Release` lleva `Acquire-By-Hash: yes` (antes de firmar, así que la firma
cubre el archivo final) y `build-apt-repo.sh` copia `Packages` y `Packages.gz` de cada arquitectura a
`by-hash/SHA512/<hash>` y `by-hash/SHA256/<hash>` (apt pide el hash más fuerte, SHA512). Como el
despliegue reemplaza el sitio entero, el script también descarga los `Packages(.gz)` del sitio en vivo
(`APT_PREVIOUS_URL`, por defecto `https://beresiartejuan.github.io/jaiden/apt`; vacía lo desactiva) y los
guarda por hash: un cliente con el `InRelease` anterior en caché encuentra el índice que pide. Si la
descarga falla, avisa y sigue sin ellos (el primer despliegue no tiene anterior). Solo se conserva la
generación inmediatamente anterior, que cubre la ventana de caché de 10 minutos.

Probarlo en local, sin tocar el sistema (con una clave GPG de prueba):

```bash
APT_GPG_PRIVATE_KEY="$(cat prueba.asc)" APT_GPG_PASSPHRASE=… scripts/build-apt-repo.sh /tmp/apt
# o con .deb locales: APT_DEB_DIR=src-tauri/target/release/bundle/deb …
```

y consultarlo con apt sin tocar el sistema (sin root):

```bash
mkdir -p /tmp/www/jaiden && ln -s /tmp/apt /tmp/www/jaiden/apt
(cd /tmp/www && python3 -m http.server 8799 --bind 127.0.0.1 &)
A=/tmp/aptsandbox; mkdir -p $A/etc/apt/sources.list.d $A/state/lists/partial $A/cache/archives/partial
cp /var/lib/dpkg/status $A/status
curl -fsSL http://127.0.0.1:8799/jaiden/apt/jaiden.gpg -o $A/jaiden.gpg
echo "deb [signed-by=$A/jaiden.gpg] http://127.0.0.1:8799/jaiden/apt stable main" > $A/sources.list
O="-o Dir::Etc=$A/etc/apt -o Dir::Etc::sourcelist=$A/sources.list -o Dir::Etc::sourceparts=$A/etc/apt/sources.list.d \
   -o Dir::State=$A/state -o Dir::State::status=$A/status -o Dir::Cache=$A/cache -o Debug::NoLocking=1"
apt-get $O update && apt-cache $O policy jaiden && apt-get $O --print-uris -y install jaiden
```

## Las dos claves

Hay dos claves independientes, con dueños y consecuencias distintas. Ninguna parte privada va al
repositorio: solo a los secretos de GitHub y a tu copia de seguridad.

### 1. Clave del updater (minisign, Tauri)

Firma los AppImage y el instalador de Windows. La app instalada lleva la parte pública (`plugins.updater.pubkey` en
`tauri.conf.json`) y solo instala un archivo firmado con la privada **y para la versión anunciada**
(`requireSignedVersion`: la firma incluye la versión, así un `latest.json` manipulado no puede
ofrecer una versión vieja con un número nuevo).

> **Importante.** Si pierdes la clave privada o su contraseña, **las apps instaladas no podrán
> actualizarse nunca más** desde la app: habría que publicar una versión con otra clave pública y cada
> usuario tendría que descargarla a mano. Guarda `~/.tauri/jaiden.key` y su contraseña en un gestor de
> contraseñas y en una copia fuera del equipo.

Crearla (una sola vez):

```bash
pnpm tauri signer generate -w ~/.tauri/jaiden.key      # pide una contraseña (úsala)
scripts/set-updater-pubkey.sh ~/.tauri/jaiden.key.pub  # escribe la pública en tauri.conf.json
git commit -am "Clave pública del updater"
gh secret set TAURI_SIGNING_PRIVATE_KEY < ~/.tauri/jaiden.key
gh secret set TAURI_SIGNING_PRIVATE_KEY_PASSWORD       # pega la contraseña
```

Mientras `tauri.conf.json` tenga el marcador `PENDIENTE: …`, la app nunca intenta instalar (el AppImage
solo avisa, como un paquete instalado a mano) y `release.yml` se niega a publicar.

Compilar sin la clave: `pnpm tauri dev`, `pnpm tauri build --no-bundle`, `cargo test`, `pnpm e2e` y
`checks.yml` no la necesitan. `pnpm tauri build` **con** empaquetado sí, porque
`createUpdaterArtifacts` firma el AppImage (sin clave termina con «A public key has been found, but
no private key»): en local, exporta `TAURI_SIGNING_PRIVATE_KEY` (ruta o contenido) y
`TAURI_SIGNING_PRIVATE_KEY_PASSWORD`, o desactiva la firma con
`pnpm tauri build --config '{"bundle":{"createUpdaterArtifacts":false}}'`.

### 2. Clave del repositorio APT (GPG)

Firma `InRelease` y `Release.gpg`. Los usuarios la descargan una vez a `/etc/apt/keyrings/jaiden.gpg`
y apt solo confía en ella para este repositorio (`signed-by`).

Crearla (una sola vez):

```bash
gpg --quick-gen-key "Jaiden APT <TU-CORREO>" ed25519 sign 0      # 0 = no caduca (ver «Rotación»)
FPR=$(gpg --list-secret-keys --with-colons "Jaiden APT" | awk -F: '$1=="fpr"{print $10; exit}')
gpg --armor --export-secret-keys "$FPR" | gh secret set APT_GPG_PRIVATE_KEY
gh secret set APT_GPG_PASSPHRASE                                 # la frase de paso de la clave
# Copia de seguridad y certificado de revocación, fuera del equipo:
gpg --armor --export-secret-keys "$FPR" > jaiden-apt-secreta.asc
gpg --output jaiden-apt-revocacion.asc --gen-revoke "$FPR"
```

`APT_GPG_PASSPHRASE` puede quedar vacío si la clave no tiene frase de paso (no recomendado).

**Rotación.** Los usuarios tienen la clave pública copiada en su sistema, así que cambiarla les
obliga a volver a ejecutar la línea `curl … | sudo tee /etc/apt/keyrings/jaiden.gpg`. Por eso la
clave se crea sin caducidad (si caduca, `apt update` empieza a fallar para todos hasta que la
descarguen de nuevo; si le pones caducidad, extiéndela antes con `gpg --quick-set-expire "$FPR" 2y`
y vuelve a desplegar: los usuarios igual tienen que volver a descargar la clave pública).
Para rotarla (por ejemplo, si se filtró):

1. Crea la clave nueva como arriba y reemplaza `APT_GPG_PRIVATE_KEY` y `APT_GPG_PASSPHRASE`.
2. Ejecuta `pages.yml` a mano: `/apt` queda firmado con la clave nueva y `jaiden.gpg` es la nueva.
3. Si la anterior se filtró, publica su certificado de revocación.
4. Avisa en las novedades, el README y la página de descarga de que hay que volver a ejecutar la línea
   de la clave; hasta entonces `apt update` dirá `NO_PUBKEY` para este repositorio.

## Secretos del repositorio

| Secreto | Para qué | Obligatorio |
|---|---|---|
| `TAURI_SIGNING_PRIVATE_KEY` | Firmar el AppImage y el instalador de Windows (contenido de `~/.tauri/jaiden.key`) | Sí, para cada release |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | Contraseña de esa clave | Si la clave tiene contraseña |
| `APT_GPG_PRIVATE_KEY` | Firmar el repositorio APT (clave armada) | Sí, para cada release y cada despliegue de la web |
| `APT_GPG_PASSPHRASE` | Frase de paso de la clave GPG | Si la clave tiene frase de paso |

## Ajuste único: desplegar Pages desde un tag

`release.yml` despliega GitHub Pages desde el tag (`refs/tags/v…`), y el entorno `github-pages`
solo permite `main` por defecto. Hay que permitir los tags de versión una vez: **Settings →
Environments → github-pages → Deployment branches and tags → Add deployment branch or tag rule →
Tag, `v*`**. O con `gh`:

```bash
gh api -X POST repos/beresiartejuan/jaiden/environments/github-pages/deployment-branch-policies \
  -f name='v*' -f type=tag
```

Sin esa regla, el job `apt-repo` falla con «Tag "v0.9.0" is not allowed to deploy to github-pages»;
los paquetes ya estarán subidos y `latest.json` no se publica (nadie recibe el aviso): añade la regla
y relanza los jobs fallidos.

## Qué se comprueba solo en la primera release real

- Que los secretos existen y la firma funciona en los runners (x86_64, aarch64 y Windows).
- Que el instalador de Windows se instala, se abre `.jaiden` con doble clic y el updater lo actualiza (probar con dos versiones consecutivas).
- Que el job `apt-repo` puede desplegar desde el tag (regla de arriba) y que
  `https://beresiartejuan.github.io/jaiden/apt/dists/stable/InRelease` responde.
- Que `latest.json` queda en `releases/latest/download/latest.json`.
- El primer aviso de actualización real llegará con la versión siguiente a la 0.9.0: las versiones
  anteriores a 0.9 no tienen updater.
