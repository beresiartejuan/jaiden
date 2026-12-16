//! Configuración de la aplicación: `<app_config_dir>/config.json` (no va en la hoja).
//!
//! * Esquema versionado (`schemaVersion`, actual = 2). Un archivo sin `schemaVersion` es v1
//!   (solo `memoryLimitMb`) y se migra al leerlo.
//! * Cada campo se valida por separado: uno inválido vuelve a su valor por defecto sin
//!   tocar el resto. Las claves desconocidas se conservan al reescribir.
//! * Escritura atómica (`files::write`, con fsync) y copia `config.json.bak` del último
//!   archivo bueno. Si el archivo está corrupto se renombra a `config.json.corrupt-<ts>`,
//!   se carga el `.bak` (o los valores por defecto) y se avisa una vez al frontend.
//!
//! [`read_recovering`] / [`write_with_backup`] son genéricos y también los usa `ai.json`.

use serde::Serialize;
use serde_json::{Map, Value, json};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

pub const SCHEMA_VERSION: u32 = 2;
pub const FILE_NAME: &str = "config.json";
pub const MIN_LIMIT_MB: u64 = 512;
/// Límite de memoria por defecto cuando el usuario nunca lo configuró.
pub const DEFAULT_LIMIT_MB: u64 = 1024;
/// RAM mínima para aplicar el límite por defecto (límite + 512 MB para el sistema).
pub const DEFAULT_LIMIT_MIN_RAM_MB: u64 = DEFAULT_LIMIT_MB + 512;
pub const MAX_RECENT: usize = 30;
pub const MAX_GROUPS: usize = 50;
pub const MAX_GROUP_FILES: usize = 500;
pub const MAX_PINNED: usize = 200;
pub const MAX_GROUP_NAME: usize = 60;
/// Paleta fija de colores de grupo.
pub const GROUP_COLORS: [&str; 8] = [
    "blue", "green", "orange", "red", "purple", "pink", "teal", "gray",
];
/// Máximo de nombres en `sheetDefaults.protectedNames` (igual que en el frontend).
pub const MAX_PROTECTED_NAMES: usize = 50;

// ---------------------------------------------------------------- avisos pendientes

static WARNINGS: Mutex<Vec<String>> = Mutex::new(Vec::new());

pub fn push_warning(msg: String) {
    if let Ok(mut w) = WARNINGS.lock() {
        w.push(msg);
    }
}

/// Devuelve y vacía los avisos (se muestran una sola vez).
pub fn take_warnings() -> Vec<String> {
    WARNINGS
        .lock()
        .map(|mut w| std::mem::take(&mut *w))
        .unwrap_or_default()
}

// ---------------------------------------------------------------- modelo

#[derive(Serialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SheetDefaults {
    pub show_decimal: bool,
    pub precision: u32,
    pub plot_samples: u32,
    pub plot_x_min: f64,
    pub plot_x_max: f64,
    pub auto_run: bool,
    pub imaginary_unit: String,
    pub protect_builtins: bool,
    pub protect_short_names: bool,
    pub protected_names: Vec<String>,
}

impl Default for SheetDefaults {
    fn default() -> Self {
        Self {
            show_decimal: true,
            precision: 10,
            plot_samples: 1000,
            plot_x_min: -10.0,
            plot_x_max: 10.0,
            auto_run: false,
            imaginary_unit: "i".into(),
            protect_builtins: true,
            protect_short_names: false,
            protected_names: Vec::new(),
        }
    }
}

fn valid_unit(s: &str) -> bool {
    let mut it = s.chars();
    matches!(it.next(), Some(c) if c.is_ascii_alphabetic())
        && s.len() <= 16
        && it.all(|c| c.is_ascii_alphanumeric() || c == '_')
}

/// Identificador válido para `protectedNames` (mismo criterio que el motor: `^[A-Za-z_][A-Za-z0-9_]*$`).
fn valid_name(s: &str) -> bool {
    let mut it = s.chars();
    matches!(it.next(), Some(c) if c.is_ascii_alphabetic() || c == '_')
        && it.all(|c| c.is_ascii_alphanumeric() || c == '_')
}

/// Limpia la lista de nombres protegidos: descarta los inválidos, quita duplicados y corta en
/// `MAX_PROTECTED_NAMES`. Devuelve la lista y si algo se descartó (para avisar).
fn clean_names(items: &[Value]) -> (Vec<String>, bool) {
    let mut out: Vec<String> = Vec::new();
    let mut seen = std::collections::HashSet::new();
    let mut dropped = false;
    for item in items {
        match item.as_str() {
            Some(s) if valid_name(s) => {
                if seen.insert(s) {
                    if out.len() < MAX_PROTECTED_NAMES {
                        out.push(s.to_string());
                    } else {
                        dropped = true;
                    }
                }
            }
            _ => dropped = true,
        }
    }
    (out, dropped)
}

fn as_int_in(v: &Value, lo: u64, hi: u64) -> Option<u32> {
    let n = v.as_f64()?;
    (n.fract() == 0.0 && n >= lo as f64 && n <= hi as f64).then_some(n as u32)
}

fn as_finite(v: &Value) -> Option<f64> {
    v.as_f64().filter(|n| n.is_finite() && n.abs() <= 1e12)
}

impl SheetDefaults {
    /// Aplica los campos válidos de `src` sobre `self`; devuelve los nombres de los inválidos.
    fn merge(&mut self, src: &Map<String, Value>) -> Vec<String> {
        let mut bad = Vec::new();
        for (k, v) in src {
            let ok = match k.as_str() {
                "protectBuiltins" => v.as_bool().map(|b| self.protect_builtins = b).is_some(),
                "protectShortNames" => v.as_bool().map(|b| self.protect_short_names = b).is_some(),
                "protectedNames" => match v.as_array() {
                    Some(items) => {
                        let (names, dropped) = clean_names(items);
                        self.protected_names = names;
                        if dropped {
                            bad.push(format!("sheetDefaults.{k}"));
                        }
                        true
                    }
                    None => false,
                },
                "showDecimal" => v.as_bool().map(|b| self.show_decimal = b).is_some(),
                "autoRun" => v.as_bool().map(|b| self.auto_run = b).is_some(),
                "precision" => as_int_in(v, 1, 50).map(|n| self.precision = n).is_some(),
                "plotSamples" => as_int_in(v, 10, 100_000)
                    .map(|n| self.plot_samples = n)
                    .is_some(),
                "plotXMin" => as_finite(v).map(|n| self.plot_x_min = n).is_some(),
                "plotXMax" => as_finite(v).map(|n| self.plot_x_max = n).is_some(),
                "imaginaryUnit" => v
                    .as_str()
                    .filter(|s| valid_unit(s))
                    .map(|s| self.imaginary_unit = s.to_string())
                    .is_some(),
                _ => true, // clave desconocida: se ignora sin error
            };
            if !ok {
                bad.push(format!("sheetDefaults.{k}"));
            }
        }
        bad
    }
}

/// Colección virtual de hojas (los archivos no se mueven de su carpeta).
#[derive(Serialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Group {
    pub id: String,
    pub name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub color: Option<String>,
    pub files: Vec<String>,
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub collapsed: bool,
}

fn clean_paths(items: &[Value], max: usize) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    for p in items.iter().filter_map(Value::as_str) {
        if !p.is_empty() && !out.iter().any(|x| x == p) {
            out.push(p.to_string());
            if out.len() == max {
                break;
            }
        }
    }
    out
}

/// Limpia la lista de grupos; devuelve los grupos y si se descartó algo.
fn clean_groups(items: &[Value]) -> (Vec<Group>, bool) {
    let mut out: Vec<Group> = Vec::new();
    let mut dropped = false;
    for item in items {
        let Some(o) = item.as_object() else {
            dropped = true;
            continue;
        };
        let name: String = o
            .get("name")
            .and_then(Value::as_str)
            .unwrap_or("")
            .trim()
            .chars()
            .take(MAX_GROUP_NAME)
            .collect();
        let id = o
            .get("id")
            .and_then(Value::as_str)
            .unwrap_or("")
            .trim()
            .to_string();
        if name.is_empty()
            || id.is_empty()
            || id.len() > 64
            || out.iter().any(|g| g.id == id)
            || out.len() >= MAX_GROUPS
        {
            dropped = true;
            continue;
        }
        let color = o
            .get("color")
            .and_then(Value::as_str)
            .filter(|c| GROUP_COLORS.contains(c))
            .map(str::to_string);
        let files = o
            .get("files")
            .and_then(Value::as_array)
            .map(|a| clean_paths(a, MAX_GROUP_FILES))
            .unwrap_or_default();
        let collapsed = o.get("collapsed").and_then(Value::as_bool).unwrap_or(false);
        out.push(Group {
            id,
            name,
            color,
            files,
            collapsed,
        });
    }
    (out, dropped)
}

#[derive(Debug, Clone, PartialEq)]
pub struct AppConfig {
    pub schema_version: u32,
    /// `None` = nunca configurado (rige el valor por defecto); `Some(None)` = "sin límite" explícito.
    pub memory_limit_mb: Option<Option<u64>>,
    pub theme: String,
    pub compress_sheets: bool,
    pub sheet_defaults: SheetDefaults,
    pub recent_files: Vec<String>,
    /// La hoja de bienvenida ya se mostró (primer arranque).
    pub welcome_shown: bool,
    pub groups: Vec<Group>,
    pub pinned: Vec<String>,
    /// Buscar actualizaciones al iniciar (como mucho una vez cada 24 h).
    pub check_updates: bool,
    /// Última comprobación automática de actualizaciones (ms desde la época Unix).
    pub last_update_check: Option<u64>,
    /// Claves que esta versión no conoce: se conservan al reescribir.
    pub extra: Map<String, Value>,
}

impl Default for AppConfig {
    fn default() -> Self {
        Self {
            schema_version: SCHEMA_VERSION,
            memory_limit_mb: None,
            theme: "system".into(),
            compress_sheets: true,
            sheet_defaults: SheetDefaults::default(),
            recent_files: Vec::new(),
            welcome_shown: false,
            groups: Vec::new(),
            pinned: Vec::new(),
            check_updates: true,
            last_update_check: None,
            extra: Map::new(),
        }
    }
}

const KNOWN: [&str; 11] = [
    "schemaVersion",
    "memoryLimitMb",
    "theme",
    "compressSheets",
    "sheetDefaults",
    "recentFiles",
    "welcomeShown",
    "groups",
    "pinned",
    "checkUpdates",
    "lastUpdateCheck",
];

fn parse_limit(v: &Value) -> Option<Option<u64>> {
    if v.is_null() {
        return Some(None);
    }
    let n = v.as_u64()?;
    (n >= MIN_LIMIT_MB).then_some(Some(n))
}

/// Marca de tiempo en ms (entero no negativo); `null` = nunca.
fn parse_timestamp(v: &Value) -> Option<Option<u64>> {
    if v.is_null() {
        return Some(None);
    }
    v.as_u64().map(Some)
}

fn parse_theme(v: &Value) -> Option<String> {
    v.as_str()
        .filter(|s| matches!(*s, "dark" | "light" | "system"))
        .map(str::to_string)
}

fn clean_recent(list: impl IntoIterator<Item = String>) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    for p in list {
        if !p.is_empty() && !out.contains(&p) {
            out.push(p);
        }
        if out.len() == MAX_RECENT {
            break;
        }
    }
    out
}

/// Interpreta un objeto JSON ya parseado. Devuelve la config y los campos inválidos
/// (que se reemplazaron por su valor por defecto).
pub fn from_value(root: &Map<String, Value>) -> (AppConfig, Vec<String>) {
    let mut c = AppConfig::default();
    let mut bad = Vec::new();
    let version = root.get("schemaVersion").and_then(Value::as_u64);
    // Sin schemaVersion → v1. Si es de una versión futura se respeta para no degradarla.
    c.schema_version = version.map_or(SCHEMA_VERSION, |v| v.max(SCHEMA_VERSION as u64) as u32);

    match root.get("memoryLimitMb") {
        None => {}
        Some(v) => match parse_limit(v) {
            Some(l) => c.memory_limit_mb = Some(l),
            // v1 trataba un valor fuera de rango como "sin límite"; se conserva ese comportamiento.
            None if version.is_none() && v.is_number() => c.memory_limit_mb = Some(None),
            None => bad.push("memoryLimitMb".to_string()),
        },
    }
    if let Some(v) = root.get("theme") {
        match parse_theme(v) {
            Some(t) => c.theme = t,
            None => bad.push("theme".into()),
        }
    }
    if let Some(v) = root.get("compressSheets") {
        match v.as_bool() {
            Some(b) => c.compress_sheets = b,
            None => bad.push("compressSheets".into()),
        }
    }
    if let Some(v) = root.get("sheetDefaults") {
        match v.as_object() {
            Some(o) => bad.extend(c.sheet_defaults.merge(o)),
            None => bad.push("sheetDefaults".into()),
        }
    }
    if let Some(v) = root.get("recentFiles") {
        match v.as_array() {
            Some(a) => {
                c.recent_files =
                    clean_recent(a.iter().filter_map(|x| x.as_str().map(str::to_string)))
            }
            None => bad.push("recentFiles".into()),
        }
    }
    if let Some(v) = root.get("welcomeShown") {
        match v.as_bool() {
            Some(b) => c.welcome_shown = b,
            None => bad.push("welcomeShown".into()),
        }
    }
    if let Some(v) = root.get("groups") {
        match v.as_array() {
            Some(a) => {
                let (g, dropped) = clean_groups(a);
                c.groups = g;
                if dropped {
                    bad.push("groups".into());
                }
            }
            None => bad.push("groups".into()),
        }
    }
    if let Some(v) = root.get("pinned") {
        match v.as_array() {
            Some(a) => c.pinned = clean_paths(a, MAX_PINNED),
            None => bad.push("pinned".into()),
        }
    }
    if let Some(v) = root.get("checkUpdates") {
        match v.as_bool() {
            Some(b) => c.check_updates = b,
            None => bad.push("checkUpdates".into()),
        }
    }
    if let Some(v) = root.get("lastUpdateCheck") {
        match parse_timestamp(v) {
            Some(t) => c.last_update_check = t,
            None => bad.push("lastUpdateCheck".into()),
        }
    }
    for (k, v) in root {
        if !KNOWN.contains(&k.as_str()) {
            c.extra.insert(k.clone(), v.clone());
        }
    }
    (c, bad)
}

impl AppConfig {
    pub fn to_value(&self) -> Value {
        let mut m = self.extra.clone();
        m.insert("schemaVersion".into(), json!(self.schema_version));
        match self.memory_limit_mb {
            Some(l) => m.insert("memoryLimitMb".into(), json!(l)),
            None => m.remove("memoryLimitMb"),
        };
        m.insert("theme".into(), json!(self.theme));
        m.insert("compressSheets".into(), json!(self.compress_sheets));
        m.insert(
            "sheetDefaults".into(),
            serde_json::to_value(&self.sheet_defaults).unwrap_or_default(),
        );
        m.insert("recentFiles".into(), json!(self.recent_files));
        m.insert("welcomeShown".into(), json!(self.welcome_shown));
        m.insert(
            "groups".into(),
            serde_json::to_value(&self.groups).unwrap_or_default(),
        );
        m.insert("pinned".into(), json!(self.pinned));
        m.insert("checkUpdates".into(), json!(self.check_updates));
        m.insert("lastUpdateCheck".into(), json!(self.last_update_check));
        Value::Object(m)
    }

    /// Límite efectivo: el configurado, o 1 GB si nunca se configuró y hay RAM de sobra.
    pub fn effective_memory_limit(&self, total_ram_mb: u64) -> Option<u64> {
        match self.memory_limit_mb {
            Some(l) => l,
            None if total_ram_mb >= DEFAULT_LIMIT_MIN_RAM_MB => Some(DEFAULT_LIMIT_MB),
            None => None,
        }
    }

    /// Vista para el frontend (límite ya resuelto, sin claves desconocidas).
    pub fn view(&self, total_ram_mb: u64) -> Value {
        let mut v = self.to_value();
        if let Some(m) = v.as_object_mut() {
            m.retain(|k, _| KNOWN.contains(&k.as_str()));
            m.insert(
                "memoryLimitMb".into(),
                json!(self.effective_memory_limit(total_ram_mb)),
            );
        }
        v
    }

    /// Aplica un parche (fusión). Valida todo antes de modificar nada.
    pub fn apply_patch(&mut self, patch: &Value) -> Result<(), String> {
        let Some(p) = patch.as_object() else {
            return Err("El parche de configuración debe ser un objeto.".into());
        };
        let mut next = self.clone();
        for (k, v) in p {
            match k.as_str() {
                "schemaVersion" => {}
                "memoryLimitMb" => {
                    next.memory_limit_mb = Some(
                        parse_limit(v)
                            .ok_or_else(|| format!("El límite mínimo es {MIN_LIMIT_MB} MB."))?,
                    );
                }
                "theme" => {
                    next.theme = parse_theme(v).ok_or("Tema inválido (dark, light o system).")?
                }
                "compressSheets" => {
                    next.compress_sheets = v.as_bool().ok_or("compressSheets debe ser booleano.")?
                }
                "sheetDefaults" => {
                    let o = v.as_object().ok_or("sheetDefaults debe ser un objeto.")?;
                    let bad = next.sheet_defaults.merge(o);
                    if !bad.is_empty() {
                        return Err(format!("Valores inválidos: {}.", bad.join(", ")));
                    }
                }
                "welcomeShown" => {
                    next.welcome_shown = v.as_bool().ok_or("welcomeShown debe ser booleano.")?
                }
                "recentFiles" => {
                    let a = v.as_array().ok_or("recentFiles debe ser una lista.")?;
                    next.recent_files =
                        clean_recent(a.iter().filter_map(|x| x.as_str().map(str::to_string)));
                }
                "groups" => {
                    let a = v.as_array().ok_or("groups debe ser una lista.")?;
                    let (g, dropped) = clean_groups(a);
                    if dropped {
                        return Err("Algún grupo no es válido (nombre vacío o repetido, o demasiados grupos).".into());
                    }
                    next.groups = g;
                }
                "pinned" => {
                    let a = v.as_array().ok_or("pinned debe ser una lista.")?;
                    next.pinned = clean_paths(a, MAX_PINNED);
                }
                "checkUpdates" => {
                    next.check_updates = v.as_bool().ok_or("checkUpdates debe ser booleano.")?
                }
                "lastUpdateCheck" => {
                    next.last_update_check = parse_timestamp(v)
                        .ok_or("lastUpdateCheck debe ser una marca de tiempo o null.")?
                }
                other => {
                    next.extra.insert(other.to_string(), v.clone());
                }
            }
        }
        *self = next;
        Ok(())
    }
}

// ---------------------------------------------------------------- lectura / escritura robustas

fn bak_path(dir: &Path, name: &str) -> PathBuf {
    dir.join(format!("{name}.bak"))
}

/// Resultado de leer un archivo de configuración con recuperación.
pub struct Recovered<T> {
    /// `None` = no hay archivo utilizable (usar valores por defecto).
    pub value: Option<T>,
    /// El archivo principal no era utilizable y hay que reescribirlo.
    pub repaired: bool,
}

/// Lee `dir/name` con `parse` (que devuelve `None` si el contenido no es válido).
/// * No existe → `None`, sin aviso.
/// * Válido → `Some`.
/// * Corrupto → se renombra a `name.corrupt-<ts>`, se prueba `name.bak`; se encola un aviso.
pub fn read_recovering<T>(
    dir: &Path,
    name: &str,
    parse: impl Fn(&str) -> Option<T>,
) -> Recovered<T> {
    let path = dir.join(name);
    let text = match std::fs::read(&path) {
        Ok(b) => String::from_utf8(b).ok(),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
            return Recovered {
                value: None,
                repaired: false,
            };
        }
        Err(_) => None,
    };
    if let Some(v) = text.as_deref().and_then(&parse) {
        return Recovered {
            value: Some(v),
            repaired: false,
        };
    }
    // Corrupto: apartarlo sin borrar nada.
    let aside = dir.join(format!("{name}.corrupt-{}", crate::files::unix_secs()));
    let moved = std::fs::rename(&path, &aside).is_ok();
    let aside_name = aside
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_default();
    let kept = if moved {
        format!(" Se conservó una copia como '{aside_name}'.")
    } else {
        String::new()
    };
    let from_bak = std::fs::read_to_string(bak_path(dir, name))
        .ok()
        .and_then(|t| parse(&t));
    match from_bak {
        Some(v) => {
            push_warning(format!(
                "La configuración ({name}) estaba dañada; se restauró la última copia buena.{kept}"
            ));
            Recovered {
                value: Some(v),
                repaired: true,
            }
        }
        None => {
            push_warning(format!(
                "La configuración ({name}) estaba dañada; se restablecieron los valores por defecto.{kept}"
            ));
            Recovered {
                value: None,
                repaired: true,
            }
        }
    }
}

/// Guarda `text` de forma atómica y, antes, copia el archivo actual (si es válido según
/// `is_valid`) a `name.bak`.
pub fn write_with_backup(
    dir: &Path,
    name: &str,
    text: &str,
    is_valid: impl Fn(&str) -> bool,
) -> Result<(), String> {
    std::fs::create_dir_all(dir)
        .map_err(|e| format!("No se pudo crear '{}': {e}", dir.display()))?;
    let path = dir.join(name);
    if let Ok(old) = std::fs::read_to_string(&path)
        && is_valid(&old)
        && old != text
    {
        // Mejor esfuerzo: un .bak que falla no debe impedir guardar.
        let _ = crate::files::write(&bak_path(dir, name).to_string_lossy(), &old);
    }
    crate::files::write(&path.to_string_lossy(), text)
}

fn parse_root(text: &str) -> Option<Map<String, Value>> {
    match serde_json::from_str::<Value>(text).ok()? {
        Value::Object(m) => Some(m),
        _ => None,
    }
}

/// Carga la configuración. Si hubo que reparar o migrar, reescribe el archivo.
pub fn load(dir: &Path) -> AppConfig {
    let rec = read_recovering(dir, FILE_NAME, parse_root);
    let Some(root) = rec.value else {
        let c = AppConfig::default();
        if rec.repaired {
            let _ = save(dir, &c);
        }
        return c;
    };
    let (c, bad) = from_value(&root);
    if !bad.is_empty() {
        push_warning(format!(
            "Algunos ajustes de la aplicación no eran válidos y volvieron a su valor por defecto: {}.",
            bad.join(", ")
        ));
    }
    let migrated = root.get("schemaVersion").and_then(Value::as_u64).is_none();
    if rec.repaired || migrated || !bad.is_empty() {
        let _ = save(dir, &c);
    }
    c
}

pub fn save(dir: &Path, cfg: &AppConfig) -> Result<(), String> {
    let text = serde_json::to_string_pretty(&cfg.to_value()).map_err(|e| e.to_string())?;
    write_with_backup(dir, FILE_NAME, &text, |t| parse_root(t).is_some())
}

/// Lectura-modificación-escritura serializada (varios comandos pueden coincidir).
static LOCK: Mutex<()> = Mutex::new(());

pub fn update<R>(
    dir: &Path,
    f: impl FnOnce(&mut AppConfig) -> Result<R, String>,
) -> Result<(AppConfig, R), String> {
    let _g = LOCK.lock().unwrap_or_else(|e| e.into_inner());
    let mut c = load(dir);
    let r = f(&mut c)?;
    save(dir, &c)?;
    Ok((c, r))
}

// ---------------------------------------------------------------- comandos

fn config_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    use tauri::Manager;
    app.path().app_config_dir().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_app_config(app: tauri::AppHandle) -> Result<Value, String> {
    let _g = LOCK.lock().unwrap_or_else(|e| e.into_inner());
    Ok(load(&config_dir(&app)?).view(crate::memory::total_ram_mb()))
}

#[tauri::command]
pub fn set_app_config(app: tauri::AppHandle, patch: Value) -> Result<Value, String> {
    let total = crate::memory::total_ram_mb();
    if let Some(v) = patch.get("memoryLimitMb").and_then(Value::as_u64)
        && total > 0
        && v > total
    {
        return Err(format!(
            "El límite no puede superar la RAM total ({total} MB)."
        ));
    }
    let (c, ()) = update(&config_dir(&app)?, |c| c.apply_patch(&patch))?;
    Ok(c.view(total))
}

/// Avisos de recuperación pendientes (se vacían al leerlos).
#[tauri::command]
pub fn take_config_warnings() -> Vec<String> {
    take_warnings()
}

/// Los tests que miran los avisos globales se serializan con este cerrojo.
#[cfg(test)]
pub static TEST_LOCK: Mutex<()> = Mutex::new(());

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    fn tmpdir(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("jaiden-config-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        d
    }

    fn names(dir: &Path) -> Vec<String> {
        let mut v: Vec<String> = fs::read_dir(dir)
            .unwrap()
            .map(|e| e.unwrap().file_name().to_string_lossy().into_owned())
            .collect();
        v.sort();
        v
    }

    #[test]
    fn defaults_when_missing() {
        let d = tmpdir("missing");
        let c = load(&d);
        assert_eq!(c, AppConfig::default());
        assert!(c.compress_sheets);
        assert_eq!(c.theme, "system");
        assert!(names(&d).is_empty());
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn migrates_v1_explicit_limit() {
        let d = tmpdir("v1");
        fs::write(d.join(FILE_NAME), r#"{"memoryLimitMb": 2048}"#).unwrap();
        let c = load(&d);
        assert_eq!(c.memory_limit_mb, Some(Some(2048)));
        assert_eq!(c.schema_version, 2);
        // Reescrito con schemaVersion y con copia de la v1.
        let v: Value =
            serde_json::from_str(&fs::read_to_string(d.join(FILE_NAME)).unwrap()).unwrap();
        assert_eq!(v["schemaVersion"], 2);
        assert_eq!(v["memoryLimitMb"], 2048);
        assert_eq!(v["compressSheets"], true);
        assert!(d.join("config.json.bak").exists());
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn migrates_v1_null_means_no_limit_and_absent_means_default() {
        let d = tmpdir("v1null");
        fs::write(d.join(FILE_NAME), r#"{"memoryLimitMb": null}"#).unwrap();
        let c = load(&d);
        assert_eq!(c.memory_limit_mb, Some(None));
        assert_eq!(c.effective_memory_limit(16000), None);
        fs::write(d.join(FILE_NAME), "{}").unwrap();
        let c = load(&d);
        assert_eq!(c.memory_limit_mb, None);
        assert_eq!(c.effective_memory_limit(16000), Some(1024));
        // RAM justa: sin límite por defecto.
        assert_eq!(c.effective_memory_limit(1535), None);
        assert_eq!(c.effective_memory_limit(1536), Some(1024));
        // v1 con valor fuera de rango = sin límite (como antes).
        fs::write(d.join(FILE_NAME), r#"{"memoryLimitMb": 100}"#).unwrap();
        assert_eq!(load(&d).memory_limit_mb, Some(None));
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn corrupt_file_without_backup_resets_and_warns() {
        let _l = TEST_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        let d = tmpdir("corrupt");
        take_warnings();
        fs::write(d.join(FILE_NAME), "{ esto no es json").unwrap();
        let c = load(&d);
        assert_eq!(c, AppConfig::default());
        let w = take_warnings();
        assert!(
            w.iter()
                .any(|m| m.contains("dañada") && m.contains("por defecto")),
            "{w:?}"
        );
        let n = names(&d);
        assert!(
            n.iter().any(|x| x.starts_with("config.json.corrupt-")),
            "{n:?}"
        );
        // El archivo vuelve a ser válido y no se avisa de nuevo.
        assert!(
            serde_json::from_str::<Value>(&fs::read_to_string(d.join(FILE_NAME)).unwrap()).is_ok()
        );
        load(&d);
        assert!(take_warnings().is_empty());
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn corrupt_file_restores_from_backup() {
        let _l = TEST_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        let d = tmpdir("bak");
        let mut c = AppConfig {
            theme: "light".into(),
            memory_limit_mb: Some(Some(4096)),
            ..Default::default()
        };
        save(&d, &c).unwrap();
        c.compress_sheets = false;
        save(&d, &c).unwrap(); // el .bak contiene la primera versión
        take_warnings();
        fs::write(d.join(FILE_NAME), [0u8, 159, 146, 150]).unwrap(); // no UTF-8
        let r = load(&d);
        assert_eq!(r.theme, "light");
        assert_eq!(r.memory_limit_mb, Some(Some(4096)));
        assert!(r.compress_sheets, "viene de la copia anterior");
        let w = take_warnings();
        assert!(w.iter().any(|m| m.contains("restauró")), "{w:?}");
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn invalid_fields_are_independent() {
        let root = parse_root(
            r#"{"schemaVersion":2,"memoryLimitMb":"mucho","theme":"light","compressSheets":"si",
                "sheetDefaults":{"precision":0,"plotSamples":500,"imaginaryUnit":"9x","autoRun":true,"plotXMin":"a"},
                "recentFiles":["/a","/a","/b",3]}"#,
        )
        .unwrap();
        let (c, bad) = from_value(&root);
        assert_eq!(c.memory_limit_mb, None);
        assert_eq!(c.theme, "light");
        assert!(c.compress_sheets);
        assert_eq!(c.sheet_defaults.precision, 10);
        assert_eq!(c.sheet_defaults.plot_samples, 500);
        assert_eq!(c.sheet_defaults.imaginary_unit, "i");
        assert!(c.sheet_defaults.auto_run);
        assert_eq!(c.sheet_defaults.plot_x_min, -10.0);
        assert_eq!(c.recent_files, vec!["/a", "/b"]);
        for f in [
            "memoryLimitMb",
            "compressSheets",
            "sheetDefaults.precision",
            "sheetDefaults.imaginaryUnit",
            "sheetDefaults.plotXMin",
        ] {
            assert!(bad.contains(&f.to_string()), "{f} en {bad:?}");
        }
        assert_eq!(parse_theme(&json!("sepia")), None);
    }

    #[test]
    fn unknown_keys_survive_rewrite() {
        let d = tmpdir("unknown");
        fs::write(
            d.join(FILE_NAME),
            r#"{"schemaVersion":2,"futuro":{"a":[1,2]},"theme":"dark"}"#,
        )
        .unwrap();
        update(&d, |c| {
            c.compress_sheets = false;
            Ok(())
        })
        .unwrap();
        let v: Value =
            serde_json::from_str(&fs::read_to_string(d.join(FILE_NAME)).unwrap()).unwrap();
        assert_eq!(v["futuro"], json!({"a": [1, 2]}));
        assert_eq!(v["compressSheets"], false);
        assert_eq!(v["theme"], "dark");
        // No se filtran al frontend.
        assert!(load(&d).view(8000).get("futuro").is_none());
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn future_schema_version_is_not_downgraded() {
        let root = parse_root(r#"{"schemaVersion":7}"#).unwrap();
        assert_eq!(from_value(&root).0.schema_version, 7);
    }

    #[test]
    fn patch_merges_and_validates() {
        let mut c = AppConfig::default();
        c.apply_patch(&json!({"theme":"dark","sheetDefaults":{"precision":20},"nueva":1}))
            .unwrap();
        assert_eq!(c.theme, "dark");
        assert_eq!(c.sheet_defaults.precision, 20);
        assert_eq!(c.sheet_defaults.plot_samples, 1000, "el resto se conserva");
        assert_eq!(c.extra["nueva"], 1);
        c.apply_patch(&json!({"memoryLimitMb": null})).unwrap();
        assert_eq!(c.memory_limit_mb, Some(None));
        c.apply_patch(&json!({"memoryLimitMb": 2048})).unwrap();
        assert_eq!(c.memory_limit_mb, Some(Some(2048)));
        // Un parche con algo inválido no aplica nada.
        let before = c.clone();
        assert!(
            c.apply_patch(&json!({"theme":"light","compressSheets":"x"}))
                .is_err()
        );
        assert!(c.apply_patch(&json!({"memoryLimitMb": 100})).is_err());
        assert!(
            c.apply_patch(&json!({"sheetDefaults":{"precision":99}}))
                .is_err()
        );
        assert!(c.apply_patch(&json!(5)).is_err());
        assert_eq!(c, before);
        // Recientes: máximo MAX_RECENT, sin duplicados.
        let many: Vec<String> = (0..45).map(|i| format!("/f{i}")).collect();
        c.apply_patch(&json!({"recentFiles": many})).unwrap();
        assert_eq!(c.recent_files.len(), MAX_RECENT);
    }

    #[test]
    fn protection_defaults_and_camel_case_keys() {
        let c = AppConfig::default();
        assert!(c.sheet_defaults.protect_builtins);
        assert!(!c.sheet_defaults.protect_short_names);
        assert!(c.sheet_defaults.protected_names.is_empty());
        let v = c.to_value();
        assert_eq!(v["sheetDefaults"]["protectBuiltins"], true);
        assert_eq!(v["sheetDefaults"]["protectShortNames"], false);
        assert_eq!(v["sheetDefaults"]["protectedNames"], json!([]));
    }

    #[test]
    fn protection_valid_values_are_kept_and_deduped() {
        let root = parse_root(
            r#"{"sheetDefaults":{"protectBuiltins":false,"protectShortNames":true,
                "protectedNames":["g","c","g","_t","a1"]}}"#,
        )
        .unwrap();
        let (c, bad) = from_value(&root);
        assert!(bad.is_empty(), "{bad:?}");
        assert!(!c.sheet_defaults.protect_builtins);
        assert!(c.sheet_defaults.protect_short_names);
        assert_eq!(c.sheet_defaults.protected_names, vec!["g", "c", "_t", "a1"]);
        // Roundtrip through the file format.
        let (back, bad) = from_value(c.to_value().as_object().unwrap());
        assert!(bad.is_empty());
        assert_eq!(back.sheet_defaults, c.sheet_defaults);
    }

    #[test]
    fn protection_invalid_values_fall_back_and_are_reported() {
        let root = parse_root(
            r#"{"sheetDefaults":{"protectBuiltins":"no","protectShortNames":1,"protectedNames":"g"}}"#,
        )
        .unwrap();
        let (c, bad) = from_value(&root);
        assert!(c.sheet_defaults.protect_builtins);
        assert!(!c.sheet_defaults.protect_short_names);
        assert!(c.sheet_defaults.protected_names.is_empty());
        for f in [
            "sheetDefaults.protectBuiltins",
            "sheetDefaults.protectShortNames",
            "sheetDefaults.protectedNames",
        ] {
            assert!(bad.contains(&f.to_string()), "{f} en {bad:?}");
        }
    }

    #[test]
    fn protection_list_drops_invalid_entries_and_caps_length() {
        let root = parse_root(r#"{"sheetDefaults":{"protectedNames":["g","1x",5,"","a b","c"]}}"#)
            .unwrap();
        let (c, bad) = from_value(&root);
        assert_eq!(c.sheet_defaults.protected_names, vec!["g", "c"]);
        assert!(
            bad.contains(&"sheetDefaults.protectedNames".to_string()),
            "{bad:?}"
        );

        let many: Vec<String> = (0..60).map(|i| format!("n{i}")).collect();
        let mut d = SheetDefaults::default();
        let bad = d.merge(json!({ "protectedNames": many }).as_object().unwrap());
        assert_eq!(d.protected_names.len(), MAX_PROTECTED_NAMES);
        assert_eq!(d.protected_names[0], "n0");
        assert_eq!(bad, vec!["sheetDefaults.protectedNames"]);

        // Un máximo exacto y sin duplicados no es un aviso.
        let exact: Vec<String> = (0..MAX_PROTECTED_NAMES).map(|i| format!("n{i}")).collect();
        let mut d = SheetDefaults::default();
        assert!(
            d.merge(json!({ "protectedNames": exact }).as_object().unwrap())
                .is_empty()
        );
        assert_eq!(d.protected_names.len(), MAX_PROTECTED_NAMES);
    }

    #[test]
    fn protection_patch_applies_and_rejects_bad_types() {
        let mut c = AppConfig::default();
        c.apply_patch(
            &json!({"sheetDefaults":{"protectedNames":["m","k"],"protectBuiltins":false}}),
        )
        .unwrap();
        assert_eq!(c.sheet_defaults.protected_names, vec!["m", "k"]);
        assert!(!c.sheet_defaults.protect_builtins);
        assert_eq!(c.sheet_defaults.plot_samples, 1000, "el resto se conserva");
        assert!(
            c.apply_patch(&json!({"sheetDefaults":{"protectBuiltins":"sí"}}))
                .is_err()
        );
        assert!(
            c.apply_patch(&json!({"sheetDefaults":{"protectedNames":"x"}}))
                .is_err()
        );
        assert_eq!(c.sheet_defaults.protected_names, vec!["m", "k"]);
    }

    #[test]
    fn welcome_shown_defaults_false_and_roundtrips() {
        let mut c = AppConfig::default();
        assert!(!c.welcome_shown);
        c.apply_patch(&json!({"welcomeShown": true})).unwrap();
        assert!(c.welcome_shown);
        assert!(c.apply_patch(&json!({"welcomeShown": "sí"})).is_err());
        let (back, bad) = from_value(c.to_value().as_object().unwrap());
        assert!(bad.is_empty() && back.welcome_shown);
        let (inv, bad) = from_value(json!({"welcomeShown": 3}).as_object().unwrap());
        assert_eq!(bad, vec!["welcomeShown"]);
        assert!(!inv.welcome_shown);
    }

    #[test]
    fn groups_and_pinned_parse_with_limits() {
        let many: Vec<String> = (0..600).map(|i| format!("/f{i}")).collect();
        let root = json!({
            "groups": [
                {"id":"a","name":"  Álgebra  ","color":"blue","files":["/x","/x","/y",3,""],"collapsed":true},
                {"id":"a","name":"repetido"},
                {"id":"b","name":"   "},
                {"id":"c","name":"Z","color":"fucsia","files": many},
                "no",
                {"id":"d","name":"n".repeat(100)}
            ],
            "pinned": ["/p","/p","/q",7]
        });
        let (c, bad) = from_value(root.as_object().unwrap());
        assert!(bad.contains(&"groups".to_string()));
        assert_eq!(c.groups.len(), 3);
        assert_eq!(c.groups[0].name, "Álgebra");
        assert_eq!(c.groups[0].files, vec!["/x", "/y"]);
        assert!(c.groups[0].collapsed);
        assert_eq!(c.groups[1].color, None, "color fuera de la paleta");
        assert_eq!(c.groups[1].files.len(), MAX_GROUP_FILES);
        assert_eq!(c.groups[2].name.chars().count(), MAX_GROUP_NAME);
        assert_eq!(c.pinned, vec!["/p", "/q"]);
        // Roundtrip estable.
        let (back, bad) = from_value(c.to_value().as_object().unwrap());
        assert!(bad.is_empty(), "{bad:?}");
        assert_eq!(back.groups, c.groups);
        assert_eq!(back.pinned, c.pinned);
    }

    #[test]
    fn groups_limits_count_and_bad_types() {
        let gs: Vec<Value> = (0..60)
            .map(|i| json!({"id": format!("g{i}"), "name": format!("G{i}")}))
            .collect();
        let (c, bad) = from_value(json!({"groups": gs}).as_object().unwrap());
        assert_eq!(c.groups.len(), MAX_GROUPS);
        assert_eq!(bad, vec!["groups"]);
        let (c, bad) = from_value(json!({"groups": 3, "pinned": "x"}).as_object().unwrap());
        assert!(c.groups.is_empty() && c.pinned.is_empty());
        assert_eq!(bad, vec!["groups", "pinned"]);
        // Archivo antiguo sin los campos: valores por defecto y sin avisos.
        let (c, bad) = from_value(json!({"schemaVersion":2}).as_object().unwrap());
        assert!(bad.is_empty() && c.groups.is_empty() && c.pinned.is_empty());
    }

    #[test]
    fn groups_patch_applies_and_rejects_invalid() {
        let mut c = AppConfig::default();
        c.apply_patch(&json!({"groups":[{"id":"a","name":"Uno","files":["/a"]}],"pinned":["/a"]}))
            .unwrap();
        assert_eq!(c.groups[0].files, vec!["/a"]);
        assert_eq!(c.pinned, vec!["/a"]);
        let before = c.clone();
        assert!(
            c.apply_patch(&json!({"groups":[{"id":"a","name":""}]}))
                .is_err()
        );
        assert!(c.apply_patch(&json!({"groups":"x"})).is_err());
        assert!(c.apply_patch(&json!({"pinned":5})).is_err());
        assert_eq!(c, before);
        assert!(c.view(8000).get("groups").is_some());
    }

    #[test]
    fn save_roundtrip_keeps_backup_of_last_good() {
        let d = tmpdir("rt");
        let mut c = AppConfig::default();
        save(&d, &c).unwrap();
        c.theme = "dark".into();
        save(&d, &c).unwrap();
        assert_eq!(load(&d), c);
        let bak: Value =
            serde_json::from_str(&fs::read_to_string(d.join("config.json.bak")).unwrap()).unwrap();
        assert_eq!(bak["theme"], "system");
        // No quedan temporales.
        assert!(
            names(&d).iter().all(|n| !n.ends_with(".tmp")),
            "{:?}",
            names(&d)
        );
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn update_fields_default_parse_and_patch() {
        // Archivos anteriores a 0.9: buscar al iniciar, nunca comprobado.
        let (c, bad) = from_value(json!({"schemaVersion": 2}).as_object().unwrap());
        assert!(bad.is_empty());
        assert!(c.check_updates);
        assert_eq!(c.last_update_check, None);
        let v = c.view(8000);
        assert_eq!(v["checkUpdates"], true);
        assert!(v["lastUpdateCheck"].is_null());

        let (c, bad) = from_value(
            json!({"checkUpdates": false, "lastUpdateCheck": 1_765_000_000_000u64})
                .as_object()
                .unwrap(),
        );
        assert!(bad.is_empty());
        assert!(!c.check_updates);
        assert_eq!(c.last_update_check, Some(1_765_000_000_000));

        // Valores inválidos: vuelven al defecto sin tocar el resto, y se avisa.
        let (c, bad) = from_value(
            json!({"checkUpdates": "no", "lastUpdateCheck": -5, "theme": "dark"})
                .as_object()
                .unwrap(),
        );
        assert!(c.check_updates);
        assert_eq!(c.last_update_check, None);
        assert_eq!(c.theme, "dark");
        assert_eq!(bad, vec!["checkUpdates", "lastUpdateCheck"]);

        let mut c = AppConfig::default();
        c.apply_patch(&json!({"checkUpdates": false, "lastUpdateCheck": 42}))
            .unwrap();
        assert!(!c.check_updates);
        assert_eq!(c.last_update_check, Some(42));
        c.apply_patch(&json!({"lastUpdateCheck": null})).unwrap();
        assert_eq!(c.last_update_check, None);
        let before = c.clone();
        assert!(c.apply_patch(&json!({"checkUpdates": 1})).is_err());
        assert!(c.apply_patch(&json!({"lastUpdateCheck": "ayer"})).is_err());
        assert_eq!(c, before);

        // Se guardan en el archivo y no quedan como claves desconocidas.
        let d = tmpdir("upd");
        save(&d, &c).unwrap();
        let back = load(&d);
        assert_eq!(back, c);
        assert!(back.extra.is_empty());
        fs::remove_dir_all(&d).unwrap();
    }
}
