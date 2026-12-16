//! Actualizaciones: quién actualiza esta instalación y, solo si es la propia app, la descarga.
//!
//! El canal depende de cómo se instaló Jaiden, para que la app nunca choque con el gestor de
//! paquetes:
//!
//! | Instalación                         | Canal     | La app…                                    |
//! |-------------------------------------|-----------|--------------------------------------------|
//! | AppImage                            | `updater` | descarga, verifica la firma e instala      |
//! | .deb con el repositorio APT         | `apt`     | solo avisa (se actualiza con apt)          |
//! | .deb/.rpm manual, tar.gz, compilada | `manual`  | solo avisa (enlace a la página de descarga)|
//! | Windows, instalador NSIS            | `updater` | descarga, verifica la firma e instala      |
//! | Windows, exe suelto o compilado     | `manual`  | solo avisa                                 |
//! | macOS (futuro)                      | `updater` | descarga, verifica la firma e instala      |
//!
//! El tipo de paquete lo graba el empaquetador de Tauri en el binario
//! (`tauri::utils::platform::bundle_type`). La comprobación usa siempre el plugin updater (el mismo
//! `latest.json` para todos); la instalación solo se permite en el canal `updater`, y lo decide
//! este módulo, no el webview (el plugin no tiene permisos en las capabilities).
//!
//! En Windows el empaquetador marca igual el `.exe` de `target/release` que se copia al instalador,
//! así que además se mira dónde está el ejecutable: solo una copia instalada por NSIS (con su
//! `uninstall.exe` al lado, o bajo `%LOCALAPPDATA%`/Program Files) se actualiza sola. Allí el
//! plugin lanza el instalador y cierra la app, de modo que `update_install` solo descarga y
//! verifica; la instalación la hace `restart_app` después de ofrecer guardar.
//!
//! `JAIDEN_DISABLE_UPDATES=1` desactiva toda comprobación (pruebas E2E, empaquetadores de distros).

use serde::Serialize;
use std::sync::Mutex;
use std::time::Duration;
use tauri::ipc::Channel;
use tauri::utils::config::BundleType;
use tauri_plugin_updater::{Error as UpdaterError, Update, UpdaterExt};

/// Archivos que deja la guía de instalación con apt (formato de una línea o deb822).
pub const APT_SOURCES: [&str; 2] = [
    "/etc/apt/sources.list.d/jaiden.list",
    "/etc/apt/sources.list.d/jaiden.sources",
];
/// Marca del valor de `plugins.updater.pubkey` mientras no se configuró la clave real
/// (`scripts/set-updater-pubkey.sh`). Sin clave real la app nunca intenta instalar.
pub const PUBKEY_PLACEHOLDER: &str = "PENDIENTE";
pub const DISABLE_ENV: &str = "JAIDEN_DISABLE_UPDATES";
/// Tiempo máximo de la comprobación (la descarga no tiene tope total).
const CHECK_TIMEOUT: Duration = Duration::from_secs(20);

#[derive(Serialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum UpdateChannel {
    Updater,
    Apt,
    Manual,
}

/// Lo que hace falta para decidir el canal (inyectable en los tests).
/// Tipo de instalación (de `bundle_type()`; `Unknown` = compilada a mano o tar.gz sin marcar).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Bundle {
    AppImage,
    Deb,
    Rpm,
    Pacman,
    Windows,
    MacOs,
    Unknown,
}

impl Bundle {
    pub fn from_tauri(b: Option<BundleType>) -> Self {
        match b {
            Some(BundleType::AppImage) => Self::AppImage,
            Some(BundleType::Deb) => Self::Deb,
            Some(BundleType::Rpm) => Self::Rpm,
            Some(BundleType::Pacman) => Self::Pacman,
            Some(BundleType::Msi | BundleType::Nsis) => Self::Windows,
            Some(BundleType::App | BundleType::Dmg) => Self::MacOs,
            None => Self::Unknown,
        }
    }

    /// Nombre corto, para la interfaz y el formulario de errores.
    pub fn name(self) -> &'static str {
        match self {
            Self::AppImage => "appimage",
            Self::Deb => "deb",
            Self::Rpm => "rpm",
            Self::Pacman => "pacman",
            Self::Windows => "windows",
            Self::MacOs => "macos",
            Self::Unknown => "none",
        }
    }
}

#[derive(Debug, Clone, Copy)]
pub struct ChannelInputs {
    pub bundle: Bundle,
    /// Hay `APPIMAGE` en el entorno: la ruta del archivo que el plugin reemplaza.
    pub appimage_env: bool,
    /// Existe `/etc/apt/sources.list.d/jaiden.list` (o `.sources`).
    pub apt_source: bool,
    /// `plugins.updater.pubkey` tiene una clave de verdad (no el marcador).
    pub pubkey_set: bool,
    /// Windows: el ejecutable es el de una instalación NSIS ([`windows_install_is_managed`]).
    pub windows_installed: bool,
}

pub fn decide_channel(i: ChannelInputs) -> UpdateChannel {
    match i.bundle {
        Bundle::AppImage if i.appimage_env && i.pubkey_set => UpdateChannel::Updater,
        Bundle::Deb if i.apt_source => UpdateChannel::Apt,
        Bundle::Windows if i.windows_installed && i.pubkey_set => UpdateChannel::Updater,
        Bundle::MacOs if i.pubkey_set => UpdateChannel::Updater,
        _ => UpdateChannel::Manual,
    }
}

/// Nombre del desinstalador que deja el instalador NSIS de Tauri junto al ejecutable.
pub const NSIS_UNINSTALLER: &str = "uninstall.exe";

/// Minúsculas, `\` como separador y sin separador final (las rutas de Windows no distinguen
/// mayúsculas; se trabaja con texto para poder probarlo en cualquier sistema).
fn win_norm(p: &str) -> String {
    p.trim()
        .trim_matches('"')
        .replace('/', "\\")
        .trim_end_matches('\\')
        .to_lowercase()
}

/// Windows: ¿el ejecutable lo instaló NSIS (y por tanto el updater puede reemplazarlo)? Sí si
/// tiene `uninstall.exe` al lado (cualquier carpeta elegida en el instalador) o si su carpeta está
/// dentro de una raíz de instalación (`%LOCALAPPDATA%`, `%LOCALAPPDATA%\Programs`, Program Files).
/// Un `.exe` suelto (Descargas, escritorio, `target\release`) solo avisa.
pub fn windows_install_is_managed(exe_dir: &str, has_uninstaller: bool, roots: &[String]) -> bool {
    if has_uninstaller {
        return true;
    }
    let dir = win_norm(exe_dir);
    roots
        .iter()
        .map(|r| win_norm(r))
        .filter(|r| !r.is_empty())
        .any(|r| dir.starts_with(&format!("{r}\\")))
}

/// Nombre del tipo de instalación para la interfaz y el formulario de errores. En Windows
/// distingue el instalador NSIS ("nsis") de un exe suelto ("portable").
pub fn install_name(bundle: Bundle, windows_installed: bool) -> &'static str {
    match bundle {
        Bundle::Windows if windows_installed => "nsis",
        Bundle::Windows => "portable",
        b => b.name(),
    }
}

/// `JAIDEN_DISABLE_UPDATES`: "1", "true" o "yes" desactivan las comprobaciones.
pub fn disabled_by_env(value: Option<&str>) -> bool {
    value.is_some_and(|v| matches!(v.trim().to_ascii_lowercase().as_str(), "1" | "true" | "yes"))
}

pub fn pubkey_is_set(pubkey: Option<&str>) -> bool {
    pubkey.is_some_and(|k| !k.trim().is_empty() && !k.contains(PUBKEY_PLACEHOLDER))
}

/// `PRETTY_NAME` de os-release (texto de una línea `CLAVE=valor`, con o sin comillas).
#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
pub fn pretty_name(os_release: &str) -> Option<String> {
    os_release.lines().find_map(|l| {
        let v = l.strip_prefix("PRETTY_NAME=")?.trim();
        let v = v.trim_matches('"').trim_matches('\'').trim();
        (!v.is_empty()).then(|| v.to_string())
    })
}

/// Nombre de Windows a partir de `HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion`
/// (`ProductName`, `DisplayVersion` o `ReleaseId`, `CurrentBuild`). Windows 11 sigue diciendo
/// "Windows 10" en `ProductName`: se corrige por el número de compilación (>= 22000).
#[cfg_attr(not(windows), allow(dead_code))]
pub fn windows_name(
    product: Option<&str>,
    display_version: Option<&str>,
    build: Option<&str>,
) -> String {
    let build_no: Option<u32> = build.and_then(|b| b.trim().parse().ok());
    let mut name = product
        .map(str::trim)
        .filter(|p| !p.is_empty())
        .unwrap_or("Windows")
        .to_string();
    if build_no.is_some_and(|b| b >= 22000) && name.starts_with("Windows 10") {
        name = name.replacen("Windows 10", "Windows 11", 1);
    }
    if let Some(v) = display_version.map(str::trim).filter(|v| !v.is_empty()) {
        name = format!("{name} {v}");
    }
    if let Some(b) = build_no {
        name = format!("{name}, compilación {b}");
    }
    name
}

#[cfg(windows)]
fn os_name() -> Option<String> {
    const KEY: &str = r"SOFTWARE\Microsoft\Windows NT\CurrentVersion";
    let get = |v: &str| crate::win::hklm_string(KEY, v);
    let product = get("ProductName");
    let version = get("DisplayVersion").or_else(|| get("ReleaseId"));
    let build = get("CurrentBuild").or_else(|| get("CurrentBuildNumber"));
    Some(windows_name(
        product.as_deref(),
        version.as_deref(),
        build.as_deref(),
    ))
}

#[cfg(not(windows))]
fn os_name() -> Option<String> {
    std::fs::read_to_string("/etc/os-release")
        .or_else(|_| std::fs::read_to_string("/usr/lib/os-release"))
        .ok()
        .and_then(|t| pretty_name(&t))
}

fn os_description() -> String {
    let arch = std::env::consts::ARCH;
    let name = os_name();
    match name {
        Some(n) => format!("{n} ({arch})"),
        None => format!("{} ({arch})", std::env::consts::OS),
    }
}

/// Mensaje en español para un error del plugin.
pub fn error_message(e: &UpdaterError) -> String {
    match e {
        UpdaterError::Reqwest(_) | UpdaterError::Network(_) => {
            "No se pudo conectar con el servidor de actualizaciones. Revisa tu conexión a internet."
                .into()
        }
        UpdaterError::ReleaseNotFound | UpdaterError::Serialization(_) => {
            "No se pudo leer la información de la última versión. Inténtalo más tarde.".into()
        }
        UpdaterError::TargetNotFound(_) | UpdaterError::TargetsNotFound(_) => {
            "La última versión no tiene una descarga para este sistema.".into()
        }
        UpdaterError::Minisign(_)
        | UpdaterError::Base64(_)
        | UpdaterError::SignatureUtf8(_)
        | UpdaterError::SignedVersionMismatch { .. }
        | UpdaterError::MissingSignedVersion => {
            "La firma de la actualización no es válida; no se instaló nada.".into()
        }
        UpdaterError::Io(io) => format!("No se pudo instalar la actualización: {io}"),
        other => format!("No se pudo completar la actualización: {other}"),
    }
}

// ---------------------------------------------------------------- comandos

/// Actualización encontrada por la última comprobación (la que instala `update_install`).
#[derive(Default)]
pub struct UpdateState {
    pending: Mutex<Option<Update>>,
    /// Windows: actualización descargada y verificada, a la espera de `restart_app`.
    #[cfg(windows)]
    downloaded: Mutex<Option<(Update, Vec<u8>)>>,
}

#[derive(Serialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ChannelInfo {
    pub channel: UpdateChannel,
    /// "appimage" | "deb" | "rpm" | "pacman" | "nsis" | "portable" (Windows) | "macos" | "none"
    pub bundle: &'static str,
    /// `JAIDEN_DISABLE_UPDATES` está activa.
    pub disabled: bool,
    pub version: String,
    /// Sistema y arquitectura, p. ej. "Ubuntu 24.04.1 LTS (x86_64)".
    pub os: String,
}

fn current_bundle() -> Bundle {
    Bundle::from_tauri(tauri::utils::platform::bundle_type())
}

/// Windows: ¿este ejecutable es el de una instalación NSIS? (Siempre `false` en otros sistemas.)
fn windows_installed() -> bool {
    if !cfg!(windows) {
        return false;
    }
    let Some(dir) = std::env::current_exe()
        .ok()
        .and_then(|e| e.parent().map(std::path::Path::to_path_buf))
    else {
        return false;
    };
    let has_uninstaller = dir.join(NSIS_UNINSTALLER).is_file();
    let roots: Vec<String> = [
        "LOCALAPPDATA",
        "ProgramFiles",
        "ProgramFiles(x86)",
        "ProgramW6432",
    ]
    .iter()
    .filter_map(std::env::var_os)
    .map(|v| v.to_string_lossy().into_owned())
    .collect();
    windows_install_is_managed(&dir.to_string_lossy(), has_uninstaller, &roots)
}

fn current_channel<R: tauri::Runtime>(app: &tauri::AppHandle<R>) -> UpdateChannel {
    let pubkey = app
        .config()
        .plugins
        .0
        .get("updater")
        .and_then(|u| u.get("pubkey"))
        .and_then(|k| k.as_str());
    decide_channel(ChannelInputs {
        bundle: current_bundle(),
        appimage_env: std::env::var_os("APPIMAGE").is_some_and(|p| !p.is_empty()),
        apt_source: APT_SOURCES.iter().any(|p| std::path::Path::new(p).exists()),
        pubkey_set: pubkey_is_set(pubkey),
        windows_installed: windows_installed(),
    })
}

fn env_disabled() -> bool {
    disabled_by_env(std::env::var(DISABLE_ENV).ok().as_deref())
}

#[tauri::command]
pub fn update_channel(app: tauri::AppHandle) -> ChannelInfo {
    ChannelInfo {
        channel: current_channel(&app),
        bundle: install_name(current_bundle(), windows_installed()),
        disabled: env_disabled(),
        version: app.package_info().version.to_string(),
        os: os_description(),
    }
}

#[derive(Serialize, Debug, Clone)]
#[serde(tag = "status", rename_all = "camelCase")]
pub enum CheckOutcome {
    /// `JAIDEN_DISABLE_UPDATES` está activa: no se hizo ninguna petición.
    Disabled,
    UpToDate,
    #[serde(rename_all = "camelCase")]
    Available {
        version: String,
        notes: Option<String>,
        /// RFC 3339, si `latest.json` trae `pub_date`.
        date: Option<String>,
    },
}

#[tauri::command]
pub async fn update_check(
    app: tauri::AppHandle,
    state: tauri::State<'_, UpdateState>,
) -> Result<CheckOutcome, String> {
    if env_disabled() {
        return Ok(CheckOutcome::Disabled);
    }
    let updater = app
        .updater_builder()
        .timeout(CHECK_TIMEOUT)
        .build()
        .map_err(|e| error_message(&e))?;
    let found = updater.check().await.map_err(|e| error_message(&e))?;
    let outcome = match &found {
        None => CheckOutcome::UpToDate,
        Some(u) => CheckOutcome::Available {
            version: u.version.clone(),
            notes: u.body.clone(),
            date: u
                .raw_json
                .get("pub_date")
                .and_then(|d| d.as_str())
                .map(str::to_string),
        },
    };
    *state.pending.lock().unwrap_or_else(|e| e.into_inner()) = found;
    Ok(outcome)
}

#[derive(Serialize, Debug, Clone)]
#[serde(tag = "event", rename_all = "camelCase")]
pub enum InstallEvent {
    /// Bytes descargados hasta ahora y el total (si el servidor lo informa).
    #[serde(rename_all = "camelCase")]
    Progress { downloaded: u64, total: Option<u64> },
    /// Descarga completa: se verifica la firma y se reemplaza el AppImage.
    Installing,
}

/// Descarga, verifica e instala la actualización de la última comprobación. Solo en el canal
/// `updater`; en los demás la instalación es cosa de apt o del usuario. No reinicia: eso lo hace
/// el frontend (`restart_app`) después de ofrecer guardar. En Windows solo descarga y verifica
/// (instalar cierra la app): el instalador lo lanza `restart_app` ([`install_downloaded`]).
#[tauri::command]
pub async fn update_install(
    app: tauri::AppHandle,
    state: tauri::State<'_, UpdateState>,
    on_event: Channel<InstallEvent>,
) -> Result<(), String> {
    if env_disabled() {
        return Err("Las actualizaciones están desactivadas (JAIDEN_DISABLE_UPDATES).".into());
    }
    match current_channel(&app) {
        UpdateChannel::Updater => {}
        UpdateChannel::Apt => {
            return Err(
                "Esta instalación se actualiza con apt: sudo apt update && sudo apt upgrade".into(),
            );
        }
        UpdateChannel::Manual => {
            return Err(
                "Esta instalación no se actualiza desde la app: descarga la versión nueva desde la página de Jaiden."
                    .into(),
            );
        }
    }
    let update = state
        .pending
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .clone()
        .ok_or("No hay ninguna actualización pendiente. Vuelve a buscar actualizaciones.")?;
    let mut downloaded: u64 = 0;
    let progress = on_event.clone();
    let on_chunk = move |chunk: usize, total: Option<u64>| {
        downloaded += chunk as u64;
        let _ = progress.send(InstallEvent::Progress { downloaded, total });
    };
    let on_finish = move || {
        let _ = on_event.send(InstallEvent::Installing);
    };
    #[cfg(windows)]
    {
        // `download` ya verifica la firma (y la versión firmada). Instalar cerraría la app sin
        // ofrecer guardar, así que se guarda para `restart_app`.
        let bytes = update
            .download(on_chunk, on_finish)
            .await
            .map_err(|e| error_message(&e))?;
        *state.downloaded.lock().unwrap_or_else(|e| e.into_inner()) = Some((update, bytes));
    }
    #[cfg(not(windows))]
    update
        .download_and_install(on_chunk, on_finish)
        .await
        .map_err(|e| error_message(&e))?;
    *state.pending.lock().unwrap_or_else(|e| e.into_inner()) = None;
    Ok(())
}

/// Windows: lanza el instalador de la actualización ya descargada (cierra la app; el instalador
/// la vuelve a abrir al terminar). `Ok(())` si no había ninguna. En otros sistemas no hace nada:
/// la actualización ya quedó instalada en `update_install`.
pub fn install_downloaded<R: tauri::Runtime>(app: &tauri::AppHandle<R>) -> Result<(), String> {
    #[cfg(windows)]
    {
        use tauri::Manager;
        let state = app.state::<UpdateState>();
        let taken = state
            .downloaded
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .take();
        if let Some((update, bytes)) = taken {
            // Si va bien no retorna (el plugin termina el proceso tras lanzar el instalador).
            update.install(&bytes).map_err(|e| error_message(&e))?;
        }
    }
    #[cfg(not(windows))]
    let _ = app;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn inputs(bundle: Bundle) -> ChannelInputs {
        ChannelInputs {
            bundle,
            appimage_env: false,
            apt_source: false,
            pubkey_set: true,
            windows_installed: false,
        }
    }

    #[test]
    fn appimage_updates_itself_only_with_its_path_and_a_real_key() {
        let base = ChannelInputs {
            appimage_env: true,
            ..inputs(Bundle::AppImage)
        };
        assert_eq!(decide_channel(base), UpdateChannel::Updater);
        // Binario extraído del AppImage (sin APPIMAGE): no hay archivo que reemplazar.
        let extracted = ChannelInputs {
            appimage_env: false,
            ..base
        };
        assert_eq!(decide_channel(extracted), UpdateChannel::Manual);
        // Compilación sin la clave pública real: nunca instala.
        let no_key = ChannelInputs {
            pubkey_set: false,
            ..base
        };
        assert_eq!(decide_channel(no_key), UpdateChannel::Manual);
        // Una fuente de apt no cambia nada para el AppImage.
        let with_apt = ChannelInputs {
            apt_source: true,
            ..base
        };
        assert_eq!(decide_channel(with_apt), UpdateChannel::Updater);
    }

    #[test]
    fn deb_is_apt_only_with_the_repository_configured() {
        let deb = inputs(Bundle::Deb);
        assert_eq!(decide_channel(deb), UpdateChannel::Manual);
        let apt = ChannelInputs {
            apt_source: true,
            ..deb
        };
        assert_eq!(decide_channel(apt), UpdateChannel::Apt);
        // apt no depende de la clave del updater.
        let apt_no_key = ChannelInputs {
            pubkey_set: false,
            ..apt
        };
        assert_eq!(decide_channel(apt_no_key), UpdateChannel::Apt);
        // Con APPIMAGE en el entorno por error, un .deb sigue siendo de apt.
        let odd = ChannelInputs {
            appimage_env: true,
            ..apt
        };
        assert_eq!(decide_channel(odd), UpdateChannel::Apt);
    }

    #[test]
    fn other_linux_installs_only_notify() {
        for b in [Bundle::Unknown, Bundle::Rpm, Bundle::Pacman] {
            let i = ChannelInputs {
                apt_source: true,
                appimage_env: true,
                ..inputs(b)
            };
            assert_eq!(decide_channel(i), UpdateChannel::Manual, "{b:?}");
        }
    }

    #[test]
    fn macos_uses_the_updater_with_a_key() {
        assert_eq!(
            decide_channel(inputs(Bundle::MacOs)),
            UpdateChannel::Updater
        );
        let no_key = ChannelInputs {
            pubkey_set: false,
            ..inputs(Bundle::MacOs)
        };
        assert_eq!(decide_channel(no_key), UpdateChannel::Manual);
    }

    #[test]
    fn windows_updates_itself_only_when_installed_by_nsis() {
        let installed = ChannelInputs {
            windows_installed: true,
            ..inputs(Bundle::Windows)
        };
        assert_eq!(decide_channel(installed), UpdateChannel::Updater);
        // Exe suelto (copiado de target\release o descargado aparte): solo avisa.
        assert_eq!(
            decide_channel(inputs(Bundle::Windows)),
            UpdateChannel::Manual
        );
        // Sin la clave pública real: nunca instala.
        let no_key = ChannelInputs {
            pubkey_set: false,
            ..installed
        };
        assert_eq!(decide_channel(no_key), UpdateChannel::Manual);
        // Compilación de desarrollo (sin marca de paquete), aunque esté en una raíz instalada.
        let dev = ChannelInputs {
            windows_installed: true,
            ..inputs(Bundle::Unknown)
        };
        assert_eq!(decide_channel(dev), UpdateChannel::Manual);
        assert_eq!(install_name(Bundle::Windows, true), "nsis");
        assert_eq!(install_name(Bundle::Windows, false), "portable");
        assert_eq!(install_name(Bundle::AppImage, false), "appimage");
    }

    #[test]
    fn windows_install_location() {
        let roots = |v: &[&str]| v.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        let r = roots(&[
            r"C:\Users\Ana\AppData\Local",
            r"C:\Program Files",
            r"C:\Program Files (x86)",
        ]);
        // Carpeta por defecto del instalador (currentUser) y variantes.
        assert!(windows_install_is_managed(
            r"C:\Users\Ana\AppData\Local\Jaiden",
            false,
            &r
        ));
        assert!(windows_install_is_managed(
            r"c:\users\ana\appdata\local\Programs\Jaiden\",
            false,
            &r
        ));
        assert!(windows_install_is_managed(
            r"C:\Program Files\Jaiden",
            false,
            &r
        ));
        assert!(windows_install_is_managed(
            "C:/Program Files/Jaiden",
            false,
            &r
        ));
        // Carpeta elegida a mano en el instalador: la delata el desinstalador.
        assert!(windows_install_is_managed(r"D:\Apps\Jaiden", true, &r));
        // Exe suelto o compilación de desarrollo.
        assert!(!windows_install_is_managed(
            r"C:\Users\Ana\Downloads",
            false,
            &r
        ));
        assert!(!windows_install_is_managed(
            r"C:\Users\Ana\code\jaiden\src-tauri\target\release",
            false,
            &r
        ));
        // La raíz misma no cuenta, ni un prefijo que no es carpeta.
        assert!(!windows_install_is_managed(r"C:\Program Files", false, &r));
        assert!(!windows_install_is_managed(
            r"C:\Program FilesX\Jaiden",
            false,
            &r
        ));
        assert!(!windows_install_is_managed(
            r"C:\Program Files\Jaiden",
            false,
            &[]
        ));
        assert!(!windows_install_is_managed(r"C:\x", false, &roots(&[""])));
    }

    #[test]
    fn windows_version_names() {
        assert_eq!(
            windows_name(Some("Windows 10 Pro"), Some("23H2"), Some("22631")),
            "Windows 11 Pro 23H2, compilación 22631"
        );
        assert_eq!(
            windows_name(Some("Windows 10 Home"), Some("22H2"), Some("19045")),
            "Windows 10 Home 22H2, compilación 19045"
        );
        assert_eq!(
            windows_name(Some("Windows 10 Enterprise"), None, Some("17763")),
            "Windows 10 Enterprise, compilación 17763"
        );
        assert_eq!(windows_name(None, None, None), "Windows");
        assert_eq!(windows_name(Some(" "), Some(""), Some("x")), "Windows");
    }

    #[test]
    fn env_switch() {
        assert!(!disabled_by_env(None));
        assert!(!disabled_by_env(Some("")));
        assert!(!disabled_by_env(Some("0")));
        assert!(!disabled_by_env(Some("false")));
        assert!(disabled_by_env(Some("1")));
        assert!(disabled_by_env(Some(" TRUE ")));
        assert!(disabled_by_env(Some("yes")));
    }

    #[test]
    fn pubkey_placeholder_is_not_a_key() {
        assert!(!pubkey_is_set(None));
        assert!(!pubkey_is_set(Some("  ")));
        assert!(!pubkey_is_set(Some(
            "PENDIENTE: ejecuta scripts/set-updater-pubkey.sh"
        )));
        assert!(pubkey_is_set(Some(
            "dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk="
        )));
    }

    #[test]
    fn the_shipped_config_has_the_placeholder_or_a_minisign_key() {
        // tauri.conf.json: o el marcador, o una clave minisign en base64.
        let conf: serde_json::Value =
            serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        let up = &conf["plugins"]["updater"];
        let key = up["pubkey"].as_str().unwrap();
        if pubkey_is_set(Some(key)) {
            assert!(key.len() > 40, "clave demasiado corta");
        }
        assert_eq!(conf["bundle"]["createUpdaterArtifacts"], true);
        assert_eq!(
            up["endpoints"][0],
            "https://github.com/beresiartejuan/jaiden/releases/latest/download/latest.json"
        );
        assert!(up.get("dangerousInsecureTransportProtocol").is_none());
    }

    #[test]
    fn names_and_os_release() {
        assert_eq!(
            Bundle::from_tauri(Some(BundleType::AppImage)).name(),
            "appimage"
        );
        assert_eq!(Bundle::from_tauri(Some(BundleType::Nsis)), Bundle::Windows);
        assert_eq!(Bundle::from_tauri(None).name(), "none");
        let text = "NAME=\"Ubuntu\"\nPRETTY_NAME=\"Ubuntu 24.04.1 LTS\"\nID=ubuntu\n";
        assert_eq!(pretty_name(text).as_deref(), Some("Ubuntu 24.04.1 LTS"));
        assert_eq!(
            pretty_name("PRETTY_NAME=Arch Linux\n").as_deref(),
            Some("Arch Linux")
        );
        assert_eq!(pretty_name("ID=x\n"), None);
    }

    #[test]
    fn errors_are_in_spanish() {
        assert!(error_message(&UpdaterError::ReleaseNotFound).contains("última versión"));
        assert!(error_message(&UpdaterError::MissingSignedVersion).contains("firma"));
        assert!(
            error_message(&UpdaterError::SignedVersionMismatch {
                signed: "0.9.0".into(),
                announced: "0.9.1".into()
            })
            .contains("firma")
        );
        assert!(error_message(&UpdaterError::Network("404".into())).contains("conectar"));
        assert!(
            error_message(&UpdaterError::TargetsNotFound(vec!["linux-x86_64".into()]))
                .contains("sistema")
        );
    }
}
