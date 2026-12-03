//! Celverwijzingen en argumentscheiding tussen OpenFormula en de XLSX-editor.
use regex::Regex;
use std::sync::LazyLock;

static A1: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(
    r"^(?:(?P<blad>'(?:[^']|'')+'|[\p{L}_][\p{L}\p{N}_.]*)!)?(?P<cel>\$?[A-Za-z]{1,3}\$?[1-9][0-9]*)"
).unwrap()
});
static ODF: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(
    r"^\$?(?P<blad>'(?:[^']|'')+'|[\p{L}_][\p{L}\p{N}_.]*)?\.(?P<cel>\$?[A-Za-z]{1,3}\$?[1-9][0-9]*)"
).unwrap()
});

fn verwijzing<'a>(rest: &'a str, naar_ods: bool) -> Option<(String, &'a str)> {
    let re = if naar_ods { &*A1 } else { &*ODF };
    let delen = re.captures(rest)?;
    let over = &rest[delen.get(0)?.end()..];
    if over.starts_with(|c: char| c.is_alphanumeric() || matches!(c, '_' | '(' | '.')) {
        return None;
    }
    let cel = &delen["cel"];
    let blad = delen.name("blad").map(|v| v.as_str());
    let waarde = match (naar_ods, blad) {
        (true, Some(b)) => format!("${b}.{cel}"),
        (true, None) => format!(".{cel}"),
        (false, Some(b)) => format!("{b}!{cel}"),
        (false, None) => cel.to_owned(),
    };
    Some((waarde, over))
}

pub fn vertaal(invoer: &str, naar_ods: bool) -> Result<String, String> {
    let fout = || format!("Unsupported formula reference in {invoer}");
    let mut rest = if naar_ods {
        invoer.strip_prefix('=').unwrap_or(invoer)
    } else {
        invoer
            .strip_prefix("of:=")
            .or_else(|| invoer.strip_prefix('='))
            .ok_or_else(fout)?
    };
    let mut uit = if naar_ods {
        "of:=".to_owned()
    } else {
        String::new()
    };
    let mut tekst = false;
    let mut begin = true;
    while let Some(c) = rest.chars().next() {
        if c == '"' {
            // Dubbele aanhalingstekens binnen een letterlijke tekenreeks blijven een paar.
            tekst = !tekst;
        } else if !tekst {
            if naar_ods && begin {
                if let Some((eerste, over)) = verwijzing(rest, true) {
                    uit.push('[');
                    uit.push_str(&eerste);
                    rest = over;
                    if let Some(tweede) = rest.strip_prefix(':') {
                        let (laatste, over) = verwijzing(tweede, true).ok_or_else(fout)?;
                        uit.push(':');
                        uit.push_str(&laatste);
                        rest = over;
                    }
                    uit.push(']');
                    begin = false;
                    continue;
                }
            }
            if !naar_ods && c == '[' {
                let (eerste, over) = verwijzing(&rest[1..], false).ok_or_else(fout)?;
                uit.push_str(&eerste);
                let mut einde = over;
                if let Some(tweede) = over.strip_prefix(':') {
                    let (laatste, over) = verwijzing(tweede, false).ok_or_else(fout)?;
                    uit.push(':');
                    uit.push_str(&laatste);
                    einde = over;
                }
                rest = einde.strip_prefix(']').ok_or_else(fout)?;
                begin = false;
                continue;
            }
            if matches!(c, '[' | ']' | '{' | '}' | '\'') {
                return Err(fout());
            }
            if (naar_ods && c == ',') || (!naar_ods && c == ';') {
                uit.push(if naar_ods { ';' } else { ',' });
                rest = &rest[1..];
                begin = true;
                continue;
            }
        }
        begin = !c.is_alphanumeric() && !matches!(c, '_' | '.');
        uit.push(c);
        rest = &rest[c.len_utf8()..];
    }
    if tekst {
        return Err(fout());
    }
    Ok(uit)
}

#[cfg(test)]
mod tests {
    use super::vertaal;

    #[test]
    fn bereik_blad_en_letterlijke_tekst() {
        let xlsx = r#"IF('Unit price'!$A$2>0,SUM(B3:B5),"A1,B2")"#;
        let ods = r#"of:=IF([$'Unit price'.$A$2]>0;SUM([.B3:.B5]);"A1,B2")"#;
        assert_eq!(vertaal(xlsx, true).unwrap(), ods);
        assert_eq!(vertaal(ods, false).unwrap(), xlsx);
    }

    #[test]
    fn niet_ondersteunde_verwijzingen_geven_een_fout() {
        for formule in ["SUM([Book.xlsx]Sheet1!A1)", "SUM({1,2})"] {
            assert!(vertaal(formule, true).is_err());
        }
        assert!(vertaal("of:=SUM(['external.ods'#Sheet1.A1])", false).is_err());
    }
}
