//! Límite de memoria de toda la aplicación (proceso Rust + procesos de WebKit).
//!
//! Config global en `<app_config_dir>/config.json` (módulo `config`; no va en la hoja). En Linux el
//! límite se aplica relanzando el proceso dentro de un scope de systemd con cgroup v2
//! (`MemoryMax`); los procesos hijos (WebKitWebProcess, etc.) heredan el cgroup.
//!
//! Windows: el límite NO se aplica (`supported: false`, la UI oculta el ajuste); solo se informa el
//! uso (suma del conjunto de trabajo de Jaiden y sus procesos de WebView2). Un Job Object con
//! `JOB_OBJECT_LIMIT_JOB_MEMORY` lo heredarían también los programas que Jaiden lanza sin
//! `CREATE_BREAKAWAY_FROM_JOB` (p. ej. el navegador al abrir un enlace si no estaba abierto, o el
//! instalador de una actualización), que quedarían limitados a 1 GB por defecto incluso después de
//! cerrar Jaiden; y al alcanzar el tope WebView2 falla de forma poco predecible. No compensa.

use crate::config;
use serde::Serialize;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;

pub const MIN_LIMIT_MB: u64 = config::MIN_LIMIT_MB;
#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
pub const IDENTIFIER: &str = "com.jaiden.app";
pub const ENV_MARKER: &str = "JAIDEN_MEM_SCOPE";
pub const ENV_HOPS: &str = "JAIDEN_MEM_HOPS";

// ---------------------------------------------------------------- config

/// Límite configurado de la app (`config.json`): el guardado o, si nunca se configuró,
/// 1 GB (sin límite si la RAM total no alcanza para 1 GB + 512 MB de margen).
pub fn configured_limit(dir: &Path) -> Option<u64> {
    config::load(dir).effective_memory_limit(total_ram_mb())
}

/// `null` o `MIN_LIMIT_MB..=total_mb`.
pub fn validate_limit(limit: Option<u64>, total_mb: u64) -> Result<Option<u64>, String> {
    match limit {
        None => Ok(None),
        Some(v) if v < MIN_LIMIT_MB => Err(format!("El límite mínimo es {MIN_LIMIT_MB} MB.")),
        Some(v) if v > total_mb => Err(format!(
            "El límite no puede superar la RAM total ({total_mb} MB)."
        )),
        Some(v) => Ok(Some(v)),
    }
}

/// Igual que `app_config_dir()` de Tauri en Linux: `$XDG_CONFIG_HOME` (absoluto) o `~/.config`.
#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
pub fn config_dir_manual() -> Option<PathBuf> {
    let base = match std::env::var_os("XDG_CONFIG_HOME") {
        Some(v) if Path::new(&v).is_absolute() => PathBuf::from(v),
        _ => PathBuf::from(std::env::var_os("HOME")?).join(".config"),
    };
    Some(base.join(IDENTIFIER))
}

// ---------------------------------------------------------------- /proc y cgroup

#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
pub fn parse_meminfo_total_mb(text: &str) -> Option<u64> {
    let line = text.lines().find(|l| l.starts_with("MemTotal:"))?;
    let kb: u64 = line.split_whitespace().nth(1)?.parse().ok()?;
    Some(kb / 1024)
}

/// Ruta del cgroup v2 (línea `0::/ruta`) a partir de `/proc/self/cgroup`.
#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
pub fn parse_cgroup_path(text: &str) -> Option<String> {
    text.lines()
        .find_map(|l| l.strip_prefix("0::"))
        .map(|p| p.trim().to_string())
        .filter(|p| !p.is_empty())
}

/// `memory.max`: `"max"` → `None`, número → bytes.
#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
pub fn parse_memory_max(text: &str) -> Option<u64> {
    let t = text.trim();
    if t == "max" { None } else { t.parse().ok() }
}

/// `root` y todos sus descendientes a partir de pares `(pid, padre)` (sin repetir; tolera ciclos).
#[cfg_attr(not(windows), allow(dead_code))]
pub fn descendants(pairs: &[(u32, u32)], root: u32) -> Vec<u32> {
    let mut out = vec![root];
    let mut i = 0;
    while i < out.len() {
        let parent = out[i];
        for &(pid, ppid) in pairs {
            if ppid == parent && pid != parent && !out.contains(&pid) {
                out.push(pid);
            }
        }
        i += 1;
    }
    out
}

#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
fn parse_vmrss_kb(status: &str) -> u64 {
    status
        .lines()
        .find(|l| l.starts_with("VmRSS:"))
        .and_then(|l| l.split_whitespace().nth(1))
        .and_then(|v| v.parse().ok())
        .unwrap_or(0)
}

// ---------------------------------------------------------------- decisión de re-exec

#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
#[derive(Debug, PartialEq, Clone)]
pub enum Action {
    /// Seguir arrancando en este proceso.
    Proceed,
    /// Relanzar dentro de un scope de systemd con este límite (`None` = scope sin límite).
    Reexec(Option<u64>),
}

/// Valor del marcador: `Some(None)` = "none", `Some(Some(mb))`, `None` = ausente/ilegible.
pub fn parse_marker(m: Option<&str>) -> Option<Option<u64>> {
    match m?.trim() {
        "none" => Some(None),
        s => s.parse().ok().map(Some),
    }
}

/// Función pura: ¿hay que relanzar? `hops` = nº de relanzamientos ya hechos (guarda anti-bucle).
#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
pub fn decide(desired: Option<u64>, marker: Option<&str>, systemd_ok: bool, hops: u32) -> Action {
    if hops >= 1 || !systemd_ok {
        return Action::Proceed;
    }
    match parse_marker(marker) {
        Some(current) if current == desired => Action::Proceed,
        Some(_) => Action::Reexec(desired),
        // Sin marcador: no estamos en un scope nuestro. Solo importa si hay límite.
        None => match desired {
            Some(_) => Action::Reexec(desired),
            None => Action::Proceed,
        },
    }
}

/// Argumentos de `systemd-run` (sin el ejecutable ni sus args). MemoryHigh = 90 % del máximo.
#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
pub fn systemd_run_args(limit: Option<u64>) -> Vec<String> {
    let mut a: Vec<String> = ["--user", "--scope", "--quiet"]
        .iter()
        .map(|s| s.to_string())
        .collect();
    if let Some(mb) = limit {
        a.push("-p".into());
        a.push(format!("MemoryHigh={}M", mb * 9 / 10));
        a.push("-p".into());
        a.push(format!("MemoryMax={mb}M"));
    }
    a.push("--".into());
    a
}

// ---------------------------------------------------------------- estado de arranque

#[derive(Debug, Clone, Default)]
pub struct StartupStatus {
    pub applied_limit_mb: Option<u64>,
    pub reason: Option<String>,
}

static STATUS: OnceLock<StartupStatus> = OnceLock::new();

#[cfg(target_os = "linux")]
fn systemd_available() -> Result<(), String> {
    use std::process::{Command, Stdio};
    let ok = Command::new("systemd-run")
        .args(["--user", "--scope", "--quiet", "--", "true"])
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status();
    match ok {
        Ok(s) if s.success() => Ok(()),
        Ok(_) => {
            Err("systemd --user no pudo crear el scope (¿cgroup v2 / sesión de usuario?).".into())
        }
        Err(_) => Err("No se encontró systemd-run.".into()),
    }
}

/// Paso previo a Tauri. En Linux puede reemplazar el proceso (no retorna en ese caso).
pub fn startup() {
    let marker_raw = std::env::var(ENV_MARKER).ok();
    let marker = parse_marker(marker_raw.as_deref());
    let hops: u32 = std::env::var(ENV_HOPS)
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(0);
    #[cfg_attr(not(target_os = "linux"), allow(unused_mut))]
    let mut status = StartupStatus {
        applied_limit_mb: marker.flatten(),
        reason: None,
    };
    #[cfg(not(target_os = "linux"))]
    let _ = hops;

    #[cfg(target_os = "linux")]
    {
        let desired = config_dir_manual().and_then(|d| configured_limit(&d));
        // Solo comprobamos systemd si realmente hay algo que cambiar.
        let needs = decide(desired, marker_raw.as_deref(), true, hops) != Action::Proceed;
        if needs {
            match systemd_available() {
                Ok(()) => {
                    if let Action::Reexec(limit) =
                        decide(desired, marker_raw.as_deref(), true, hops)
                    {
                        use std::os::unix::process::CommandExt;
                        if let Ok(exe) = std::env::current_exe() {
                            let err = std::process::Command::new("systemd-run")
                                .args(systemd_run_args(limit))
                                .arg(exe)
                                .args(std::env::args_os().skip(1))
                                .env(
                                    ENV_MARKER,
                                    limit.map_or("none".to_string(), |v| v.to_string()),
                                )
                                .env(ENV_HOPS, "1")
                                .exec();
                            status.reason =
                                Some(format!("No se pudo relanzar con systemd-run: {err}"));
                        }
                    }
                }
                Err(r) => status.reason = Some(r),
            }
        } else if hops >= 1 && marker.is_some_and(|m| m != desired) {
            status.reason =
                Some("No se pudo aplicar el límite (relanzamiento ya intentado).".into());
        }
        if hops >= 1 {
            // Este proceso ya es el relanzado: no propagar el contador a futuros reinicios.
            // SAFETY: aún somos de un solo hilo (antes de construir Tauri).
            unsafe { std::env::remove_var(ENV_HOPS) };
        }
    }
    let _ = STATUS.set(status);
}

fn status() -> StartupStatus {
    STATUS.get().cloned().unwrap_or_default()
}

// ---------------------------------------------------------------- uso de memoria

#[derive(Serialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct MemoryUsage {
    pub current_mb: f64,
    pub limit_mb: Option<f64>,
}

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct MemoryConfigInfo {
    pub limit_mb: Option<u64>,
    pub supported: bool,
    pub applied: bool,
    pub applied_limit_mb: Option<u64>,
    pub reason: Option<String>,
    pub total_ram_mb: u64,
}

#[cfg(target_os = "linux")]
fn cgroup_usage() -> Option<MemoryUsage> {
    let path = parse_cgroup_path(&std::fs::read_to_string("/proc/self/cgroup").ok()?)?;
    let base = PathBuf::from("/sys/fs/cgroup").join(path.trim_start_matches('/'));
    let max = parse_memory_max(&std::fs::read_to_string(base.join("memory.max")).ok()?)?;
    let cur: u64 = std::fs::read_to_string(base.join("memory.current"))
        .ok()?
        .trim()
        .parse()
        .ok()?;
    Some(MemoryUsage {
        current_mb: cur as f64 / 1048576.0,
        limit_mb: Some(max as f64 / 1048576.0),
    })
}

#[cfg(target_os = "linux")]
fn collect_pids(pid: u32, out: &mut Vec<u32>) {
    out.push(pid);
    let Ok(tasks) = std::fs::read_dir(format!("/proc/{pid}/task")) else {
        return;
    };
    for t in tasks.flatten() {
        if let Ok(s) = std::fs::read_to_string(t.path().join("children")) {
            for c in s.split_whitespace().filter_map(|x| x.parse::<u32>().ok()) {
                if !out.contains(&c) {
                    collect_pids(c, out);
                }
            }
        }
    }
}

#[cfg(target_os = "linux")]
fn rss_usage() -> MemoryUsage {
    let mut pids = Vec::new();
    collect_pids(std::process::id(), &mut pids);
    let kb: u64 = pids
        .iter()
        .filter_map(|p| std::fs::read_to_string(format!("/proc/{p}/status")).ok())
        .map(|s| parse_vmrss_kb(&s))
        .sum();
    MemoryUsage {
        current_mb: kb as f64 / 1024.0,
        limit_mb: None,
    }
}

pub fn usage() -> MemoryUsage {
    #[cfg(target_os = "linux")]
    {
        cgroup_usage().unwrap_or_else(rss_usage)
    }
    #[cfg(windows)]
    {
        // Jaiden + msedgewebview2.exe (el proceso del navegador es hijo de Jaiden y los de
        // renderizado, GPU, etc. son hijos de este).
        let pids = descendants(&crate::win::process_parents(), std::process::id());
        let bytes: u64 = pids.iter().map(|&p| crate::win::working_set_bytes(p)).sum();
        MemoryUsage {
            current_mb: bytes as f64 / 1048576.0,
            limit_mb: None,
        }
    }
    #[cfg(not(any(target_os = "linux", windows)))]
    {
        MemoryUsage {
            current_mb: 0.0,
            limit_mb: None,
        }
    }
}

pub fn total_ram_mb() -> u64 {
    #[cfg(windows)]
    {
        crate::win::total_ram_mb()
    }
    #[cfg(not(windows))]
    {
        std::fs::read_to_string("/proc/meminfo")
            .ok()
            .and_then(|t| parse_meminfo_total_mb(&t))
            .unwrap_or(0)
    }
}

fn config_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    use tauri::Manager;
    app.path().app_config_dir().map_err(|e| e.to_string())
}

// ---------------------------------------------------------------- comandos

#[tauri::command]
pub fn get_memory_config(app: tauri::AppHandle) -> Result<MemoryConfigInfo, String> {
    let supported = cfg!(target_os = "linux");
    let st = status();
    Ok(MemoryConfigInfo {
        // Sin soporte no hay límite que mostrar (el de 1 GB por defecto no se aplicaría).
        limit_mb: if supported {
            configured_limit(&config_dir(&app)?)
        } else {
            None
        },
        supported,
        applied: supported && st.reason.is_none(),
        applied_limit_mb: st.applied_limit_mb,
        reason: if supported {
            st.reason
        } else {
            Some("Solo disponible en Linux.".into())
        },
        total_ram_mb: total_ram_mb(),
    })
}

#[tauri::command]
pub fn set_memory_config(app: tauri::AppHandle, limit_mb: Option<u64>) -> Result<(), String> {
    let limit = validate_limit(limit_mb, total_ram_mb())?;
    config::update(&config_dir(&app)?, |c| {
        c.memory_limit_mb = Some(limit);
        Ok(())
    })
    .map(|_| ())
}

#[tauri::command]
pub fn get_memory_usage() -> MemoryUsage {
    usage()
}

/// Reinicia la app. El frontend la llama después de ofrecer guardar (nuevo límite de memoria o
/// actualización lista). En Windows, si hay una actualización descargada, en lugar de reiniciar se
/// lanza su instalador, que cierra Jaiden y la vuelve a abrir al terminar.
#[tauri::command]
pub fn restart_app(app: tauri::AppHandle) -> Result<(), String> {
    crate::updates::install_downloaded(&app)?;
    app.restart();
}

/// Hilo que emite `memory-usage` cada 2 s.
pub fn start_monitor(app: tauri::AppHandle) {
    use tauri::Emitter;
    std::thread::spawn(move || {
        loop {
            let _ = app.emit("memory-usage", usage());
            std::thread::sleep(std::time::Duration::from_secs(2));
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validation() {
        assert_eq!(validate_limit(None, 8000), Ok(None));
        assert_eq!(validate_limit(Some(512), 8000), Ok(Some(512)));
        assert_eq!(validate_limit(Some(8000), 8000), Ok(Some(8000)));
        assert!(validate_limit(Some(511), 8000).is_err());
        assert!(validate_limit(Some(8001), 8000).is_err());
    }

    #[test]
    fn default_limit_is_one_gb_unless_configured() {
        let dir = std::env::temp_dir().join(format!("jaiden-mem-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let eff = |t: &str, ram: u64| {
            std::fs::write(dir.join("config.json"), t).unwrap();
            config::load(&dir).effective_memory_limit(ram)
        };
        assert_eq!(eff("{}", 16000), Some(1024), "nunca configurado");
        assert_eq!(eff(r#"{"schemaVersion":2}"#, 16000), Some(1024));
        assert_eq!(eff("{}", 1000), None, "RAM insuficiente");
        assert_eq!(
            eff(r#"{"schemaVersion":2,"memoryLimitMb":null}"#, 16000),
            None,
            "null explícito"
        );
        assert_eq!(
            eff(r#"{"schemaVersion":2,"memoryLimitMb":2048}"#, 16000),
            Some(2048)
        );
        assert_eq!(eff("basura", 16000), Some(1024), "corrupto → por defecto");
        assert_eq!(
            configured_limit(&dir.join("no-existe")).is_some(),
            total_ram_mb() >= 1536
        );
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn cgroup_and_meminfo() {
        let c = "12:memory:/old\n0::/user.slice/user-1000.slice/app-jaiden.scope\n";
        assert_eq!(
            parse_cgroup_path(c).as_deref(),
            Some("/user.slice/user-1000.slice/app-jaiden.scope")
        );
        assert_eq!(parse_cgroup_path("1:name=x:/a\n"), None);
        assert_eq!(parse_memory_max("max\n"), None);
        assert_eq!(parse_memory_max("268435456\n"), Some(268435456));
        assert_eq!(parse_memory_max("???"), None);
        assert_eq!(
            parse_meminfo_total_mb("MemTotal:       16384000 kB\nMemFree: 1 kB\n"),
            Some(16000)
        );
        assert_eq!(parse_meminfo_total_mb("nada"), None);
        assert_eq!(parse_vmrss_kb("Name: x\nVmRSS:\t  2048 kB\n"), 2048);
    }

    #[test]
    fn process_tree() {
        // 10 = Jaiden; 20 = msedgewebview2 (hijo); 30, 31 = renderizado/GPU (nietos); 99 ajeno.
        let pairs = [
            (4, 0),
            (10, 4),
            (20, 10),
            (30, 20),
            (31, 20),
            (99, 4),
            (10, 10),
        ];
        let mut t = descendants(&pairs, 10);
        t.sort();
        assert_eq!(t, vec![10, 20, 30, 31]);
        assert_eq!(descendants(&[], 7), vec![7]);
        // Ciclo por reutilización de PID: no se cuelga.
        let mut c = descendants(&[(1, 2), (2, 1)], 1);
        c.sort();
        assert_eq!(c, vec![1, 2]);
    }

    #[test]
    fn reexec_decision() {
        // sin marcador
        assert_eq!(decide(None, None, true, 0), Action::Proceed);
        assert_eq!(
            decide(Some(2048), None, true, 0),
            Action::Reexec(Some(2048))
        );
        // marcador igual → nunca relanzar
        assert_eq!(decide(Some(2048), Some("2048"), true, 0), Action::Proceed);
        assert_eq!(decide(None, Some("none"), true, 0), Action::Proceed);
        // cambio de límite
        assert_eq!(
            decide(Some(4096), Some("2048"), true, 0),
            Action::Reexec(Some(4096))
        );
        // quitar límite desde un scope limitado → scope nuevo sin límite
        assert_eq!(decide(None, Some("2048"), true, 0), Action::Reexec(None));
        // quitar → poner
        assert_eq!(
            decide(Some(1024), Some("none"), true, 0),
            Action::Reexec(Some(1024))
        );
        // sin systemd
        assert_eq!(decide(Some(2048), None, false, 0), Action::Proceed);
        // guarda anti-bucle
        assert_eq!(decide(Some(2048), Some("1024"), true, 1), Action::Proceed);
        assert_eq!(decide(Some(2048), None, true, 1), Action::Proceed);
        // marcador basura se trata como ausente
        assert_eq!(
            decide(Some(2048), Some("x"), true, 0),
            Action::Reexec(Some(2048))
        );
    }

    #[test]
    fn systemd_command_line() {
        let a = systemd_run_args(Some(2048));
        assert_eq!(
            a.join(" "),
            "--user --scope --quiet -p MemoryHigh=1843M -p MemoryMax=2048M --"
        );
        assert_eq!(
            systemd_run_args(None).join(" "),
            "--user --scope --quiet --"
        );
    }
}
