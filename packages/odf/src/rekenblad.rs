use crate::{formule, Result};
use calamine::{DataRef, DataType, Reader, Xlsx};
use rust_xlsxwriter::{Format, Formula, Workbook, Worksheet};
use spreadsheet_ods::{OdsOptions, Sheet, Value, WorkBook};
use std::io::Cursor;

const MAX_CELLEN: u64 = 2_000_000;

fn schrijf_cel(
    blad: &mut Worksheet,
    rij: u32,
    kol: u16,
    waarde: &Value,
    formule: Option<&str>,
) -> Result<()> {
    let perc = Format::new().set_num_format("0.00%");
    let datum = Format::new().set_num_format("yyyy-mm-dd hh:mm:ss");
    let tijd = Format::new().set_num_format("[h]:mm:ss");
    if let Some(bron) = formule {
        let resultaat = match waarde {
            Value::Number(v) | Value::Percentage(v) | Value::Currency(v, _) => Some(v.to_string()),
            Value::Boolean(v) => Some(if *v { "TRUE" } else { "FALSE" }.into()),
            Value::Text(_) | Value::TextXml(_) => Some(waarde.as_cow_str_or("").into_owned()),
            _ => None,
        };
        let mut f = Formula::new(formule::vertaal(bron, false)?);
        if let Some(cache) = resultaat {
            f = f.set_result(cache);
        }
        blad.write_formula(rij, kol, f)?;
    } else {
        match waarde {
            Value::Empty => return Ok(()),
            Value::Boolean(v) => blad.write_boolean(rij, kol, *v)?,
            Value::Number(v) | Value::Currency(v, _) => blad.write_number(rij, kol, *v)?,
            Value::Percentage(v) => blad.write_number_with_format(rij, kol, *v, &perc)?,
            Value::Text(_) | Value::TextXml(_) => {
                blad.write_string(rij, kol, waarde.as_cow_str_or("").as_ref())?
            }
            Value::DateTime(v) => blad.write_datetime_with_format(rij, kol, v, &datum)?,
            Value::TimeDuration(v) => blad.write_number_with_format(
                rij,
                kol,
                v.num_milliseconds() as f64 / 86_400_000.0,
                &tijd,
            )?,
        };
    }
    Ok(())
}

pub fn naar_xlsx(bytes: &[u8]) -> Result<Vec<u8>> {
    let bron = OdsOptions::default()
        .use_repeat_for_cells()
        .read_ods(Cursor::new(bytes))?;
    if bron.num_sheets() == 0 {
        return Err("ODS contains no worksheets".into());
    }
    let mut boek = Workbook::new();
    let mut aantal: u64 = 0;
    for i in 0..bron.num_sheets() {
        let origineel = bron.sheet(i);
        let blad = boek.add_worksheet();
        blad.set_name(origineel.name())?;
        for ((rij, kol), cel) in origineel.iter() {
            if cel.value == &Value::Empty && cel.formula.is_none() {
                continue;
            }
            let rijen = origineel.row_repeat(rij);
            let kolommen = cel.repeat;
            aantal = aantal.saturating_add(u64::from(rijen) * u64::from(kolommen));
            let eindrij = rij.checked_add(rijen).filter(|r| *r <= 1_048_576);
            let eindkol = kol.checked_add(kolommen).filter(|c| *c <= 16_384);
            if aantal > MAX_CELLEN || eindrij.is_none() || eindkol.is_none() {
                return Err("ODS exceeds the supported worksheet dimensions".into());
            }
            if cel.formula.is_some() && (rijen > 1 || kolommen > 1) {
                return Err("Repeated ODS formulas need relative-reference expansion".into());
            }
            for r in rij..eindrij.unwrap() {
                for c in kol..eindkol.unwrap() {
                    schrijf_cel(
                        blad,
                        r,
                        c as u16,
                        cel.value,
                        cel.formula.map(String::as_str),
                    )?;
                }
            }
        }
    }
    #[cfg(feature = "documenten")]
    {
        let bladen: Vec<_> = (0..bron.num_sheets()).map(|i| bron.sheet(i).name().as_str()).collect();
        crate::ods_grafieken::voeg_toe(bytes, &bladen, &mut boek);
    }
    Ok(boek.save_to_buffer()?)
}

fn waarde(v: &DataRef<'_>) -> Result<Value> {
    Ok(match v {
        DataRef::Empty => Value::Empty,
        DataRef::String(s) => Value::Text(s.clone()),
        DataRef::SharedString(s) => Value::Text((*s).into()),
        DataRef::Int(n) => Value::Number(*n as f64),
        DataRef::Float(n) => Value::Number(*n),
        DataRef::Bool(b) => Value::Boolean(*b),
        DataRef::DateTime(d) if d.is_duration() => {
            Value::TimeDuration(d.as_duration().ok_or("Invalid duration")?)
        }
        DataRef::DateTime(_) | DataRef::DateTimeIso(_) => {
            Value::DateTime(v.as_datetime().ok_or("Invalid date")?)
        }
        DataRef::DurationIso(_) => Value::TimeDuration(v.as_duration().ok_or("Invalid duration")?),
        DataRef::Error(e) => {
            return Err(format!("Cannot export a literal spreadsheet error: {e}").into())
        }
    })
}

pub fn naar_ods(bytes: &[u8]) -> Result<Vec<u8>> {
    let mut bron = Xlsx::new(Cursor::new(bytes))?;
    let mut boek = WorkBook::new_empty();
    let mut aantal = 0;
    for naam in bron.sheet_names() {
        let mut blad = Sheet::new(&naam);
        let mut cellen = bron.worksheet_cells_reader(&naam)?;
        while let Some(cel) = cellen.next_cell_with_formula()? {
            let (r, k) = cel.pos;
            aantal += 1;
            if aantal > MAX_CELLEN || r >= 1_048_576 || k >= 16_384 {
                return Err("Worksheet exceeds the supported dimensions".into());
            }
            if let Some(f) = cel.formula {
                let cache = match cel.value {
                    DataRef::Error(e) => Value::Text(e.to_string()),
                    _ => waarde(&cel.value)?,
                };
                blad.set_value(r, k, cache);
                blad.set_formula(r, k, formule::vertaal(&f, true)?);
            } else if cel.value != DataRef::Empty {
                blad.set_value(r, k, waarde(&cel.value)?);
            }
        }
        // Een leeg ODF-werkblad heeft ook een rij met minstens één cel.
        if blad.iter().next().is_none() {
            blad.set_value(0, 0, Value::Empty);
        }
        boek.push_sheet(blad);
    }
    if boek.num_sheets() == 0 {
        return Err("Workbook contains no worksheets".into());
    }
    Ok(spreadsheet_ods::write_ods_buf(&mut boek, Vec::new())?)
}
