//! Vista previa de una hoja para la pantalla de inicio: título, primeras líneas y metadatos,
//! sin cargar la hoja entera en el frontend. Nunca entra en pánico con archivos dañados.

use serde::Serialize;
use serde_json::Value;
use std::io::Read;

/// Tope de lectura en disco (los archivos mayores se muestran sin vista previa).
pub const MAX_PREVIEW_BYTES: u64 = 5 * 1024 * 1024;
/// Tope del contenido descomprimido que se examina.
const MAX_PREVIEW_TEXT: u64 = 20 * 1024 * 1024;
const MAX_LINES: usize = 3;
const MAX_LINE_CHARS: usize = 90;

#[derive(Serialize, Debug, Clone, PartialEq, Default)]
#[serde(rename_all = "camelCase")]
pub struct SheetPreview {
    pub title: Option<String>,
    pub snippet: Vec<String>,
    pub cell_count: usize,
    pub modified_ms: Option<u64>,
    pub exists: bool,
    /// El archivo existe pero no se pudo leer la vista previa (dañado, demasiado grande…).
    pub error: Option<String>,
}

fn clip(line: &str) -> String {
    let t = line.trim();
    if t.chars().count() > MAX_LINE_CHARS {
        let mut s: String = t.chars().take(MAX_LINE_CHARS).collect();
        s.push('…');
        s
    } else {
        t.to_string()
    }
}

fn source_text(v: &Value) -> Option<String> {
    match v {
        Value::String(s) => Some(s.clone()),
        Value::Array(a) => Some(
            a.iter()
                .filter_map(Value::as_str)
                .collect::<Vec<_>>()
                .join("\n"),
        ),
        _ => None,
    }
}

/// Primeras líneas con contenido de las celdas, en orden.
fn snippet_from_cells(cells: &[Value]) -> Vec<String> {
    let mut out = Vec::new();
    'cells: for c in cells {
        let is_md = c.get("type").and_then(Value::as_str) == Some("markdown");
        let Some(src) = c.get("source").and_then(source_text) else {
            continue;
        };
        for line in src.lines() {
            let l = if is_md {
                line.trim_start().trim_start_matches('#').trim_start()
            } else {
                line
            };
            if l.trim().is_empty() {
                continue;
            }
            out.push(clip(l));
            if out.len() == MAX_LINES {
                break 'cells;
            }
        }
    }
    out
}

fn from_jaiden(text: &str, p: &mut SheetPreview) -> Result<(), String> {
    let v: Value = serde_json::from_str(text).map_err(|_| "No es una hoja válida".to_string())?;
    let obj = v.as_object().ok_or("No es una hoja válida")?;
    if obj.get("format").and_then(Value::as_str) != Some("jaiden") {
        return Err("No es una hoja de Jaiden".into());
    }
    p.title = obj
        .get("title")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|t| !t.is_empty())
        .map(clip);
    let cells = obj
        .get("cells")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();
    p.cell_count = cells.len();
    p.snippet = snippet_from_cells(&cells);
    Ok(())
}

fn from_markdown(text: &str, p: &mut SheetPreview) {
    let mut lines = text.lines().map(str::trim).filter(|l| !l.is_empty());
    let lines_v: Vec<&str> = lines.by_ref().take(MAX_LINES + 1).collect();
    if let Some(first) = lines_v.first().filter(|l| l.starts_with('#')) {
        p.title = Some(clip(first.trim_start_matches('#')));
        p.snippet = lines_v[1..].iter().map(|l| clip(l)).collect();
    } else {
        p.snippet = lines_v.iter().take(MAX_LINES).map(|l| clip(l)).collect();
    }
    p.cell_count = text.split("\n\n").filter(|b| !b.trim().is_empty()).count();
}

pub fn preview(path: &str) -> SheetPreview {
    let mut p = SheetPreview::default();
    let Ok(meta) = std::fs::metadata(path) else {
        return p;
    };
    if !meta.is_file() {
        return p;
    }
    p.exists = true;
    p.modified_ms = meta
        .modified()
        .ok()
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64);
    if meta.len() > MAX_PREVIEW_BYTES {
        p.error = Some("Archivo demasiado grande para la vista previa".into());
        return p;
    }
    let mut bytes = Vec::new();
    let read = std::fs::File::open(path)
        .and_then(|f| f.take(MAX_PREVIEW_BYTES + 1).read_to_end(&mut bytes));
    if read.is_err() {
        p.error = Some("No se pudo leer el archivo".into());
        return p;
    }
    let text = if bytes.starts_with(&crate::files::GZIP_MAGIC) {
        match crate::files::gunzip_limited(&bytes, MAX_PREVIEW_TEXT) {
            Ok(t) => t,
            Err(e) => {
                p.error = Some(format!("No se pudo leer: {e}"));
                return p;
            }
        }
    } else {
        match String::from_utf8(bytes) {
            Ok(t) => t,
            Err(_) => {
                p.error = Some("El archivo no es texto UTF-8 válido".into());
                return p;
            }
        }
    };
    let text = text.strip_prefix('\u{feff}').unwrap_or(&text);
    let lower = path.to_lowercase();
    if lower.ends_with(".md") || lower.ends_with(".markdown") {
        from_markdown(text, &mut p);
    } else if let Err(e) = from_jaiden(text, &mut p) {
        p.error = Some(e);
    }
    p
}

#[tauri::command]
pub async fn sheet_preview(path: String) -> SheetPreview {
    preview(&path)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    fn tmpdir(name: &str) -> std::path::PathBuf {
        let d = std::env::temp_dir().join(format!("jaiden-preview-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        d
    }

    const V2: &str = r##"{"format":"jaiden","version":2,"title":"Cálculo","cells":[
        {"type":"markdown","source":["# Límites","texto"]},
        {"type":"math","source":"f(x) = x^2\ndiff(f(x), x)"},
        {"type":"math","source":""}]}"##;
    const V1: &str = r#"{"format":"jaiden","version":1,"title":"Vieja","cells":[{"id":"a","type":"math","source":"1+1"}]}"#;

    #[test]
    fn gzip_v2() {
        let d = tmpdir("gz");
        let p = d.join("a.jaiden");
        fs::write(&p, crate::files::gzip(V2).unwrap()).unwrap();
        let r = preview(p.to_str().unwrap());
        assert!(r.exists && r.error.is_none());
        assert_eq!(r.title.as_deref(), Some("Cálculo"));
        assert_eq!(r.cell_count, 3);
        assert_eq!(r.snippet, vec!["Límites", "texto", "f(x) = x^2"]);
        assert!(r.modified_ms.is_some());
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn plain_v2_with_bom_and_v1() {
        let d = tmpdir("plain");
        let p = d.join("a.jaiden");
        fs::write(&p, format!("\u{feff}{V2}")).unwrap();
        assert_eq!(
            preview(p.to_str().unwrap()).title.as_deref(),
            Some("Cálculo")
        );
        fs::write(&p, V1).unwrap();
        let r = preview(p.to_str().unwrap());
        assert_eq!(
            (r.title.as_deref(), r.cell_count, r.snippet.clone()),
            (Some("Vieja"), 1, vec!["1+1".to_string()])
        );
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn markdown_file() {
        let d = tmpdir("md");
        let p = d.join("n.md");
        fs::write(&p, "# Apuntes\n\nprimera\nsegunda\n").unwrap();
        let r = preview(p.to_str().unwrap());
        assert_eq!(r.title.as_deref(), Some("Apuntes"));
        assert_eq!(r.snippet, vec!["primera", "segunda"]);
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn corrupt_missing_and_oversized() {
        let d = tmpdir("bad");
        let p = d.join("x.jaiden");
        fs::write(&p, "esto no es json").unwrap();
        let r = preview(p.to_str().unwrap());
        assert!(r.exists && r.error.is_some() && r.snippet.is_empty());
        fs::write(&p, [0x1f, 0x8b, 8, 0, 1, 2, 3]).unwrap();
        assert!(preview(p.to_str().unwrap()).error.is_some());
        fs::write(&p, [0u8, 159, 146, 150]).unwrap();
        assert!(preview(p.to_str().unwrap()).error.is_some());
        fs::write(&p, r#"{"format":"otra"}"#).unwrap();
        assert!(preview(p.to_str().unwrap()).error.is_some());
        fs::write(&p, "[1,2]").unwrap();
        assert!(preview(p.to_str().unwrap()).error.is_some());

        let missing = preview(d.join("nada.jaiden").to_str().unwrap());
        assert!(!missing.exists && missing.error.is_none());
        assert!(
            !preview(d.to_str().unwrap()).exists,
            "una carpeta no es una hoja"
        );

        let big = d.join("big.jaiden");
        fs::File::create(&big)
            .unwrap()
            .set_len(MAX_PREVIEW_BYTES + 1)
            .unwrap();
        let r = preview(big.to_str().unwrap());
        assert!(r.exists && r.error.as_deref().unwrap().contains("grande"));
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn long_lines_are_clipped() {
        let src = "x".repeat(300);
        let json = format!(
            r#"{{"format":"jaiden","version":2,"cells":[{{"type":"math","source":"{src}"}}]}}"#
        );
        let mut p = SheetPreview::default();
        from_jaiden(&json, &mut p).unwrap();
        assert_eq!(p.snippet[0].chars().count(), MAX_LINE_CHARS + 1);
        assert_eq!(p.title, None);
    }
}
