//! Fondo de las hojas oscuras en el PDF exportado.
//!
//! WebKitGTK imprime con márgenes de 8 mm y no pinta la zona de página que queda
//! fuera del contenido (los márgenes y el hueco bajo el último bloque), así que en
//! un PDF de tema oscuro esas zonas salen blancas. Tras escribir el PDF, cada página
//! recibe un flujo de contenido que rellena su caja con el color de fondo. Ese flujo
//! se antepone al contenido original, así que queda debajo de él.

#![cfg_attr(not(any(target_os = "linux", windows)), allow(dead_code))]

use std::path::{Path, PathBuf};

use lopdf::{Dictionary, Document, Object, ObjectId, Stream};

/// `[x0, y0, x1, y1]` en unidades de página.
type Rect = [f32; 4];

/// Profundidad máxima al subir por el árbol de páginas (evita bucles en PDF mal formados).
const MAX_TREE_DEPTH: usize = 64;

/// Convierte `#rrggbb` en componentes RGB.
pub(crate) fn parse_hex_color(s: &str) -> Result<[u8; 3], String> {
    let invalid = || format!("Color de fondo no válido: '{s}' (se espera #rrggbb)");
    let hex = s
        .strip_prefix('#')
        .filter(|h| h.len() == 6 && h.bytes().all(|b| b.is_ascii_hexdigit()))
        .ok_or_else(invalid)?;
    // Con 6 dígitos hexadecimales ASCII, los cortes en pares son siempre válidos.
    let comp = |i: usize| u8::from_str_radix(&hex[i..i + 2], 16).map_err(|_| invalid());
    Ok([comp(0)?, comp(2)?, comp(4)?])
}

/// Operadores que rellenan `rect` con `rgb` sin dejar estado gráfico cambiado.
fn fill_content(rgb: [u8; 3], rect: Rect) -> Vec<u8> {
    let [r, g, b] = rgb.map(|c| f32::from(c) / 255.0);
    let [x0, y0, x1, y1] = rect;
    format!(
        "q {r:.4} {g:.4} {b:.4} rg {x0} {y0} {} {} re f Q\n",
        x1 - x0,
        y1 - y0
    )
    .into_bytes()
}

/// Valor de una clave de página que puede estar en la página o heredarse de `/Pages`.
fn inherited<'a>(doc: &'a Document, page: ObjectId, key: &[u8]) -> Option<&'a Object> {
    let mut node = doc.get_dictionary(page).ok()?;
    for _ in 0..MAX_TREE_DEPTH {
        if let Ok(value) = node.get(key) {
            return doc.dereference(value).ok().map(|(_, obj)| obj);
        }
        let parent = node.get(b"Parent").ok()?.as_reference().ok()?;
        node = doc.get_dictionary(parent).ok()?;
    }
    None
}

/// Lee un rectángulo `[x0 y0 x1 y1]` (las esquinas pueden venir en cualquier orden).
fn rect_of(doc: &Document, obj: &Object) -> Option<Rect> {
    let items = obj.as_array().ok()?;
    if items.len() != 4 {
        return None;
    }
    let mut v = [0.0_f32; 4];
    for (slot, item) in v.iter_mut().zip(items) {
        *slot = doc.dereference(item).ok()?.1.as_float().ok()?;
    }
    Some([
        v[0].min(v[2]),
        v[1].min(v[3]),
        v[0].max(v[2]),
        v[1].max(v[3]),
    ])
}

fn intersect(a: Rect, b: Rect) -> Option<Rect> {
    let r = [
        a[0].max(b[0]),
        a[1].max(b[1]),
        a[2].min(b[2]),
        a[3].min(b[3]),
    ];
    (r[0] < r[2] && r[1] < r[3]).then_some(r)
}

/// Caja a rellenar: `/CropBox` recortada a `/MediaBox` si existe y no está vacía; si no, `/MediaBox`.
fn page_fill_rect(doc: &Document, page_no: u32, page: ObjectId) -> Result<Rect, String> {
    let media = inherited(doc, page, b"MediaBox")
        .and_then(|o| rect_of(doc, o))
        .ok_or_else(|| format!("la página {page_no} no tiene /MediaBox válido"))?;
    let crop = inherited(doc, page, b"CropBox")
        .and_then(|o| rect_of(doc, o))
        .and_then(|c| intersect(c, media));
    Ok(crop.unwrap_or(media))
}

/// Pone `fill` delante de `/Contents` de la página. Admite flujo único, array directo
/// o referencia a un array, y página sin `/Contents`.
fn prepend_contents(doc: &mut Document, page: ObjectId, fill: ObjectId) -> Result<(), String> {
    let existing = {
        let dict = doc.get_dictionary(page).map_err(|e| e.to_string())?;
        match dict.get(b"Contents") {
            Err(_) => Vec::new(),
            Ok(contents) => match doc.dereference(contents).map_err(|e| e.to_string())?.1 {
                Object::Null => Vec::new(),
                Object::Array(items) => items.clone(),
                // Flujo único: se conserva la referencia (o el flujo directo, tal cual).
                Object::Stream(_) => vec![contents.clone()],
                _ => return Err("/Contents no es un flujo ni un array".to_string()),
            },
        }
    };
    let mut items = Vec::with_capacity(existing.len() + 1);
    items.push(Object::Reference(fill));
    items.extend(existing);
    doc.get_dictionary_mut(page)
        .map_err(|e| e.to_string())?
        .set(b"Contents", Object::Array(items));
    Ok(())
}

/// Pinta `rgb` bajo el contenido de todas las páginas del documento en memoria.
/// Las cajas se calculan antes de tocar nada: si una página falla, el documento queda igual.
pub(crate) fn paint_document(doc: &mut Document, rgb: [u8; 3]) -> Result<(), String> {
    let plan: Vec<(ObjectId, Rect)> = doc
        .get_pages()
        .into_iter()
        .map(|(no, page)| Ok((page, page_fill_rect(doc, no, page)?)))
        .collect::<Result<_, String>>()?;
    for (page, rect) in plan {
        let fill = doc.add_object(Stream::new(Dictionary::new(), fill_content(rgb, rect)));
        prepend_contents(doc, page, fill)?;
    }
    Ok(())
}

/// Archivo temporal junto a `path` (mismo directorio, para que `rename` sea atómico).
fn temp_path_for(path: &Path) -> Result<PathBuf, String> {
    let name = path
        .file_name()
        .ok_or_else(|| format!("la ruta no tiene nombre de archivo: {}", path.display()))?;
    let mut tmp = name.to_os_string();
    tmp.push(".fondo-tmp");
    Ok(path.with_file_name(tmp))
}

/// Pinta `rgb` bajo cada página del PDF `path` y lo reemplaza de forma atómica.
/// Si cualquier paso falla, `path` queda exactamente como estaba.
pub(crate) fn paint_page_backgrounds(path: &Path, rgb: [u8; 3]) -> Result<(), String> {
    let mut doc = Document::load(path).map_err(|e| format!("no se pudo leer el PDF: {e}"))?;
    paint_document(&mut doc, rgb)?;
    let tmp = temp_path_for(path)?;
    let written: Result<(), String> = (|| {
        let file = doc
            .save(&tmp)
            .map_err(|e| format!("no se pudo escribir el PDF: {e}"))?;
        file.sync_all()
            .map_err(|e| format!("no se pudo guardar el PDF: {e}"))?;
        std::fs::rename(&tmp, path).map_err(|e| format!("no se pudo reemplazar el PDF: {e}"))
    })();
    if written.is_err() {
        let _ = std::fs::remove_file(&tmp);
    }
    written
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    const DARK: [u8; 3] = [0x12, 0x13, 0x18];
    /// Parte de la hoja pintada: el color y el primer rectángulo, con el color ya redondeado.
    const DARK_FILL: &str = "q 0.0706 0.0745 0.0941 rg";

    fn rect_obj(r: [i64; 4]) -> Object {
        Object::Array(r.iter().map(|&v| Object::Integer(v)).collect())
    }

    fn work_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("jaiden-fondo-{}-{name}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn name_obj(name: &str) -> Object {
        Object::Name(name.as_bytes().to_vec())
    }

    fn dict(pairs: Vec<(&str, Object)>) -> Dictionary {
        let mut d = Dictionary::new();
        for (key, value) in pairs {
            d.set(key, value);
        }
        d
    }

    /// PDF de tres páginas con el árbol de páginas y las cajas heredadas:
    /// - página 1: `/MediaBox` heredada y `/Contents` como array de dos flujos;
    /// - página 2: `/MediaBox` y `/CropBox` propias, `/Contents` como flujo único;
    /// - página 3: `/MediaBox` heredada y sin `/Contents`.
    fn sample_pdf() -> Document {
        let mut doc = Document::with_version("1.5");
        let pages_id = doc.new_object_id();
        let uno = doc.add_object(Stream::new(Dictionary::new(), b"BT (uno) Tj ET\n".to_vec()));
        let dos = doc.add_object(Stream::new(Dictionary::new(), b"BT (dos) Tj ET\n".to_vec()));
        let tres = doc.add_object(Stream::new(
            Dictionary::new(),
            b"BT (tres) Tj ET\n".to_vec(),
        ));

        let page1 = doc.add_object(dict(vec![
            ("Type", name_obj("Page")),
            ("Parent", Object::Reference(pages_id)),
            (
                "Contents",
                Object::Array(vec![Object::Reference(uno), Object::Reference(dos)]),
            ),
        ]));
        let page2 = doc.add_object(dict(vec![
            ("Type", name_obj("Page")),
            ("Parent", Object::Reference(pages_id)),
            ("MediaBox", rect_obj([0, 0, 600, 800])),
            ("CropBox", rect_obj([10, 10, 590, 790])),
            ("Contents", Object::Reference(tres)),
        ]));
        let page3 = doc.add_object(dict(vec![
            ("Type", name_obj("Page")),
            ("Parent", Object::Reference(pages_id)),
        ]));
        let pages = dict(vec![
            ("Type", name_obj("Pages")),
            (
                "Kids",
                Object::Array(vec![
                    Object::Reference(page1),
                    Object::Reference(page2),
                    Object::Reference(page3),
                ]),
            ),
            ("Count", Object::Integer(3)),
            ("MediaBox", rect_obj([0, 0, 595, 842])),
        ]);
        doc.objects.insert(pages_id, Object::Dictionary(pages));
        let catalog = doc.add_object(dict(vec![
            ("Type", name_obj("Catalog")),
            ("Pages", Object::Reference(pages_id)),
        ]));
        doc.trailer.set("Root", Object::Reference(catalog));
        doc
    }

    fn page_ids(doc: &Document) -> Vec<ObjectId> {
        doc.get_pages().into_values().collect()
    }

    #[test]
    fn hex_color_is_validated() {
        assert_eq!(parse_hex_color("#121318"), Ok([0x12, 0x13, 0x18]));
        assert_eq!(parse_hex_color("#FFFFFF"), Ok([255, 255, 255]));
        for bad in [
            "121318", "#12131", "#1213189", "#12131g", "#fff", "", "#ñ1234",
        ] {
            assert!(parse_hex_color(bad).is_err(), "debería rechazar {bad:?}");
        }
    }

    #[test]
    fn paints_every_page_under_the_original_content() {
        let dir = work_dir("todas");
        let path = dir.join("hoja.pdf");
        sample_pdf().save(&path).unwrap();

        paint_page_backgrounds(&path, DARK).unwrap();

        let doc = Document::load(&path).unwrap();
        let pages = page_ids(&doc);
        assert_eq!(pages.len(), 3);

        // Página 1: el array original de dos flujos pasa a tener el relleno delante.
        assert_eq!(doc.get_page_contents(pages[0]).len(), 3);
        let s1 = String::from_utf8_lossy(&doc.get_page_content(pages[0])).into_owned();
        assert!(
            s1.starts_with(&format!("{DARK_FILL} 0 0 595 842 re f Q")),
            "{s1}"
        );
        assert!(s1.find("re f Q").unwrap() < s1.find("uno").unwrap());
        assert!(s1.find("uno").unwrap() < s1.find("dos").unwrap());

        // Página 2: el flujo único se convierte en array; la caja es CropBox recortada.
        assert_eq!(doc.get_page_contents(pages[1]).len(), 2);
        let s2 = String::from_utf8_lossy(&doc.get_page_content(pages[1])).into_owned();
        assert!(
            s2.starts_with(&format!("{DARK_FILL} 10 10 580 780 re f Q")),
            "{s2}"
        );
        assert!(s2.contains("(tres)"));

        // Página 3: sin /Contents, solo el relleno con la MediaBox heredada.
        let s3 = String::from_utf8_lossy(&doc.get_page_content(pages[2])).into_owned();
        assert!(
            s3.starts_with(&format!("{DARK_FILL} 0 0 595 842 re f Q")),
            "{s3}"
        );

        assert!(!temp_path_for(&path).unwrap().exists());
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn contents_given_as_reference_to_array_are_kept() {
        let mut doc = sample_pdf();
        let pages = page_ids(&doc);
        // Se reemplaza el /Contents de la página 1 por una referencia a un array indirecto.
        let streams = match doc
            .get_dictionary(pages[0])
            .unwrap()
            .get(b"Contents")
            .unwrap()
        {
            Object::Array(items) => items.clone(),
            other => panic!("se esperaba array, llegó {other:?}"),
        };
        let indirect = doc.add_object(Object::Array(streams));
        doc.get_dictionary_mut(pages[0])
            .unwrap()
            .set(b"Contents", Object::Reference(indirect));

        paint_document(&mut doc, DARK).unwrap();

        let s = String::from_utf8_lossy(&doc.get_page_content(pages[0])).into_owned();
        assert!(s.starts_with(DARK_FILL), "{s}");
        assert!(s.contains("(uno)") && s.contains("(dos)"));
    }

    #[test]
    fn document_is_unchanged_when_a_page_has_no_media_box() {
        let mut doc = sample_pdf();
        let pages = page_ids(&doc);
        let pages_id = match doc
            .get_dictionary(pages[0])
            .unwrap()
            .get(b"Parent")
            .unwrap()
        {
            Object::Reference(id) => *id,
            other => panic!("se esperaba referencia, llegó {other:?}"),
        };
        doc.get_dictionary_mut(pages_id)
            .unwrap()
            .remove(b"MediaBox");

        let err = paint_document(&mut doc, DARK).unwrap_err();
        assert!(err.contains("MediaBox"), "{err}");
        assert_eq!(doc.get_page_contents(pages[0]).len(), 2);
        assert!(
            doc.get_dictionary(pages[2])
                .unwrap()
                .get(b"Contents")
                .is_err()
        );
    }

    #[test]
    fn invalid_file_is_left_untouched() {
        let dir = work_dir("invalido");
        let path = dir.join("roto.pdf");
        let original = b"esto no es un PDF".to_vec();
        fs::write(&path, &original).unwrap();

        assert!(paint_page_backgrounds(&path, DARK).is_err());

        assert_eq!(fs::read(&path).unwrap(), original);
        assert!(!temp_path_for(&path).unwrap().exists());
        let _ = fs::remove_dir_all(dir);
    }
}
