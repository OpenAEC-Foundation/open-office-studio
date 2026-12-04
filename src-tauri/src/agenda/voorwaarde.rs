/// Een wijziging mag alleen een nieuw item maken of precies de geopende versie vervangen.
pub(super) fn schrijfvoorwaarde<'a>(
    methode: &str,
    etag: Option<&'a str>,
    nieuw: bool,
) -> Result<Option<(&'static str, &'a str)>, &'static str> {
    if !matches!(methode, "PUT" | "DELETE") {
        return Ok(None);
    }
    if methode == "PUT" && nieuw && etag.is_none() {
        return Ok(Some(("If-None-Match", "*")));
    }
    if !nieuw {
        if let Some(tag) = etag {
            let inhoud = tag.strip_prefix('"').and_then(|s| s.strip_suffix('"'));
            if inhoud.is_some_and(|s| {
                s.bytes()
                    .all(|b| b == 0x21 || (0x23..=0x7e).contains(&b) || b >= 0x80)
            }) {
                return Ok(Some(("If-Match", tag)));
            }
        }
    }
    Err("voorwaarde")
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn schrijft_alleen_onder_de_bijbehorende_versievoorwaarde() {
        assert_eq!(schrijfvoorwaarde("GET", None, false), Ok(None));
        assert_eq!(
            schrijfvoorwaarde("PUT", None, true),
            Ok(Some(("If-None-Match", "*")))
        );
        for methode in ["PUT", "DELETE"] {
            assert_eq!(
                schrijfvoorwaarde(methode, Some("\"r2\""), false),
                Ok(Some(("If-Match", "\"r2\"")))
            );
            for tag in [None, Some("W/\"r2\""), Some("*")] {
                assert_eq!(schrijfvoorwaarde(methode, tag, false), Err("voorwaarde"));
            }
            assert_eq!(
                schrijfvoorwaarde(methode, Some("\"r2\""), true),
                Err("voorwaarde")
            );
        }
        assert_eq!(schrijfvoorwaarde("DELETE", None, true), Err("voorwaarde"));
    }
}
