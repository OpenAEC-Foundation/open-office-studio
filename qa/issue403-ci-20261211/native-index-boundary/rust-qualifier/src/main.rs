use std::{env,fs};
fn main() {
 let args: Vec<_> = env::args().collect(); assert_eq!(args.len(), 3);
 let input=fs::read(&args[1]).unwrap(); assert!(!input.is_empty() && input.len() <= 65536);
 let html=String::from_utf8(input).unwrap();
 let document=dom_query::Document::from(html);
 assert!(document.select("script[src^='http']").is_empty());
 assert!(document.select("style").is_empty());
 assert!(document.select("script:not([src])").is_empty());
 let output=document.html(); assert!(output.len() <= 65536);
 fs::write(&args[2],output.as_bytes()).unwrap();
}
