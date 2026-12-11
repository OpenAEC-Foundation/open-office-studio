use std::{env,fs};
fn main() {
 let args: Vec<_> = env::args().collect(); assert_eq!(args.len(), 4);
 let stat=fs::metadata(&args[1]).unwrap(); assert!(stat.len()>0 && stat.len()<=65536);
 let input=fs::read(&args[1]).unwrap(); assert_eq!(input.len() as u64,stat.len()); assert!(!input.is_empty() && input.len() <= 65536);
 let original=input.clone(); let html=String::from_utf8(input).unwrap();
 assert!(!html.contains("__TAURI_SCRIPT_NONCE__") && !html.contains("__TAURI_STYLE_NONCE__"));
 let document=dom_query::Document::from(html);
 assert!(document.select("[nonce],meta[http-equiv]").is_empty());
 assert_eq!(document.select("script").length(),1);
 assert_eq!(document.select(&format!("script[type=\"module\"][src=\"{}\"]",args[3])).length(),1);
 assert!(document.select("script[src^='http']").is_empty());
 assert!(document.select("style").is_empty());
 assert!(document.select("script:not([src])").is_empty());
 let output=document.html(); assert!(output.len() <= 65536);
 assert!(!output.contains("__TAURI_SCRIPT_NONCE__") && !output.contains("__TAURI_STYLE_NONCE__"));
 fs::write(&args[2],output.as_bytes()).unwrap();
 let hex=|bytes: &[u8]| bytes.iter().map(|b|format!("{:02x}",b)).collect::<String>();
 println!("INDEX_CONTRACT_V1 {} {}",hex(&original),hex(output.as_bytes()));
}
