//! De expliciete --mcp-stdio sessie bedient alleen het eigen hoofdvenster.
//! Dezelfde manifest- en editorimplementatie als in de SuperCloud-werkplek.
use serde_json::{json, Value};
use std::io::{BufRead, Read, Write};
use std::sync::{mpsc, Mutex};
use std::time::Duration;
use tauri::{Emitter, Manager, State, WebviewWindow};

const VLAG: &str = "--mcp-stdio";
const MAX_REGEL: u64 = 256 * 1024;
type Antwoord = (u64, mpsc::Sender<Value>);
#[derive(Default)]
pub struct Brug {
    gestart: Mutex<bool>,
    wacht: Mutex<Option<Antwoord>>,
}

#[tauri::command]
pub fn mcp_gereed(venster: WebviewWindow, brug: State<Brug>) {
    if venster.label() != "main" || !std::env::args_os().any(|arg| arg == VLAG) {
        return;
    }
    let mut gestart = brug.gestart.lock().unwrap();
    if *gestart {
        return;
    }
    *gestart = true;
    std::thread::spawn(move || {
        let bron = std::io::stdin();
        let doel = std::io::stdout();
        let definities: Value =
            serde_json::from_str(include_str!("../../public/mcp-tools.json")).unwrap();
        let mut volgnummer = 0;
        verwerk(bron.lock(), doel.lock(), &definities, |naam, args| {
            volgnummer += 1;
            let (zender, antwoord) = mpsc::channel();
            let brug = venster.state::<Brug>();
            *brug.wacht.lock().unwrap() = Some((volgnummer, zender));
            let bericht = json!({"nummer":volgnummer,"naam":naam,"args":args});
            let uit = venster
                .emit_to("main", "office-mcp-call", bericht)
                .map_err(|e| e.to_string())
                .and_then(|_| {
                    antwoord
                        .recv_timeout(Duration::from_secs(30))
                        .map_err(|_| "Editor did not confirm the operation".to_string())
                });
            brug.wacht.lock().unwrap().take();
            uit
        });
        // De gewone sluitroute vraagt bij onbewaarde wijzigingen om bevestiging.
        let _ = venster.close();
    });
}

#[tauri::command]
pub fn mcp_antwoord(venster: WebviewWindow, brug: State<Brug>, nummer: u64, resultaat: Value) {
    if venster.label() != "main" {
        return;
    }
    let mut wacht = brug.wacht.lock().unwrap();
    if wacht.as_ref().is_some_and(|(id, _)| *id == nummer) {
        if let Some((_, zender)) = wacht.take() {
            let _ = zender.send(resultaat);
        }
    }
}

fn verwerk(
    mut invoer: impl BufRead,
    mut uitvoer: impl Write,
    tools: &Value,
    mut aanroep: impl FnMut(&str, &Value) -> Result<Value, String>,
) {
    let mut gestart = false;
    loop {
        let mut regel = Vec::new();
        match invoer
            .by_ref()
            .take(MAX_REGEL + 1)
            .read_until(b'\n', &mut regel)
        {
            Ok(0) | Err(_) => break,
            Ok(n) if n as u64 > MAX_REGEL => break,
            _ => {}
        }
        let fout = |code, message| json!({"error":{"code":code,"message":message}});
        let vraag = serde_json::from_slice::<Value>(&regel);
        let id = vraag
            .as_ref()
            .ok()
            .and_then(|v| v.get("id"))
            .cloned()
            .unwrap_or(Value::Null);
        let mut antwoord = match vraag {
            Err(_) => fout(-32700, "Invalid JSON"),
            Ok(ref v) if v.get("jsonrpc") != Some(&json!("2.0")) || !v["method"].is_string() => {
                fout(-32600, "Invalid request")
            }
            Ok(ref v) if v.get("id").is_none() => continue,
            Ok(ref v) => match v["method"].as_str().unwrap() {
                "initialize" => {
                    gestart = true;
                    let versie = match v["params"]["protocolVersion"].as_str() {
                        Some("2025-03-26") => "2025-03-26",
                        Some("2025-06-18") => "2025-06-18",
                        _ => "2025-11-25",
                    };
                    json!({"result":{"protocolVersion":versie,"capabilities":{"tools":{}},
                        "serverInfo":{"name":"open-office-studio","version":env!("CARGO_PKG_VERSION")}}})
                }
                "ping" => json!({"result":{}}),
                _ if !gestart => fout(-32600, "Initialize first"),
                "tools/list" => json!({"result":{"tools":tools}}),
                "tools/call" => {
                    let naam = v["params"]["name"].as_str().unwrap_or("");
                    let leeg = json!({});
                    let args = v["params"].get("arguments").unwrap_or(&leeg);
                    if !args.is_object()
                        || !tools.as_array().unwrap().iter().any(|t| t["name"] == naam)
                    {
                        fout(-32602, "Unknown tool or invalid arguments")
                    } else {
                        let uit = aanroep(naam, args).unwrap_or_else(|e| json!({"error":e}));
                        let fout = uit.get("error").and_then(Value::as_str);
                        let tekst = fout
                            .map(str::to_owned)
                            .unwrap_or_else(|| uit["value"].to_string());
                        json!({"result":{"content":[{"type":"text","text":tekst}],"isError":fout.is_some()}})
                    }
                }
                _ => fout(-32601, "Method not found"),
            },
        };
        antwoord["jsonrpc"] = json!("2.0");
        antwoord["id"] = id;
        if writeln!(uitvoer, "{antwoord}")
            .and_then(|_| uitvoer.flush())
            .is_err()
        {
            break;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn deelt_tooldefinities_en_stuurt_alleen_bekende_aanroepen_door() {
        let vragen = [
            json!({"jsonrpc":"2.0","method":"initialize","id":0,"params":{"protocolVersion":"2025-06-18"}}),
            json!({"jsonrpc":"2.0","method":"notifications/initialized"}),
            json!({"jsonrpc":"2.0","method":"tools/list","id":1}),
            json!({"jsonrpc":"2.0","method":"tools/call","id":2,"params":{"name":"office_stand"}}),
            json!({"jsonrpc":"2.0","method":"tools/call","id":3,"params":{"name":"andere"}}),
        ];
        let invoer = vragen
            .iter()
            .map(Value::to_string)
            .collect::<Vec<_>>()
            .join("\n");
        let tools: Value =
            serde_json::from_str(include_str!("../../public/mcp-tools.json")).unwrap();
        let mut regels = Vec::new();
        verwerk(invoer.as_bytes(), &mut regels, &tools, |naam, args| {
            assert_eq!(naam, "office_stand");
            assert_eq!(args, &json!({}));
            Ok(json!({"value":{"document":null}}))
        });
        let uit: Vec<Value> = regels
            .as_slice()
            .lines()
            .map(|l| serde_json::from_str(&l.unwrap()).unwrap())
            .collect();
        assert_eq!(uit.len(), 4);
        assert_eq!(uit[0]["result"]["protocolVersion"], "2025-06-18");
        assert_eq!(uit[1]["result"]["tools"], tools);
        assert_eq!(
            uit[2]["result"]["content"][0]["text"],
            "{\"document\":null}"
        );
        assert_eq!(uit[3]["error"]["code"], -32602);
    }
}
