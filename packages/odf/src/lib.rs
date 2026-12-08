//! Lokale omzetting tussen OpenDocument en de OOXML-pakketten van de drie editors.
mod formule;
#[cfg(feature = "documenten")]
mod odp;
#[cfg(feature = "documenten")]
mod ods_grafieken;
#[cfg(feature = "documenten")]
mod presentatie;
mod rekenblad;

use quick_xml::{events::Event, Reader};
#[cfg(feature = "documenten")]
use rust_odf::{Limits, OdfDocument, OdfFamily};
#[cfg(feature = "documenten")]
use std::io::Write;
use std::io::{Cursor, Read};
type Result<T> = std::result::Result<T, Box<dyn std::error::Error>>;

pub fn ondersteunt(bron: &str, doel: &str, module: &str) -> bool {
    match (bron, doel, module) {
        ("ods", "xlsx", "xlsx") | ("xlsx", "ods", "xlsx") => true,
        #[cfg(feature = "documenten")]
        ("odt", "docx", "docx")
        | ("docx", "odt", "docx")
        | ("odp", "pptx", "pptx")
        | ("pptx", "odp", "pptx") => true,
        _ => false,
    }
}

// Grenzen gelden ook voor directe IPC-aanroepen buiten de frontend.
fn controleer_pakket(bytes: &[u8], bron: &str) -> Result<()> {
    const MIB: u64 = 1024 * 1024;
    if bytes.len() as u64 > 100 * MIB {
        return Err("Document exceeds 100 MiB".into());
    }
    let mut zip = zip::ZipArchive::new(Cursor::new(bytes))?;
    if zip.len() > 20_000 {
        return Err("Too many document parts".into());
    }
    let mut totaal = 0u64;
    let mut namen = std::collections::HashSet::new();
    for i in 0..zip.len() {
        let deel = zip.by_index(i)?;
        totaal = totaal.saturating_add(deel.size());
        if totaal > 256 * MIB || deel.size() > 64 * MIB || !namen.insert(deel.name().to_owned()) {
            return Err("Oversized or ambiguous document package".into());
        }
        if deel.name().ends_with(".xml") || deel.name().ends_with(".rels") {
            let mut xml = Reader::from_reader(std::io::BufReader::new(deel.take(64 * MIB + 1)));
            let mut buffer = Vec::new();
            let mut diepte = 0usize;
            let model_met_kopieen = matches!(bron, "odt" | "docx");
            let mut modelgrootte = 0u64;
            loop {
                let begin = xml.buffer_position();
                let event = xml.read_event_into(&mut buffer)?;
                // Deze lezers bewaren zowel de kinderlijst als de geordende inhoud.
                // Begrens ook het uitgewerkte boommodel voordat we het opbouwen.
                if model_met_kopieen
                    && matches!(
                        event,
                        Event::Start(_) | Event::Empty(_) | Event::Text(_) | Event::CData(_)
                    )
                {
                    let kosten = xml
                        .buffer_position()
                        .saturating_sub(begin)
                        .saturating_add(128);
                    modelgrootte =
                        modelgrootte.saturating_add(kosten.saturating_mul(1u64 << diepte.min(62)));
                    if modelgrootte > 256 * MIB {
                        return Err("XML exceeds the supported document complexity".into());
                    }
                }
                match event {
                    Event::Start(_) => {
                        diepte += 1;
                        if diepte > 256 {
                            return Err("XML nesting limit".into());
                        }
                    }
                    Event::End(_) => {
                        diepte = diepte.checked_sub(1).ok_or("Unexpected XML end tag")?
                    }
                    Event::DocType(_) => {
                        return Err("DTD is not supported in Office documents".into())
                    }
                    Event::Eof if diepte == 0 => break,
                    Event::Eof => return Err("Incomplete document XML".into()),
                    _ => {}
                }
                buffer.clear();
            }
        }
    }
    let hoofd = match bron {
        "docx" => "word/document.xml",
        "xlsx" => "xl/workbook.xml",
        "pptx" => "ppt/presentation.xml",
        _ => "content.xml",
    };
    if !namen.contains(hoofd) {
        return Err(format!("Missing {hoofd}").into());
    }
    if bron.starts_with("od") {
        let mut mime = String::new();
        zip.by_name("mimetype")?
            .take(256)
            .read_to_string(&mut mime)?;
        let soort = match bron {
            "ods" => "spreadsheet",
            "odt" => "text",
            _ => "presentation",
        };
        if mime.trim() != format!("application/vnd.oasis.opendocument.{soort}") {
            return Err("OpenDocument type does not match the filename".into());
        }
    }
    Ok(())
}

#[cfg(feature = "documenten")]
fn schrijf_odt(bytes: &[u8]) -> Result<Vec<u8>> {
    let map = tempfile::tempdir()?;
    let pad = map.path().join("document.odt");
    lo_odf::save_text_document(&pad, &lo_writer::from_docx_bytes("", bytes)?)?;
    let mut bron = zip::ZipArchive::new(std::fs::File::open(pad)?)?;
    let mut uit = zip::ZipWriter::new(Cursor::new(Vec::new()));
    for i in 0..bron.len() {
        let mut deel = bron.by_index(i)?;
        if deel.name() == "mimetype" {
            uit.raw_copy_file(deel)?;
            continue;
        }
        let opties = zip::write::SimpleFileOptions::default()
            .compression_method(zip::CompressionMethod::Deflated);
        uit.start_file(deel.name(), opties)?;
        if deel.name() == "settings.xml" {
            // De schrijver maakt een lege groep. ODF 1.3 staat lege instellingen
            // alleen toe door het optionele office:settings-element weg te laten.
            let mut xml = String::new();
            deel.read_to_string(&mut xml)?;
            uit.write_all(xml.replace("<office:settings/>", "").as_bytes())?;
        } else {
            std::io::copy(&mut deel, &mut uit)?;
        }
    }
    Ok(uit.finish()?.into_inner())
}

pub fn converteer(bytes: &[u8], bron: &str, doel: &str, module: &str) -> Result<Vec<u8>> {
    if !ondersteunt(bron, doel, module) {
        return Err("Unsupported OpenDocument conversion".into());
    }
    controleer_pakket(bytes, bron)?;
    match bron {
        "ods" => rekenblad::naar_xlsx(bytes),
        "xlsx" => rekenblad::naar_ods(bytes),
        #[cfg(feature = "documenten")]
        "odt" => {
            let doc = lo_writer::from_odt_bytes("", bytes)?;
            Ok(lo_writer::to_docx(&doc)?)
        }
        #[cfg(feature = "documenten")]
        "odp" => {
            let doc =
                OdfDocument::parse(bytes, &Limits::default()).map_err(|e| format!("{e:?}"))?;
            if doc.kind.family != OdfFamily::Presentation {
                return Err("Expected an ODP presentation".into());
            }
            presentatie::naar_pptx(&doc)
        }
        #[cfg(feature = "documenten")]
        "pptx" => odp::schrijf(bytes),
        #[cfg(feature = "documenten")]
        "docx" => schrijf_odt(bytes),
        _ => Err("Unsupported OpenDocument conversion".into()),
    }
}
