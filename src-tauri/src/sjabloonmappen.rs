//! Sjabloonmappen (#27): de eigen map en de organisatiemap uit de voorkeuren.
//! De frontend noemt alleen de bron ("eigen" of "organisatie") en een
//! bestandsnaam; het pad komt hier uit het voorkeurenbestand, nooit uit de
//! frontend. Niet recursief, alleen sjabloonbestanden; de organisatiemap
//! wordt uitsluitend gelezen.
use std::{
    fs,
    path::{Path, PathBuf},
    time::UNIX_EPOCH,
};

/// De sjabloonformaten en het themabestand voor presentaties (#78).
const EXTENSIES: [&str; 7] = ["dotx", "xltx", "potx", "ott", "ots", "otp", "oos-theme"];
/// Bewaren kan alleen in de formaten die de app zelf schrijft.
const BEWAARBAAR: [&str; 3] = ["dotx", "xltx", "potx"];
const MAX_BYTES: u64 = 50 * 1024 * 1024;
const MAX_AANTAL: usize = 500;

#[derive(serde::Serialize, Debug, PartialEq)]
pub struct Item {
    naam: String,
    grootte: u64,
    /// Laatst gewijzigd, in milliseconden sinds 1970.
    gewijzigd: u64,
}

/// Een kale bestandsnaam (geen pad) met een van de extensies; geen verborgen of vergrendelbestanden.
fn is_sjabloon(naam: &str, extensies: &[&str]) -> bool {
    let pad = Path::new(naam);
    let extensie = pad.extension().and_then(|e| e.to_str()).unwrap_or("").to_lowercase();
    pad.file_name().and_then(|n| n.to_str()) == Some(naam)
        && !naam.contains(['/', '\\'])
        && !naam.starts_with('.')
        && !naam.starts_with("~$")
        && extensies.contains(&extensie.as_str())
}

fn lijst(map: &Path) -> Result<Vec<Item>, String> {
    let mut items = Vec::new();
    for regel in fs::read_dir(map).map_err(|e| e.to_string())?.flatten() {
        let Some(naam) = regel.file_name().to_str().map(str::to_owned) else {
            continue;
        };
        // `fs::metadata` volgt een koppeling, zodat ook een gekoppeld bestand meetelt.
        let Ok(gegevens) = fs::metadata(regel.path()) else {
            continue;
        };
        if !gegevens.is_file() || !is_sjabloon(&naam, &EXTENSIES) {
            continue;
        }
        let gewijzigd = gegevens
            .modified()
            .ok()
            .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
            .map_or(0, |d| d.as_millis() as u64);
        items.push(Item { naam, grootte: gegevens.len(), gewijzigd });
        if items.len() >= MAX_AANTAL {
            break;
        }
    }
    Ok(items)
}

fn lees(map: &Path, naam: &str) -> Result<Vec<u8>, String> {
    if !is_sjabloon(naam, &EXTENSIES) {
        return Err(crate::taal::t("errors.file.unsupportedFormat"));
    }
    let pad = map.join(naam);
    let grootte = fs::metadata(&pad).map_err(|e| e.to_string())?.len();
    if grootte == 0 || grootte > MAX_BYTES {
        return Err(crate::taal::t("errors.file.emptyOrTooLarge"));
    }
    fs::read(&pad).map_err(|e| e.to_string())
}

/// Een pad in de map dat nog niet bestaat: "naam.dotx", anders "naam (2).dotx" enzovoort.
fn vrij_pad(map: &Path, naam: &str) -> Option<PathBuf> {
    let pad = Path::new(naam);
    let stam = pad.file_stem()?.to_str()?;
    let extensie = pad.extension()?.to_str()?;
    std::iter::once(map.join(naam))
        .chain((2..100).map(|n| map.join(format!("{stam} ({n}).{extensie}"))))
        .find(|kandidaat| !kandidaat.exists())
}

/// De sjabloonbestanden in de eigen map of de organisatiemap; leeg zonder ingestelde map.
#[tauri::command]
pub async fn sjabloonmap_lijst(app: tauri::AppHandle, bron: String) -> Result<Vec<Item>, String> {
    let Some(map) = crate::voorkeuren::sjabloonmap(&app, &bron) else {
        return Ok(Vec::new());
    };
    tauri::async_runtime::spawn_blocking(move || lijst(&map))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn sjabloonmap_lees(
    app: tauri::AppHandle,
    bron: String,
    naam: String,
) -> Result<tauri::ipc::Response, String> {
    let map = crate::voorkeuren::sjabloonmap(&app, &bron)
        .ok_or_else(|| crate::taal::t("errors.file.targetFolderMissing"))?;
    tauri::async_runtime::spawn_blocking(move || lees(&map, &naam).map(tauri::ipc::Response::new))
        .await
        .map_err(|e| e.to_string())?
}

/// Bewaart een sjabloon in de eigen map (naam in de kop `x-office-naam`) en
/// geeft de gebruikte bestandsnaam terug; een bestaand bestand blijft staan.
#[tauri::command]
pub async fn sjabloonmap_bewaar(
    app: tauri::AppHandle,
    request: tauri::ipc::Request<'_>,
) -> Result<String, String> {
    let naam = request
        .headers()
        .get("x-office-naam")
        .and_then(|v| v.to_str().ok())
        .ok_or_else(|| crate::taal::t("errors.file.nameMissing"))?;
    let naam = percent_encoding::percent_decode_str(naam)
        .decode_utf8()
        .map_err(|_| crate::taal::t("errors.file.nameInvalidChars"))?
        .into_owned();
    if !is_sjabloon(&naam, &BEWAARBAAR) {
        return Err(crate::taal::t("errors.file.unsupportedFormat"));
    }
    let bytes = crate::lees_bytes(&request)?;
    let map = crate::voorkeuren::sjabloonmap(&app, "eigen")
        .ok_or_else(|| crate::taal::t("errors.file.targetFolderMissing"))?;
    tauri::async_runtime::spawn_blocking(move || {
        let pad = vrij_pad(&map, &naam).ok_or_else(|| crate::taal::t("errors.file.nameInvalidChars"))?;
        crate::schrijf_atomair(&pad, &bytes)?;
        Ok(crate::werkbestanden::bestandsnaam(&pad))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lijst_alleen_sjabloonbestanden_uit_de_map_zelf() {
        let map = tempfile::tempdir().unwrap();
        for naam in ["Brief.dotx", "Begroting.XLTX", "Huis.oos-theme", "notitie.docx", "~$Brief.dotx", ".verborgen.ott"] {
            fs::write(map.path().join(naam), b"inhoud").unwrap();
        }
        fs::create_dir(map.path().join("dieper.dotx")).unwrap();
        fs::create_dir(map.path().join("sub")).unwrap();
        fs::write(map.path().join("sub").join("Diep.potx"), b"x").unwrap();
        let mut namen: Vec<_> = lijst(map.path()).unwrap().into_iter().map(|i| (i.naam, i.grootte)).collect();
        namen.sort();
        assert_eq!(
            namen,
            vec![
                ("Begroting.XLTX".to_owned(), 6),
                ("Brief.dotx".to_owned(), 6),
                ("Huis.oos-theme".to_owned(), 6)
            ]
        );
        assert!(lijst(&map.path().join("ontbreekt")).is_err());
    }

    #[test]
    fn leest_alleen_een_sjabloon_in_de_map() {
        let map = tempfile::tempdir().unwrap();
        fs::write(map.path().join("Brief.dotx"), b"inhoud").unwrap();
        fs::write(map.path().join("geheim.txt"), b"nee").unwrap();
        fs::write(map.path().join("leeg.dotx"), b"").unwrap();
        fs::create_dir(map.path().join("sub")).unwrap();
        assert_eq!(lees(map.path(), "Brief.dotx").unwrap(), b"inhoud");
        assert!(lees(map.path(), "geheim.txt").is_err());
        assert!(lees(map.path(), "leeg.dotx").is_err());
        assert!(lees(&map.path().join("sub"), "../Brief.dotx").is_err());
        assert!(lees(&map.path().join("sub"), "..\\Brief.dotx").is_err());
    }

    #[test]
    fn bewaren_overschrijft_geen_bestaand_sjabloon() {
        let map = tempfile::tempdir().unwrap();
        assert_eq!(vrij_pad(map.path(), "Brief.dotx"), Some(map.path().join("Brief.dotx")));
        fs::write(map.path().join("Brief.dotx"), b"x").unwrap();
        assert_eq!(vrij_pad(map.path(), "Brief.dotx"), Some(map.path().join("Brief (2).dotx")));
        assert!(is_sjabloon("Brief.dotx", &BEWAARBAAR));
        assert!(!is_sjabloon("Brief.ott", &BEWAARBAAR));
        assert!(!is_sjabloon("sub/Brief.dotx", &BEWAARBAAR));
        assert!(!is_sjabloon("Huis.oos-theme", &BEWAARBAAR));
        assert!(!is_sjabloon("../Huis.oos-theme", &EXTENSIES));
    }
}
