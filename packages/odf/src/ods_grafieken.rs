//! Neem gangbare ODS-grafieken met verwijzingen naar werkbladcellen over.
use roxmltree::{Document, Node};
use rust_xlsxwriter::{Chart, ChartType, Workbook};
use std::io::{Cursor, Read};
use zip::ZipArchive;

const CHART: &str = "urn:oasis:names:tc:opendocument:xmlns:chart:1.0";
const DRAW: &str = "urn:oasis:names:tc:opendocument:xmlns:drawing:1.0";
const MANIFEST: &str = "urn:oasis:names:tc:opendocument:xmlns:manifest:1.0";
const TABLE: &str = "urn:oasis:names:tc:opendocument:xmlns:table:1.0";
const STYLE: &str = "urn:oasis:names:tc:opendocument:xmlns:style:1.0";
const SVG: &str = "urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0";
const XLINK: &str = "http://www.w3.org/1999/xlink";
const MAX_GRAFIEKEN: usize = 64;
const MAX_GRAFIEKPUNTEN: u32 = 250_000;

type Pakket<'a> = ZipArchive<Cursor<&'a [u8]>>;
type Reeks<'a> = (&'a str, u32, u16, u32, u16);

fn lees(pakket: &mut Pakket, pad: &str, max: u64) -> Option<String> {
    let deel = pakket.by_name(pad).ok()?;
    if deel.size() > max {
        return None;
    }
    let mut tekst = String::new();
    deel.take(max + 1).read_to_string(&mut tekst).ok()?;
    (tekst.len() as u64 <= max).then_some(tekst)
}

fn reeks<'a>(adres: &str, bladen: &'a [&str]) -> Option<Reeks<'a>> {
    use spreadsheet_ods::refs::{parse_cellrange, parse_cellref};
    let (blad, boven, links, onder, rechts) = if let Ok(ref_) = parse_cellrange(adres) {
        let blad = ref_.table()?;
        if ref_.iri().is_some() || ref_.to_table().is_some_and(|einde| einde != blad) {
            return None;
        }
        (
            blad.clone(),
            ref_.row(),
            ref_.col(),
            ref_.to_row(),
            ref_.to_col(),
        )
    } else {
        let cel = parse_cellref(adres).ok()?;
        if cel.iri().is_some() {
            return None;
        }
        (
            cel.table()?.clone(),
            cel.row(),
            cel.col(),
            cel.row(),
            cel.col(),
        )
    };
    // Een XLSX-reeks is één rij of één kolom. Sla grote, ongeldige en externe reeksen over.
    if boven > onder
        || links > rechts
        || onder >= 1_048_576
        || rechts >= 16_384
        || (boven != onder && links != rechts)
        || onder - boven + rechts - links >= 10_000
    {
        return None;
    }
    let naam = bladen.iter().copied().find(|naam| *naam == blad)?;
    Some((naam, boven, links as u16, onder, rechts as u16))
}

fn pixellengte(tekst: Option<&str>) -> Option<u32> {
    let maat = tekst?;
    let (waarde, factor) = [
        ("cm", 96.0 / 2.54),
        ("mm", 96.0 / 25.4),
        ("in", 96.0),
        ("pt", 96.0 / 72.0),
        ("px", 1.0),
    ]
    .into_iter()
    .find_map(|(eenheid, factor)| maat.strip_suffix(eenheid).map(|waarde| (waarde, factor)))?;
    let px = waarde.parse::<f64>().ok()? * factor;
    (px.is_finite() && (0.0..=32768.0).contains(&px)).then_some(px.round() as u32)
}

fn klasse<'a>(node: Node<'a, 'a>) -> Option<&'a str> {
    let (prefix, soort) = node.attribute((CHART, "class"))?.split_once(':')?;
    (node.lookup_namespace_uri(Some(prefix)) == Some(CHART)).then_some(soort)
}

fn maak_grafiek(
    pakket: &mut Pakket,
    pad: &str,
    bladen: &[&str],
    frame: Node,
) -> Option<(Chart, u32)> {
    let xml = lees(pakket, pad, 2 * 1024 * 1024)?;
    let doc = Document::parse(&xml).ok()?;
    let grafiek = doc
        .descendants()
        .find(|n| n.has_tag_name((CHART, "chart")))?;
    let plot = grafiek
        .children()
        .find(|n| n.has_tag_name((CHART, "plot-area")))?;
    let eigenschappen = plot.attribute((CHART, "style-name")).and_then(|naam| {
        doc.descendants()
            .find(|n| {
                n.has_tag_name((STYLE, "style")) && n.attribute((STYLE, "name")) == Some(naam)
            })
            .and_then(|n| {
                n.children()
                    .find(|n| n.has_tag_name((STYLE, "chart-properties")))
            })
    });
    let instelling = |sleutel| eigenschappen.and_then(|n| n.attribute((CHART, sleutel)));
    let aan = |sleutel| matches!(instelling(sleutel), Some("1" | "true"));
    if aan("three-dimensional") || aan("percentage") {
        return None;
    }
    let type_ = klasse(grafiek)?;
    let soort = match (type_, aan("stacked")) {
        ("bar", true) if !aan("vertical") => ChartType::ColumnStacked,
        ("bar", false) if aan("vertical") => ChartType::Bar,
        ("bar", false) => ChartType::Column,
        ("line", false) => ChartType::Line,
        ("area", false) => ChartType::Area,
        ("circle", false) => ChartType::Pie,
        ("ring", false) => ChartType::Doughnut,
        ("scatter", false) => ChartType::Scatter,
        _ => return None,
    };
    let mut uit = Chart::new(soort);
    if let Some(titel) = grafiek
        .children()
        .find(|n| n.has_tag_name((CHART, "title")))
    {
        let tekst: String = titel
            .descendants()
            .filter(Node::is_text)
            .filter_map(|n| n.text())
            .collect();
        let tekst = tekst.trim();
        // De XLSX-schrijver leest tekst die met '=' begint als celverwijzing.
        if !tekst.is_empty() && !tekst.starts_with('=') {
            uit.title().set_name(tekst);
        }
    }
    if let Some(breedte) = pixellengte(frame.attribute((SVG, "width"))).filter(|n| *n > 0) {
        uit.set_width(breedte);
    }
    if let Some(hoogte) = pixellengte(frame.attribute((SVG, "height"))).filter(|n| *n > 0) {
        uit.set_height(hoogte);
    }
    let primaire_as = plot
        .children()
        .find(|n| n.has_tag_name((CHART, "axis")) && n.attribute((CHART, "dimension")) == Some("y"))
        .and_then(|n| n.attribute((CHART, "name")));
    let categorie = plot
        .descendants()
        .find(|n| n.has_tag_name((CHART, "categories")));
    let categorie = match categorie {
        Some(knoop) => Some(reeks(
            knoop.attribute((TABLE, "cell-range-address"))?,
            bladen,
        )?),
        None => None,
    };
    let mut aantal = 0;
    let mut punten = 0;
    let lengte = |r: Reeks| 1 + r.3 - r.1 + u32::from(r.4 - r.2);
    for serie in plot
        .children()
        .filter(|n| n.has_tag_name((CHART, "series")))
    {
        aantal += 1;
        if aantal > 32
            || (aantal > 1 && matches!(type_, "circle" | "ring"))
            || (serie.attribute((CHART, "class")).is_some() && klasse(serie) != Some(type_))
            || serie
                .attribute((CHART, "attached-axis"))
                .is_some_and(|as_| Some(as_) != primaire_as)
        {
            return None;
        }
        let waarden = reeks(
            serie.attribute((CHART, "values-cell-range-address"))?,
            bladen,
        )?;
        let domeinen = serie.children().filter(|n| n.has_tag_name((CHART, "domain")));
        let categorie = if type_ == "scatter" {
            let mut domeinen = domeinen;
            let x = domeinen.next()?;
            if domeinen.next().is_some() {
                return None;
            }
            Some(reeks(x.attribute((TABLE, "cell-range-address"))?, bladen)?)
        } else {
            categorie
        };
        punten += lengte(waarden) + categorie.map_or(0, lengte);
        let doel = uit.add_series().set_values(waarden);
        if let Some(categorie) = categorie {
            if lengte(categorie) != lengte(waarden) {
                return None;
            }
            doel.set_categories(categorie);
        }
        if let Some(label) = serie.attribute((CHART, "label-cell-address")) {
            let (blad, rij, kol, onder, rechts) = reeks(label, bladen)?;
            if rij != onder || kol != rechts {
                return None;
            }
            doel.set_name((blad, rij, kol));
        }
    }
    (aantal > 0).then_some((uit, punten))
}

pub(crate) fn voeg_toe(bytes: &[u8], bladen: &[&str], boek: &mut Workbook) -> Option<()> {
    let mut pakket = Pakket::new(Cursor::new(bytes)).ok()?;
    let manifest = lees(&mut pakket, "META-INF/manifest.xml", 4 * 1024 * 1024)?;
    let doc = Document::parse(&manifest).ok()?;
    let mappen: std::collections::HashSet<_> = doc
        .descendants()
        .filter(|n| {
            n.has_tag_name((MANIFEST, "file-entry"))
                && n.attribute((MANIFEST, "media-type"))
                    == Some("application/vnd.oasis.opendocument.chart")
        })
        .filter_map(|n| n.attribute((MANIFEST, "full-path")))
        .collect();
    if mappen.is_empty() {
        return Some(());
    }
    let content = lees(&mut pakket, "content.xml", 8 * 1024 * 1024)?;
    let doc = Document::parse(&content).ok()?;
    let mut verwerkt = 0;
    let mut resterend = MAX_GRAFIEKPUNTEN;
    for frame in doc
        .descendants()
        .filter(|n| n.has_tag_name((DRAW, "frame")))
    {
        let Some(pad) = frame
            .children()
            .find(|n| n.has_tag_name((DRAW, "object")))
            .and_then(|n| n.attribute((XLINK, "href")))
            .map(|pad| pad.strip_prefix("./").unwrap_or(pad).trim_end_matches('/'))
        else {
            continue;
        };
        let map = format!("{pad}/");
        if pad.contains([':', '\\'])
            || pad.split('/').any(|deel| matches!(deel, "" | "." | ".."))
            || !mappen.contains(map.as_str())
        {
            continue;
        }
        let Some(index) = frame
            .ancestors()
            .find(|n| n.has_tag_name((TABLE, "table")))
            .and_then(|n| n.attribute((TABLE, "name")))
            .and_then(|naam| bladen.iter().position(|blad| *blad == naam))
        else {
            continue;
        };
        verwerkt += 1;
        if verwerkt > MAX_GRAFIEKEN {
            break;
        }
        if let Some((grafiek, punten)) =
            maak_grafiek(&mut pakket, &format!("{pad}/content.xml"), bladen, frame)
        {
            if punten > resterend {
                continue;
            }
            resterend -= punten;
            let x = pixellengte(frame.attribute((SVG, "x"))).unwrap_or(0);
            let y = pixellengte(frame.attribute((SVG, "y"))).unwrap_or(0);
            // Approximeer de fysieke positie op het standaardraster van het nieuwe werkblad.
            let _ = boek
                .worksheet_from_index(index)
                .ok()?
                .insert_chart_with_offset(y / 20, (x / 64) as u16, &grafiek, x % 64, y % 20);
        }
    }
    Some(())
}
