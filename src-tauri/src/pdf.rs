//! Exportación a PDF de la hoja actual.
//!
//! Linux: se usa `PrintOperation` de WebKitGTK con la impresora virtual
//! "Print to File" (buscada por capacidades, no por nombre, porque GTK la
//! traduce al idioma del usuario), sin diálogo. Windows: `PrintToPdf` de WebView2
//! (`ICoreWebView2_7`), sin diálogo; si el runtime no lo admite o falla, se abre el
//! diálogo de impresión. Otros sistemas: el diálogo de impresión del sistema (donde
//! se puede elegir "Guardar como PDF"). En los modos directos, el fondo de la hoja
//! oscura se completa después con `pdf_background.rs`.

use serde::Serialize;

use crate::pdf_background::{paint_page_backgrounds, parse_hex_color};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportPdfResult {
    /// `true` si el PDF se escribió directamente en `path`; `false` si solo se
    /// abrió el diálogo de impresión del sistema.
    pub direct: bool,
}

/// Error cuando GTK no tiene ninguna impresora virtual que escriba PDF.
#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
const NO_FILE_PRINTER_MSG: &str = "No se encontró la impresora virtual para guardar PDF \
    (Imprimir a un archivo). Instala el paquete de backends de impresión de GTK \
    (p. ej. libgtk-3-common / gtk3 print backends).";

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

/// Elige la impresora de GTK que escribe a un archivo: virtual y capaz de
/// producir PDF. Si hay varias, prefiere el nombre localizado de "Print to File"
/// y después el nombre en inglés; si no, la primera.
///
/// `candidates` son `(nombre, es_virtual, acepta_pdf)`.
#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
pub(crate) fn choose_file_printer(
    candidates: &[(String, bool, bool)],
    localized: Option<&str>,
) -> Option<String> {
    let usable: Vec<&str> = candidates
        .iter()
        .filter(|(_, is_virtual, accepts_pdf)| *is_virtual && *accepts_pdf)
        .map(|(name, _, _)| name.as_str())
        .collect();
    localized
        .into_iter()
        .chain(std::iter::once("Print to File"))
        .find_map(|wanted| usable.iter().copied().find(|name| *name == wanted))
        .or_else(|| usable.first().copied())
        .map(str::to_string)
}

/// Enumeración de impresoras de GTK. gtk-rs 0.19 no expone `GtkPrinter`, así que
/// se declaran a mano las funciones de `gtkprinter.h` (libgtk-3, ya enlazada).
#[cfg(target_os = "linux")]
pub(crate) mod gtk_printers {
    use std::ffi::{CStr, c_char, c_int, c_void};

    pub enum GtkPrinter {}

    type PrinterFunc = unsafe extern "C" fn(*mut GtkPrinter, *mut c_void) -> c_int;

    unsafe extern "C" {
        fn gtk_enumerate_printers(
            func: PrinterFunc,
            data: *mut c_void,
            destroy: Option<unsafe extern "C" fn(*mut c_void)>,
            wait: c_int,
        );
        fn gtk_printer_get_name(printer: *mut GtkPrinter) -> *const c_char;
        fn gtk_printer_is_virtual(printer: *mut GtkPrinter) -> c_int;
        fn gtk_printer_accepts_pdf(printer: *mut GtkPrinter) -> c_int;
    }

    #[derive(Debug, Clone)]
    pub struct PrinterInfo {
        pub name: String,
        pub is_virtual: bool,
        pub accepts_pdf: bool,
    }

    unsafe extern "C" fn collect(printer: *mut GtkPrinter, data: *mut c_void) -> c_int {
        // SAFETY: `data` es el `Vec` que pasa `enumerate`, vivo durante toda la llamada
        // (que es síncrona porque `wait` es TRUE).
        let out = unsafe { &mut *data.cast::<Vec<PrinterInfo>>() };
        // SAFETY: GTK entrega un puntero válido a una impresora durante el callback.
        let info = unsafe {
            PrinterInfo {
                name: CStr::from_ptr(gtk_printer_get_name(printer))
                    .to_string_lossy()
                    .into_owned(),
                is_virtual: gtk_printer_is_virtual(printer) != 0,
                accepts_pdf: gtk_printer_accepts_pdf(printer) != 0,
            }
        };
        out.push(info);
        0 // FALSE: seguir enumerando
    }

    /// Lista todas las impresoras de GTK. Debe llamarse desde el hilo principal de GTK.
    pub fn enumerate() -> Vec<PrinterInfo> {
        let mut out: Vec<PrinterInfo> = Vec::new();
        // SAFETY: `collect` solo usa `data` como `&mut Vec<PrinterInfo>` mientras
        // dura esta llamada síncrona (wait = TRUE); `out` sigue vivo hasta el final.
        unsafe {
            gtk_enumerate_printers(
                collect,
                (&mut out as *mut Vec<PrinterInfo>).cast::<c_void>(),
                None,
                1,
            );
        }
        out
    }
}

/// Nombre de la impresora virtual "Print to File" tal como la expone GTK en
/// este idioma (GTK la traduce con el dominio `gtk30`).
#[cfg(target_os = "linux")]
pub(crate) fn localized_print_to_file() -> String {
    gtk::glib::dgettext(Some("gtk30"), "Print to File").to_string()
}

/// Busca la impresora de GTK para guardar PDF a archivo. Debe llamarse en el hilo
/// principal de GTK.
#[cfg(target_os = "linux")]
pub(crate) fn find_file_printer() -> Option<String> {
    let localized = localized_print_to_file();
    let candidates: Vec<(String, bool, bool)> = gtk_printers::enumerate()
        .into_iter()
        .map(|p| (p.name, p.is_virtual, p.accepts_pdf))
        .collect();
    choose_file_printer(&candidates, Some(&localized))
}

/// Pinta el fondo oscuro en el PDF ya escrito. Si falla, el PDF sin fondo se conserva.
#[cfg(any(target_os = "linux", windows))]
async fn paint_background(path: String, rgb: [u8; 3]) {
    let result = tokio::task::spawn_blocking(move || {
        paint_page_backgrounds(std::path::Path::new(&path), rgb)
    })
    .await;
    match result {
        Ok(Ok(())) => {}
        Ok(Err(e)) => {
            eprintln!("[pdf] no se pudo pintar el fondo oscuro; se conserva el PDF sin fondo: {e}")
        }
        Err(e) => {
            eprintln!("[pdf] no se pudo pintar el fondo oscuro; se conserva el PDF sin fondo: {e}")
        }
    }
}

/// `background`: color `#rrggbb` de la hoja oscura. Si se indica, cada página del PDF
/// se rellena con ese color (ver `pdf_background.rs`); si no, el PDF sale tal cual.
#[cfg(target_os = "linux")]
#[tauri::command]
pub async fn export_pdf(
    webview: tauri::WebviewWindow,
    path: String,
    background: Option<String>,
) -> Result<ExportPdfResult, String> {
    use std::cell::RefCell;
    use std::rc::Rc;
    use webkit2gtk::PrintOperationExt;

    if !std::path::Path::new(&path).is_absolute() {
        return Err(format!("La ruta '{path}' no es absoluta"));
    }
    let background = background.as_deref().map(parse_hex_color).transpose()?;
    let (tx, rx) = tokio::sync::oneshot::channel::<Result<(), String>>();
    let uri = path_to_file_uri(&path);

    webview
        .with_webview(move |wv| {
            let Some(printer) = find_file_printer() else {
                let _ = tx.send(Err(NO_FILE_PRINTER_MSG.to_string()));
                return;
            };

            let view = wv.inner();
            // Sin fondos impresos, la hoja oscura saldría blanca (WebKit lo activa por defecto;
            // se fija explícitamente para no depender de ese valor).
            if let Some(settings) = webkit2gtk::WebViewExt::settings(&view) {
                webkit2gtk::SettingsExt::set_print_backgrounds(&settings, true);
            }
            let op = webkit2gtk::PrintOperation::new(&view);

            let settings = gtk::PrintSettings::new();
            settings.set_printer(&printer);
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
        Ok(Ok(())) => {
            if let Some(rgb) = background {
                paint_background(path, rgb).await;
            }
            Ok(ExportPdfResult { direct: true })
        }
        Ok(Err(e)) => Err(e),
        Err(_) => Err("La exportación a PDF se interrumpió".to_string()),
    }
}

/// Márgenes de la página (como en Linux: A4 vertical, 8 mm), en pulgadas para WebView2.
#[cfg(windows)]
const MM_PER_INCH: f64 = 25.4;

/// Imprime la página del webview a `path` con `PrintToPdf` de WebView2. `Err` si el runtime no
/// lo admite o la impresión falla (el llamador cae al diálogo del sistema).
#[cfg(windows)]
async fn print_to_pdf_webview2(webview: &tauri::WebviewWindow, path: &str) -> Result<(), String> {
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        COREWEBVIEW2_PRINT_ORIENTATION_PORTRAIT, ICoreWebView2_7, ICoreWebView2Environment6,
    };
    use webview2_com::PrintToPdfCompletedHandler;
    use windows::core::{HSTRING, Interface};

    let (tx, rx) = tokio::sync::oneshot::channel::<Result<(), String>>();
    let target = HSTRING::from(path);
    webview
        .with_webview(move |wv| {
            let start = || -> windows::core::Result<()> {
                // SAFETY: llamadas COM en el hilo de la interfaz (donde corre este cierre) sobre
                // objetos vivos que entrega Tauri.
                unsafe {
                    let core = wv.controller().CoreWebView2()?;
                    let core7: ICoreWebView2_7 = core.cast()?;
                    let env6: ICoreWebView2Environment6 = wv.environment().cast()?;
                    let ps = env6.CreatePrintSettings()?;
                    ps.SetOrientation(COREWEBVIEW2_PRINT_ORIENTATION_PORTRAIT)?;
                    ps.SetPageWidth(210.0 / MM_PER_INCH)?;
                    ps.SetPageHeight(297.0 / MM_PER_INCH)?;
                    let m = 8.0 / MM_PER_INCH;
                    ps.SetMarginTop(m)?;
                    ps.SetMarginBottom(m)?;
                    ps.SetMarginLeft(m)?;
                    ps.SetMarginRight(m)?;
                    ps.SetScaleFactor(1.0)?;
                    // Sin fondos impresos la hoja oscura saldría blanca.
                    ps.SetShouldPrintBackgrounds(true)?;
                    ps.SetShouldPrintHeaderAndFooter(false)?;
                    let handler = PrintToPdfCompletedHandler::create(Box::new(move |hr, ok| {
                        let r = match hr {
                            Ok(()) if ok => Ok(()),
                            Ok(()) => Err("WebView2 no pudo escribir el PDF".to_string()),
                            Err(e) => Err(format!("WebView2 no pudo escribir el PDF: {e}")),
                        };
                        let _ = tx.send(r);
                        Ok(())
                    }));
                    core7.PrintToPdf(&target, &ps, &handler)
                }
            };
            if let Err(e) = start() {
                // `tx` se movió al manejador: si este no llega a llamarse, `rx` recibe el cierre
                // del canal y se informa como interrupción.
                eprintln!("[pdf] PrintToPdf no disponible: {e}");
            }
        })
        .map_err(|e| format!("No se pudo acceder al visor web: {e}"))?;
    match rx.await {
        Ok(r) => r,
        Err(_) => Err("PrintToPdf no está disponible en este WebView2".to_string()),
    }
}

/// Windows: PDF directo con WebView2; si no se puede, el diálogo de impresión del sistema.
#[cfg(windows)]
#[tauri::command]
pub async fn export_pdf(
    webview: tauri::WebviewWindow,
    path: String,
    background: Option<String>,
) -> Result<ExportPdfResult, String> {
    if !std::path::Path::new(&path).is_absolute() {
        return Err(format!("La ruta '{path}' no es absoluta"));
    }
    let background = background.as_deref().map(parse_hex_color).transpose()?;
    match print_to_pdf_webview2(&webview, &path).await {
        Ok(()) => {
            if let Some(rgb) = background {
                paint_background(path, rgb).await;
            }
            Ok(ExportPdfResult { direct: true })
        }
        Err(e) => {
            eprintln!("[pdf] sin PDF directo ({e}); se abre el diálogo de impresión");
            webview
                .print()
                .map_err(|e| format!("No se pudo abrir el diálogo de impresión: {e}"))?;
            Ok(ExportPdfResult { direct: false })
        }
    }
}

#[cfg(not(any(target_os = "linux", windows)))]
#[tauri::command]
pub async fn export_pdf(
    webview: tauri::WebviewWindow,
    _path: String,
    background: Option<String>,
) -> Result<ExportPdfResult, String> {
    // El diálogo del sistema no escribe el archivo, así que no hay nada que pintar.
    let _ = background;
    webview
        .print()
        .map_err(|e| format!("No se pudo abrir el diálogo de impresión: {e}"))?;
    Ok(ExportPdfResult { direct: false })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn c(name: &str, is_virtual: bool, accepts_pdf: bool) -> (String, bool, bool) {
        (name.to_string(), is_virtual, accepts_pdf)
    }

    #[test]
    fn uri_is_percent_encoded() {
        assert_eq!(
            path_to_file_uri("/home/a/hoja.pdf"),
            "file:///home/a/hoja.pdf"
        );
        assert_eq!(
            path_to_file_uri("/home/ñu/mi hoja #1.pdf"),
            "file:///home/%C3%B1u/mi%20hoja%20%231.pdf"
        );
    }

    #[test]
    fn file_printer_localized_name() {
        let candidates = [
            c("Brother HL-L2350", false, true),
            c("Imprimir a un archivo", true, true),
        ];
        assert_eq!(
            choose_file_printer(&candidates, Some("Imprimir a un archivo")).as_deref(),
            Some("Imprimir a un archivo")
        );
    }

    #[test]
    fn file_printer_english_name() {
        let candidates = [c("Print to File", true, true)];
        assert_eq!(
            choose_file_printer(&candidates, None).as_deref(),
            Some("Print to File")
        );
    }

    #[test]
    fn file_printer_skips_virtual_without_pdf() {
        // Una impresora virtual tipo LPR que no acepta PDF no sirve.
        let candidates = [
            c("Imprimir a un archivo", true, false),
            c("Print to File", true, true),
        ];
        assert_eq!(
            choose_file_printer(&candidates, Some("Imprimir a un archivo")).as_deref(),
            Some("Print to File")
        );
        assert_eq!(
            choose_file_printer(&[c("LPR", true, false)], Some("Imprimir a un archivo")),
            None
        );
    }

    #[test]
    fn file_printer_prefers_localized_over_english_then_first() {
        let candidates = [
            c("Otra virtual", true, true),
            c("Print to File", true, true),
        ];
        assert_eq!(
            choose_file_printer(&candidates, Some("Imprimir a un archivo")).as_deref(),
            Some("Print to File")
        );
        assert_eq!(
            choose_file_printer(&[c("Otra virtual", true, true)], None).as_deref(),
            Some("Otra virtual")
        );
    }

    #[test]
    fn file_printer_none_found() {
        assert_eq!(
            choose_file_printer(&[], Some("Imprimir a un archivo")),
            None
        );
        let candidates = [c("Brother", false, true), c("Impresora", true, false)];
        assert_eq!(
            choose_file_printer(&candidates, Some("Imprimir a un archivo")),
            None
        );
    }
}
