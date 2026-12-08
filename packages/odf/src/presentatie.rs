use crate::Result;
use pptx_rs::oxml::color::Color;
use pptx_rs::oxml::simpletypes::PresetGeometry;
use pptx_rs::{Emu, Presentation, RGBColor};
use rust_odf::style::{Family, Fill, Scope};
use rust_odf::Page;
use rust_odf::{draw::ShapeKind, text::plain_text, Body, OdfDocument};

pub fn naar_pptx(doc: &OdfDocument) -> Result<Vec<u8>> {
    let Body::Pages(paginas) = &doc.body else {
        return Err("Missing ODP slides".into());
    };
    let mut deck = Presentation::new()?;
    if let Some(layout) = paginas
        .first()
        .and_then(|p| p.master_page.as_deref())
        .and_then(|n| doc.styles.master_page(n))
        .and_then(|m| m.page_layout.as_ref())
        .and_then(|n| doc.styles.page_layouts.get(n))
    {
        if let (Some(w), Some(h)) = (layout.width, layout.height) {
            deck.set_slide_size(Emu(w.emu()), Emu(h.emu()));
        }
    }
    let map = tempfile::tempdir()?;
    for pagina in paginas {
        let teller = deck.id_counter();
        let dia = deck.slides_mut().add_slide(teller)?;
        dia.set_name(pagina.name.as_deref());
        if let Some(kleur) = achtergrond(doc, pagina) {
            dia.set_background_solid(Color::RGB(kleur));
        }
        for vorm in &pagina.shapes {
            if vorm.placeholder && vorm.text.is_empty() {
                continue;
            }
            let x = Emu(vorm.x.map_or(0, |v| v.emu()));
            let y = Emu(vorm.y.map_or(0, |v| v.emu()));
            let w = Emu(vorm.width.map_or(3_600_000, |v| v.emu()));
            let h = Emu(vorm.height.map_or(900_000, |v| v.emu()));
            let mut vormen = dia.shapes_mut();
            match &vorm.kind {
                ShapeKind::TextBox => {
                    vormen.add_textbox_with_text(x, y, w, h, &plain_text(&vorm.text))?;
                }
                ShapeKind::Rect { .. } | ShapeKind::Ellipse => {
                    let soort = if matches!(vorm.kind, ShapeKind::Ellipse) {
                        PresetGeometry::Ellipse
                    } else {
                        PresetGeometry::Rectangle
                    };
                    vormen.add_shape(soort, x, y, w, h)?;
                    if !vorm.text.is_empty() {
                        vormen.add_textbox_with_text(x, y, w, h, &plain_text(&vorm.text))?;
                    }
                }
                ShapeKind::Image { href, fallback } => {
                    let data = doc
                        .binaries
                        .get(href)
                        .or_else(|| fallback.as_ref().and_then(|pad| doc.binaries.get(pad)))
                        .ok_or("Missing embedded ODP image")?;
                    let ext = if data.starts_with(b"\x89PNG") {
                        "png"
                    } else if data.starts_with(&[0xff, 0xd8]) {
                        "jpg"
                    } else {
                        return Err("Unsupported embedded ODP image type".into());
                    };
                    let pad = map.path().join(format!("image.{ext}"));
                    std::fs::write(&pad, data)?;
                    vormen.add_picture(&pad, x, y, w, h)?;
                }
                _ => {
                    return Err(
                        "This ODP drawing object cannot yet be converted without loss".into(),
                    )
                }
            }
        }
        let notities = pagina
            .notes
            .iter()
            .map(|n| plain_text(&n.text))
            .collect::<Vec<_>>()
            .join("\n");
        if !notities.is_empty() {
            dia.set_notes_text(Some(&notities));
        }
    }
    Ok(deck.to_bytes()?)
}

fn achtergrond(doc: &OdfDocument, pagina: &Page) -> Option<RGBColor> {
    let mut opmaak = pagina
        .style
        .as_deref()
        .map(|naam| {
            doc.styles
                .inherited(Scope::Content, Family::DrawingPage, naam)
                .graphic
        })
        .unwrap_or_default();
    if opmaak.background_visible != Some(false) && opmaak.fill.is_none() {
        if let Some(naam) = pagina
            .master_page
            .as_deref()
            .and_then(|naam| doc.styles.master_page(naam))
            .and_then(|model| model.style.as_deref())
        {
            opmaak.inherit(
                &doc.styles
                    .inherited(Scope::Styles, Family::DrawingPage, naam)
                    .graphic,
            );
        }
    }
    if opmaak.fill != Some(Fill::Solid) || opmaak.opacity.is_some_and(|alpha| alpha < 1.0) {
        return None;
    }
    let hex = opmaak.fill_color.as_deref()?.trim_start_matches('#');
    if hex.len() != 6 || !hex.bytes().all(|c| c.is_ascii_hexdigit()) {
        return None;
    }
    let kleur = u32::from_str_radix(hex, 16).ok()?;
    Some(RGBColor(
        (kleur >> 16) as u8,
        (kleur >> 8) as u8,
        kleur as u8,
    ))
}
