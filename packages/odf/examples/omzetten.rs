//! Dezelfde omzetter als het IPC-commando, voor de onafhankelijke editorproef.
use std::io::{Read, Write};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let args: Vec<_> = std::env::args().skip(1).collect();
    let [bron, doel, module] = args.as_slice() else {
        return Err("Expected source, destination and editor format".into());
    };
    let mut bytes = Vec::new();
    std::io::stdin().read_to_end(&mut bytes)?;
    std::io::stdout().write_all(&openaec_odf::converteer(&bytes, bron, doel, module)?)?;
    Ok(())
}
