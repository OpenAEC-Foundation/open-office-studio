//! Agenda's van een server (#102, #103).
//!
//! De webview mag door het inhoudsbeleid niet zelf naar een agendaserver. Deze
//! opdrachten doen dat voor haar, met vaste grenzen:
//! - alleen https, nooit inloggegevens in het adres;
//! - een openbaar abonnement volgt alleen doorverwijzingen naar https en gaat
//!   zonder aanmelding; een besloten abonnement en een CalDAV-verzoek volgen
//!   geen doorverwijzingen, zodat het wachtwoord bij de eigen server blijft;
//! - een antwoord is hooguit 20 MB en moet binnen de tijdslimiet binnen zijn;
//! - het wachtwoord (CalDAV of besloten abonnement) staat alleen in de sleutelhanger van het
//!   besturingssysteem, samen met de server waarvoor het geldt. Het gaat nooit
//!   terug naar de frontend en nooit naar een andere server.

use crate::email::accounts::{Kluis, OsKluis};
use reqwest::Url;
use serde::{Deserialize, Serialize};
use std::time::Duration;

const MAX_BYTES: usize = 20 * 1024 * 1024;
const TIJDSLIMIET: Duration = Duration::from_secs(30);
const MAX_DOORVERWIJZINGEN: usize = 5;
const METHODEN: [&str; 5] = ["PROPFIND", "REPORT", "GET", "PUT", "DELETE"];

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Antwoord {
    pub status: u16,
    pub tekst: String,
    /// Het adres waar het antwoord vandaan kwam (na doorverwijzingen).
    pub url: String,
    pub etag: Option<String>,
    /// Bij een doorverwijzing die niet gevolgd is: het nieuwe adres.
    pub locatie: Option<String>,
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct CaldavVerzoek {
    pub account: String,
    pub url: String,
    pub gebruiker: String,
    pub methode: String,
    pub diepte: Option<String>,
    pub inhoud: Option<String>,
    pub inhoudstype: Option<String>,
    pub als_gelijk: Option<String>,
    #[serde(default)]
    pub als_nieuw: bool,
}

/// Een https-adres met een server en zonder inloggegevens; anders de foutcode "adres".
pub fn veilig_adres(adres: &str) -> Result<Url, String> {
    let url = Url::parse(adres.trim()).map_err(|_| "adres".to_string())?;
    let goed = url.scheme() == "https"
        && url.host_str().is_some_and(|h| !h.is_empty())
        && url.username().is_empty()
        && url.password().is_none();
    if goed {
        Ok(url)
    } else {
        Err("adres".into())
    }
}

/// Server en poort, zoals het wachtwoord eraan gebonden wordt.
pub fn server_van(url: &Url) -> String {
    format!(
        "{}:{}",
        url.host_str().unwrap_or_default().to_ascii_lowercase(),
        url.port_or_known_default().unwrap_or(443)
    )
}

fn kluissleutel(account: &str) -> Result<String, String> {
    let goed = !account.is_empty()
        && account.len() <= 80
        && account.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_');
    if goed {
        Ok(format!("caldav:{account}"))
    } else {
        Err("adres".into())
    }
}

/// Bewaart het wachtwoord bij de server waarvoor het geldt.
pub fn bewaar_wachtwoord(kluis: &dyn Kluis, account: &str, adres: &str, wachtwoord: &str) -> Result<(), String> {
    let url = veilig_adres(adres)?;
    kluis
        .zet(&kluissleutel(account)?, &format!("{}\n{}", server_van(&url), wachtwoord))
        .map_err(|_| "sleutelhanger".to_string())
}

/// Het wachtwoord van een account, alleen voor de server waarbij het bewaard is.
pub fn wachtwoord_voor(kluis: &dyn Kluis, account: &str, url: &Url) -> Result<String, String> {
    let bewaard = kluis
        .haal(&kluissleutel(account)?)
        .map_err(|_| "sleutelhanger".to_string())?
        .ok_or_else(|| "wachtwoord".to_string())?;
    match bewaard.split_once('\n') {
        Some((server, wachtwoord)) if server == server_van(url) => Ok(wachtwoord.to_string()),
        Some(_) => Err("server".into()),
        None => Err("wachtwoord".into()),
    }
}

fn client(doorverwijzen: bool) -> Result<reqwest::Client, String> {
    // Zelfde cryptografie als e-mail en de updater (ring).
    if rustls::crypto::CryptoProvider::get_default().is_none() {
        let _ = rustls::crypto::ring::default_provider().install_default();
    }
    let beleid = if doorverwijzen {
        reqwest::redirect::Policy::custom(|poging| {
            if poging.url().scheme() != "https" || poging.previous().len() > MAX_DOORVERWIJZINGEN {
                poging.stop()
            } else {
                poging.follow()
            }
        })
    } else {
        reqwest::redirect::Policy::none()
    };
    reqwest::Client::builder()
        .user_agent(concat!("open-office-studio/", env!("CARGO_PKG_VERSION")))
        .timeout(TIJDSLIMIET)
        .redirect(beleid)
        .build()
        .map_err(|_| "netwerk".to_string())
}

/// Leest het antwoord tot de groottegrens; daarboven de foutcode "grootte".
async fn lees(mut antwoord: reqwest::Response) -> Result<Antwoord, String> {
    let status = antwoord.status().as_u16();
    let url = antwoord.url().to_string();
    let kop = |naam: &str| antwoord.headers().get(naam).and_then(|w| w.to_str().ok()).map(str::to_string);
    let etag = kop("etag");
    let locatie = if (300..400).contains(&status) { kop("location") } else { None };
    if antwoord.content_length().is_some_and(|n| n > MAX_BYTES as u64) {
        return Err("grootte".into());
    }
    let mut bytes = Vec::new();
    while let Some(deel) = antwoord.chunk().await.map_err(|_| "netwerk".to_string())? {
        if bytes.len() + deel.len() > MAX_BYTES {
            return Err("grootte".into());
        }
        bytes.extend_from_slice(&deel);
    }
    Ok(Antwoord { status, tekst: String::from_utf8_lossy(&bytes).into_owned(), url, etag, locatie })
}

/// De aanmelding voor een besloten abonnement: gebruikersnaam en het wachtwoord
/// uit de sleutelhanger, alleen voor de server waarbij het bewaard is. Zonder
/// account en gebruikersnaam is de agenda openbaar: geen aanmelding.
pub fn aanmelding_voor(
    kluis: &dyn Kluis,
    account: Option<&str>,
    gebruiker: Option<&str>,
    url: &Url,
) -> Result<Option<(String, String)>, String> {
    match (account, gebruiker.map(str::trim).filter(|g| !g.is_empty())) {
        (Some(account), Some(gebruiker)) => {
            Ok(Some((gebruiker.to_string(), wachtwoord_voor(kluis, account, url)?)))
        }
        (None, None) => Ok(None),
        _ => Err("adres".into()),
    }
}

/// Haalt een agenda op abonnement op (#102), zonder cookies. Een openbare agenda
/// gaat zonder aanmelding; een besloten agenda met basisaanmelding over https,
/// met het wachtwoord uit de sleutelhanger en zonder doorverwijzingen te volgen.
#[tauri::command]
pub async fn agenda_haal_ics(url: String, account: Option<String>, gebruiker: Option<String>) -> Result<Antwoord, String> {
    let adres = veilig_adres(&url)?;
    let aanmelding = aanmelding_voor(&OsKluis, account.as_deref(), gebruiker.as_deref(), &adres)?;
    let mut bouw = client(aanmelding.is_none())?
        .get(adres)
        .header("Accept", "text/calendar, text/plain;q=0.8");
    if let Some((gebruiker, wachtwoord)) = &aanmelding {
        bouw = bouw.basic_auth(gebruiker, Some(wachtwoord));
    }
    let antwoord = bouw.send().await.map_err(|_| "netwerk".to_string())?;
    // Een doorverwijzing naar iets anders dan https is niet gevolgd en telt als geweigerd.
    if antwoord.status().is_redirection() || antwoord.url().scheme() != "https" {
        return Err("netwerk".into());
    }
    lees(antwoord).await
}

#[tauri::command]
pub async fn agenda_caldav_bewaar_wachtwoord(account: String, url: String, wachtwoord: String) -> Result<(), String> {
    bewaar_wachtwoord(&OsKluis, &account, &url, &wachtwoord)
}

#[tauri::command]
pub async fn agenda_caldav_wis_wachtwoord(account: String) -> Result<(), String> {
    OsKluis.wis(&kluissleutel(&account)?).map_err(|_| "sleutelhanger".to_string())
}

/// Eén CalDAV-verzoek met basisaanmelding over https; het wachtwoord komt uit de sleutelhanger.
#[tauri::command]
pub async fn agenda_caldav(verzoek: CaldavVerzoek) -> Result<Antwoord, String> {
    let adres = veilig_adres(&verzoek.url)?;
    let methode = verzoek.methode.to_ascii_uppercase();
    if !METHODEN.contains(&methode.as_str()) {
        return Err("methode".into());
    }
    let wachtwoord = wachtwoord_voor(&OsKluis, &verzoek.account, &adres)?;
    let methode = reqwest::Method::from_bytes(methode.as_bytes()).map_err(|_| "methode".to_string())?;
    let mut bouw = client(false)?
        .request(methode, adres)
        .basic_auth(&verzoek.gebruiker, Some(&wachtwoord));
    if let Some(diepte) = verzoek.diepte.as_deref().filter(|d| matches!(*d, "0" | "1")) {
        bouw = bouw.header("Depth", diepte);
    }
    if let Some(etag) = verzoek.als_gelijk.as_deref().filter(|e| !e.contains(['\r', '\n'])) {
        bouw = bouw.header("If-Match", etag);
    } else if verzoek.als_nieuw {
        bouw = bouw.header("If-None-Match", "*");
    }
    if let Some(inhoud) = verzoek.inhoud {
        let soort = match verzoek.inhoudstype.as_deref() {
            Some("text/calendar") => "text/calendar; charset=utf-8",
            _ => "application/xml; charset=utf-8",
        };
        bouw = bouw.header("Content-Type", soort).body(inhoud);
    }
    lees(bouw.send().await.map_err(|_| "netwerk".to_string())?).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::email::accounts::GeheugenKluis;

    #[test]
    fn alleen_https_zonder_inloggegevens() {
        assert!(veilig_adres("https://agenda.example/feest.ics").is_ok());
        assert!(veilig_adres(" https://agenda.example:8443/dav/ ").is_ok());
        for fout in [
            "http://agenda.example/feest.ics",
            "webcal://agenda.example/feest.ics",
            "https://piet:geheim@agenda.example/",
            "https://piet@agenda.example/",
            "file:///etc/passwd",
            "agenda.example",
            "",
        ] {
            assert_eq!(veilig_adres(fout).unwrap_err(), "adres", "{fout}");
        }
    }

    #[test]
    fn wachtwoord_alleen_voor_de_eigen_server() {
        let kluis = GeheugenKluis::default();
        bewaar_wachtwoord(&kluis, "abc-1", "https://dav.example/thuis/", "ge\nheim").unwrap();
        let zelfde = Url::parse("https://DAV.example:443/andere/map/").unwrap();
        assert_eq!(wachtwoord_voor(&kluis, "abc-1", &zelfde).unwrap(), "ge\nheim");
        let ander = Url::parse("https://elders.example/").unwrap();
        assert_eq!(wachtwoord_voor(&kluis, "abc-1", &ander).unwrap_err(), "server");
        let poort = Url::parse("https://dav.example:8443/").unwrap();
        assert_eq!(wachtwoord_voor(&kluis, "abc-1", &poort).unwrap_err(), "server");
        assert_eq!(wachtwoord_voor(&kluis, "onbekend", &zelfde).unwrap_err(), "wachtwoord");
        assert_eq!(bewaar_wachtwoord(&kluis, "abc 1", "https://dav.example/", "x").unwrap_err(), "adres");
        assert_eq!(bewaar_wachtwoord(&kluis, "abc-2", "http://dav.example/", "x").unwrap_err(), "adres");
    }

    #[test]
    fn abonnement_meldt_alleen_aan_bij_de_eigen_server() {
        let kluis = GeheugenKluis::default();
        bewaar_wachtwoord(&kluis, "abo-1", "https://agenda.example/besloten.ics", "geheim").unwrap();
        let eigen = Url::parse("https://agenda.example/besloten.ics").unwrap();
        let ander = Url::parse("https://elders.example/besloten.ics").unwrap();
        // Openbaar: geen aanmelding, ook niet als er een wachtwoord in de sleutelhanger staat.
        assert_eq!(aanmelding_voor(&kluis, None, None, &eigen).unwrap(), None);
        assert_eq!(
            aanmelding_voor(&kluis, Some("abo-1"), Some(" anna "), &eigen).unwrap(),
            Some(("anna".to_string(), "geheim".to_string()))
        );
        assert_eq!(aanmelding_voor(&kluis, Some("abo-1"), Some("anna"), &ander).unwrap_err(), "server");
        assert_eq!(aanmelding_voor(&kluis, Some("abo-2"), Some("anna"), &eigen).unwrap_err(), "wachtwoord");
        // Half ingevuld is een fout, geen stille val terug op zonder aanmelding.
        assert_eq!(aanmelding_voor(&kluis, Some("abo-1"), None, &eigen).unwrap_err(), "adres");
        assert_eq!(aanmelding_voor(&kluis, None, Some("anna"), &eigen).unwrap_err(), "adres");
        assert_eq!(aanmelding_voor(&kluis, Some("abo-1"), Some("  "), &eigen).unwrap_err(), "adres");
    }

    #[test]
    fn zonder_sleutelhanger_geen_wachtwoord() {
        let kluis = GeheugenKluis { onbeschikbaar: true, ..Default::default() };
        assert_eq!(bewaar_wachtwoord(&kluis, "abc", "https://dav.example/", "x").unwrap_err(), "sleutelhanger");
    }
}
