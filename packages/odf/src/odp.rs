//! Schrijf de pagina's in de volgorde van de presentatierelaties. Een dianummer in
//! een bestandsnaam is niet de weergavevolgorde (bijvoorbeeld na verslepen).
use crate::Result;
use quick_xml::escape::escape;
use roxmltree::{Document, Node};
use std::collections::HashMap;
use std::io::{Cursor, Read, Write};
use zip::{write::SimpleFileOptions, CompressionMethod, ZipArchive, ZipWriter};

const A: &str = "http://schemas.openxmlformats.org/drawingml/2006/main";
const R: &str = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const MIME: &str = "application/vnd.oasis.opendocument.presentation";
const NS: &str = r#"xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:presentation="urn:oasis:names:tc:opendocument:xmlns:presentation:1.0" xmlns:xlink="http://www.w3.org/1999/xlink" office:version="1.3""#;

type Pakket<'a> = ZipArchive<Cursor<&'a [u8]>>;
fn xml(p: &mut Pakket, pad: &str) -> Result<String> {
    let mut s = String::new();
    p.by_name(pad)?.read_to_string(&mut s)?;
    Ok(s)
}
fn kind<'a>(n: Node<'a, 'a>, naam: &str) -> Option<Node<'a, 'a>> {
    n.children()
        .find(|k| k.is_element() && k.tag_name().name() == naam)
}
fn mm(n: Option<Node>, naam: &str, standaard: f64) -> Result<f64> {
    match n.and_then(|n| n.attribute(naam)) {
        Some(s) => Ok(s.parse::<i64>()? as f64 / 36_000.0),
        None => Ok(standaard),
    }
}
fn relaties(p: &mut Pakket, bron: &str) -> Result<HashMap<String, (String, String)>> {
    let (basis, naam) = bron.rsplit_once('/').unwrap_or(("", bron));
    let relpad = if basis.is_empty() {
        format!("_rels/{naam}.rels")
    } else {
        format!("{basis}/_rels/{naam}.rels")
    };
    let mut uit = HashMap::new();
    if p.index_for_name(&relpad).is_none() {
        return Ok(uit);
    }
    let tekst = xml(p, &relpad)?;
    for r in Document::parse(&tekst)?
        .root_element()
        .children()
        .filter(Node::is_element)
    {
        if r.attribute("TargetMode") == Some("External") {
            continue;
        }
        let doel = r.attribute("Target").ok_or("Missing relationship target")?;
        let mut delen: Vec<_> = if doel.starts_with('/') {
            vec![]
        } else {
            basis.split('/').filter(|s| !s.is_empty()).collect()
        };
        for deel in doel.split('/') {
            match deel {
                "" | "." => {}
                ".." => {
                    delen.pop().ok_or("Invalid relationship target")?;
                }
                d => delen.push(d),
            }
        }
        let id = r.attribute("Id").ok_or("Missing relationship id")?;
        if uit
            .insert(
                id.to_owned(),
                (
                    delen.join("/"),
                    r.attribute("Type").unwrap_or("").to_owned(),
                ),
            )
            .is_some()
        {
            return Err("Duplicate presentation relationship".into());
        }
    }
    Ok(uit)
}
fn alineas(vorm: Node) -> String {
    let mut uit = String::new();
    for p in vorm
        .descendants()
        .filter(|n| n.is_element() && n.tag_name().name() == "p")
    {
        uit.push_str("<text:p>");
        for n in p.descendants().filter(Node::is_element) {
            match n.tag_name().name() {
                "t" => uit.push_str(&escape(n.text().unwrap_or(""))),
                "br" => uit.push_str("<text:line-break/>"),
                _ => {}
            }
        }
        uit.push_str("</text:p>");
    }
    uit
}
struct Beeld {
    naam: String,
    mime: &'static str,
    bytes: Vec<u8>,
}
fn dia(
    p: &mut Pakket,
    pad: &str,
    nummer: usize,
    beelden: &mut HashMap<String, Beeld>,
    paginastijlen: &mut String,
) -> Result<String> {
    let bron = xml(p, pad)?;
    let doc = Document::parse(&bron)?;
    let rel = relaties(p, pad)?;
    let inhoud = kind(doc.root_element(), "cSld").ok_or("Missing slide content")?;
    let boom = kind(inhoud, "spTree").ok_or("Missing slide shapes")?;
    let naam = inhoud
        .attribute("name")
        .filter(|s| !s.is_empty())
        .map(str::to_owned)
        .unwrap_or_else(|| format!("Slide {nummer}"));
    let kleur = kind(inhoud, "bg")
        .and_then(|bg| kind(bg, "bgPr"))
        .and_then(|pr| pr.children().find(|n| n.has_tag_name((A, "solidFill"))))
        .and_then(|vulling| vulling.children().find(|n| n.has_tag_name((A, "srgbClr"))))
        .filter(|kleur| !kleur.children().any(|n| n.is_element()))
        .and_then(|kleur| kleur.attribute("val"))
        .filter(|hex| hex.len() == 6 && hex.bytes().all(|c| c.is_ascii_hexdigit()));
    let stijl = kleur.map(|hex| {
        paginastijlen.push_str(&format!(r##"<style:style style:name="Dia{nummer}" style:family="drawing-page"><style:drawing-page-properties draw:fill="solid" draw:fill-color="#{hex}"/></style:style>"##));
        format!(r#" draw:style-name="Dia{nummer}""#)
    }).unwrap_or_default();
    let mut uit = format!(
        r#"<draw:page draw:name="{}" xml:id="slide{nummer}" draw:master-page-name="Default"{stijl}>"#,
        escape(&naam)
    );
    for vorm in boom.children().filter(Node::is_element) {
        let soort = vorm.tag_name().name();
        if matches!(soort, "nvGrpSpPr" | "grpSpPr" | "extLst") {
            continue;
        }
        let sp = kind(vorm, "spPr");
        let xfrm = sp.and_then(|n| kind(n, "xfrm"));
        let off = xfrm.and_then(|n| kind(n, "off"));
        let ext = xfrm.and_then(|n| kind(n, "ext"));
        let maat = format!(
            r#"svg:x="{}mm" svg:y="{}mm" svg:width="{}mm" svg:height="{}mm""#,
            mm(off, "x", 0.)?,
            mm(off, "y", 0.)?,
            mm(ext, "cx", 100.)?,
            mm(ext, "cy", 25.)?
        );
        match soort {
            "sp" => {
                let tekst = kind(vorm, "txBody").map(alineas).unwrap_or_default();
                let geo = sp
                    .and_then(|n| kind(n, "prstGeom"))
                    .and_then(|n| n.attribute("prst"));
                if !tekst.is_empty() {
                    uit.push_str(&format!(
                        "<draw:frame {maat}><draw:text-box>{tekst}</draw:text-box></draw:frame>"
                    ));
                } else {
                    let tag = match geo {
                        Some("rect" | "roundRect") => "draw:rect",
                        Some("ellipse") => "draw:ellipse",
                        _ => return Err("Unsupported slide geometry".into()),
                    };
                    uit.push_str(&format!("<{tag} {maat}/>"));
                }
            }
            "pic" => {
                let id = vorm
                    .descendants()
                    .find(|n| n.is_element() && n.tag_name().name() == "blip")
                    .and_then(|n| n.attribute((R, "embed")))
                    .ok_or("Expected an embedded picture")?;
                let (doel, ty) = rel.get(id).ok_or("Missing picture part")?;
                if !ty.ends_with("/image") {
                    return Err("Invalid picture relationship".into());
                }
                if !beelden.contains_key(doel) {
                    let mut data = Vec::new();
                    p.by_name(doel)?.read_to_end(&mut data)?;
                    let (ext, mime) = if data.starts_with(b"\x89PNG\r\n\x1a\n") {
                        ("png", "image/png")
                    } else if data.starts_with(&[0xff, 0xd8]) {
                        ("jpg", "image/jpeg")
                    } else {
                        return Err("Unsupported embedded picture type".into());
                    };
                    let naam = format!("Pictures/image{}.{ext}", beelden.len() + 1);
                    beelden.insert(
                        doel.clone(),
                        Beeld {
                            naam,
                            mime,
                            bytes: data,
                        },
                    );
                }
                let naam = &beelden[doel].naam;
                uit.push_str(&format!(r#"<draw:frame {maat}><draw:image xlink:href="{naam}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/></draw:frame>"#));
            }
            _ => return Err(format!("Unsupported slide object: {soort}").into()),
        }
    }
    if let Some((pad, _)) = rel.values().find(|(_, ty)| ty.ends_with("/notesSlide")) {
        let bron = xml(p, pad)?;
        let notities = Document::parse(&bron)?;
        for sp in notities
            .descendants()
            .filter(|n| n.is_element() && n.tag_name().name() == "sp")
        {
            if sp.descendants().any(|n| {
                n.is_element() && n.tag_name().name() == "ph" && n.attribute("type") == Some("body")
            }) {
                let tekst = alineas(sp);
                uit.push_str(&format!("<presentation:notes><draw:frame><draw:text-box>{tekst}</draw:text-box></draw:frame></presentation:notes>"));
                break;
            }
        }
    }
    uit.push_str("</draw:page>");
    Ok(uit)
}

pub fn schrijf(bytes: &[u8]) -> Result<Vec<u8>> {
    let mut p = Pakket::new(Cursor::new(bytes))?;
    let bron = xml(&mut p, "ppt/presentation.xml")?;
    let doc = Document::parse(&bron)?;
    let r = doc.root_element();
    let grootte = kind(r, "sldSz");
    let (w, h) = (mm(grootte, "cx", 254.)?, mm(grootte, "cy", 190.5)?);
    let rel = relaties(&mut p, "ppt/presentation.xml")?;
    let mut beelden = HashMap::new();
    let mut body = String::new();
    let mut paginastijlen = String::new();
    if let Some(lijst) = kind(r, "sldIdLst") {
        for (i, s) in lijst.children().filter(Node::is_element).enumerate() {
            let id = s.attribute((R, "id")).ok_or("Missing slide id")?;
            let (pad, ty) = rel.get(id).ok_or("Missing slide")?;
            if !ty.ends_with("/slide") {
                return Err("Invalid slide relationship".into());
            }
            body.push_str(&dia(&mut p, pad, i + 1, &mut beelden, &mut paginastijlen)?);
        }
    }
    if body.is_empty() {
        return Err("Presentation contains no slides".into());
    }
    let automatisch = if paginastijlen.is_empty() {
        String::new()
    } else {
        format!("<office:automatic-styles>{paginastijlen}</office:automatic-styles>")
    };
    let content = format!(
        r#"<office:document-content {NS}>{automatisch}<office:body><office:presentation>{body}</office:presentation></office:body></office:document-content>"#
    );
    let styles = format!(
        r#"<office:document-styles {NS}><office:automatic-styles><style:page-layout style:name="Layout"><style:page-layout-properties fo:page-width="{w}mm" fo:page-height="{h}mm"/></style:page-layout></office:automatic-styles><office:master-styles><style:master-page style:name="Default" style:page-layout-name="Layout"/></office:master-styles></office:document-styles>"#
    );
    let mut manifest = String::from(
        r#"<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.3">"#,
    );
    let mut zip = ZipWriter::new(Cursor::new(Vec::new()));
    zip.start_file(
        "mimetype",
        SimpleFileOptions::default().compression_method(CompressionMethod::Stored),
    )?;
    zip.write_all(MIME.as_bytes())?;
    manifest.push_str(&format!(
        r#"<manifest:file-entry manifest:full-path="/" manifest:media-type="{MIME}"/>"#
    ));
    let opts = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
    let mut delen = vec![
        ("content.xml", "text/xml", content.as_bytes()),
        ("styles.xml", "text/xml", styles.as_bytes()),
    ];
    delen.extend(
        beelden
            .values()
            .map(|b| (b.naam.as_str(), b.mime, b.bytes.as_slice())),
    );
    delen.sort_by_key(|deel| deel.0);
    for (pad, mime, data) in delen {
        zip.start_file(pad, opts)?;
        zip.write_all(data)?;
        manifest.push_str(&format!(
            r#"<manifest:file-entry manifest:full-path="{pad}" manifest:media-type="{mime}"/>"#
        ));
    }
    manifest.push_str("</manifest:manifest>");
    zip.start_file("META-INF/manifest.xml", opts)?;
    zip.write_all(manifest.as_bytes())?;
    Ok(zip.finish()?.into_inner())
}
