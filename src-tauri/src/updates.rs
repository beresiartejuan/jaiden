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
//! | Windows/macOS (futuro)              | `updater` | descarga, verifica la firma e instala      |
//!
//! El tipo de paquete lo graba el empaquetador de Tauri en el binario
//! (`tauri::utils::platform::bundle_type`). La comprobación usa siempre el plugin updater (el mismo
//! `latest.json` para todos); la instalación solo se permite en el canal `updater`, y lo decide
//! este módulo, no el webview (el plugin no tiene permisos en las capabilities).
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
}

pub fn decide_channel(i: ChannelInputs) -> UpdateChannel {
    match i.bundle {
        Bundle::AppImage if i.appimage_env && i.pubkey_set => UpdateChannel::Updater,
        Bundle::Deb if i.apt_source => UpdateChannel::Apt,
        Bundle::Windows | Bundle::MacOs if i.pubkey_set => UpdateChannel::Updater,
        _ => UpdateChannel::Manual,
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
pub fn pretty_name(os_release: &str) -> Option<String> {
    os_release.lines().find_map(|l| {
        let v = l.strip_prefix("PRETTY_NAME=")?.trim();
        let v = v.trim_matches('"').trim_matches('\'').trim();
        (!v.is_empty()).then(|| v.to_string())
    })
}

fn os_description() -> String {
    let arch = std::env::consts::ARCH;
    let name = std::fs::read_to_string("/etc/os-release")
        .or_else(|_| std::fs::read_to_string("/usr/lib/os-release"))
        .ok()
        .and_then(|t| pretty_name(&t));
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
}

#[derive(Serialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ChannelInfo {
    pub channel: UpdateChannel,
    /// "appimage" | "deb" | "rpm" | "pacman" | "windows" | "macos" | "none"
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
    })
}

fn env_disabled() -> bool {
    disabled_by_env(std::env::var(DISABLE_ENV).ok().as_deref())
}

#[tauri::command]
pub fn update_channel(app: tauri::AppHandle) -> ChannelInfo {
    ChannelInfo {
        channel: current_channel(&app),
        bundle: current_bundle().name(),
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
/// el frontend (`restart_app`) después de ofrecer guardar.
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
    update
        .download_and_install(
            move |chunk, total| {
                downloaded += chunk as u64;
                let _ = progress.send(InstallEvent::Progress { downloaded, total });
            },
            move || {
                let _ = on_event.send(InstallEvent::Installing);
            },
        )
        .await
        .map_err(|e| error_message(&e))?;
    *state.pending.lock().unwrap_or_else(|e| e.into_inner()) = None;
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
    fn windows_and_macos_use_the_updater_with_a_key() {
        for b in [Bundle::Windows, Bundle::MacOs] {
            assert_eq!(decide_channel(inputs(b)), UpdateChannel::Updater);
            let no_key = ChannelInputs {
                pubkey_set: false,
                ..inputs(b)
            };
            assert_eq!(decide_channel(no_key), UpdateChannel::Manual);
        }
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
