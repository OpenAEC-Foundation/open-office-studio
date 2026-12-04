/// Leest uitsluitend een lokaal ODS-bestand voor de gegevenskoppeling van Database.
#[tauri::command]
pub async fn database_lees_ods(
    request: tauri::ipc::Request<'_>,
) -> Result<tauri::ipc::Response, String> {
    let bytes = match request.body() {
        tauri::ipc::InvokeBody::Raw(bytes)
            if !bytes.is_empty() && bytes.len() <= 100 * 1024 * 1024 =>
        {
            bytes.clone()
        }
        _ => return Err(crate::taal::t("errors.file.invalidBody")),
    };
    tauri::async_runtime::spawn_blocking(move || {
        openaec_odf::converteer(&bytes, "ods", "xlsx", "xlsx")
            .map(tauri::ipc::Response::new)
            .map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}
