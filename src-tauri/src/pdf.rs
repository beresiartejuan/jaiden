//! Exportación a PDF de la hoja actual.
//!
//! Linux: se usa `PrintOperation` de WebKitGTK con la impresora virtual
//! "Print to File", sin diálogo. Otros sistemas: se abre el diálogo de impresión
//! del sistema (donde se puede elegir "Guardar como PDF").

use serde::Serialize;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportPdfResult {
    /// `true` si el PDF se escribió directamente en `path`; `false` si solo se
    /// abrió el diálogo de impresión del sistema.
    pub direct: bool,
}

/// URI `file://` con la ruta codificada (solo se dejan sin codificar los
/// caracteres no reservados y `/`).
#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
fn path_to_file_uri(path: &str) -> String {
    let mut out = String::from("file://");
    for &b in path.as_bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' | b'/' => {
                out.push(b as char)
            }
            _ => out.push_str(&format!("%{b:02X}")),
        }
    }
    out
}

#[cfg(target_os = "linux")]
#[tauri::command]
pub async fn export_pdf(
    webview: tauri::WebviewWindow,
    path: String,
) -> Result<ExportPdfResult, String> {
    use std::cell::RefCell;
    use std::rc::Rc;
    use webkit2gtk::PrintOperationExt;

    if !std::path::Path::new(&path).is_absolute() {
        return Err(format!("La ruta '{path}' no es absoluta"));
    }
    let (tx, rx) = tokio::sync::oneshot::channel::<Result<(), String>>();
    let uri = path_to_file_uri(&path);

    webview
        .with_webview(move |wv| {
            let view = wv.inner();
            let op = webkit2gtk::PrintOperation::new(&view);

            let settings = gtk::PrintSettings::new();
            settings.set_printer("Print to File");
            settings.set(gtk::PRINT_SETTINGS_OUTPUT_URI, Some(&uri));
            settings.set(gtk::PRINT_SETTINGS_OUTPUT_FILE_FORMAT, Some("pdf"));
            op.set_print_settings(&settings);

            let page = gtk::PageSetup::new();
            page.set_paper_size(&gtk::PaperSize::new(Some("iso_a4")));
            page.set_orientation(gtk::PageOrientation::Portrait);
            for set in [
                gtk::PageSetup::set_top_margin,
                gtk::PageSetup::set_bottom_margin,
                gtk::PageSetup::set_left_margin,
                gtk::PageSetup::set_right_margin,
            ] {
                set(&page, 8.0, gtk::Unit::Mm);
            }
            op.set_page_setup(&page);

            let tx = Rc::new(RefCell::new(Some(tx)));
            // La operación se mantiene viva hasta que termina (se suelta en el callback).
            let keep: Rc<RefCell<Option<webkit2gtk::PrintOperation>>> =
                Rc::new(RefCell::new(Some(op.clone())));
            {
                let (tx, keep) = (tx.clone(), keep.clone());
                op.connect_failed(move |_, err| {
                    if let Some(t) = tx.borrow_mut().take() {
                        let _ = t.send(Err(format!("No se pudo generar el PDF: {err}")));
                    }
                    keep.borrow_mut().take();
                });
            }
            {
                let (tx, keep) = (tx.clone(), keep.clone());
                op.connect_finished(move |_| {
                    if let Some(t) = tx.borrow_mut().take() {
                        let _ = t.send(Ok(()));
                    }
                    keep.borrow_mut().take();
                });
            }
            op.print();
        })
        .map_err(|e| format!("No se pudo acceder al visor web: {e}"))?;

    match rx.await {
        Ok(Ok(())) => Ok(ExportPdfResult { direct: true }),
        Ok(Err(e)) => Err(e),
        Err(_) => Err("La exportación a PDF se interrumpió".to_string()),
    }
}

#[cfg(not(target_os = "linux"))]
#[tauri::command]
pub async fn export_pdf(
    webview: tauri::WebviewWindow,
    _path: String,
) -> Result<ExportPdfResult, String> {
    webview
        .print()
        .map_err(|e| format!("No se pudo abrir el diálogo de impresión: {e}"))?;
    Ok(ExportPdfResult { direct: false })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn uri_is_percent_encoded() {
        assert_eq!(path_to_file_uri("/home/a/hoja.pdf"), "file:///home/a/hoja.pdf");
        assert_eq!(
            path_to_file_uri("/home/ñu/mi hoja #1.pdf"),
            "file:///home/%C3%B1u/mi%20hoja%20%231.pdf"
        );
    }
}
