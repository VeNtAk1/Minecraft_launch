
mod pinecone;

use pinecone::{InstanceInfo, ModInfo};
use tauri_plugin_opener::OpenerExt;

#[tauri::command]
fn list_instances() -> Result<Vec<InstanceInfo>, String> {
    pinecone::discover_instances()
}

#[tauri::command]
fn list_mods(instance_id: String) -> Result<Vec<ModInfo>, String> {
    pinecone::list_mods(&instance_id)
}

#[tauri::command]
fn launch_instance(instance_id: String) -> Result<(), String> {
    pinecone::launch_instance(&instance_id)
}

#[tauri::command]
fn open_mods_folder(app: tauri::AppHandle, instance_id: String) -> Result<(), String> {
    let path = pinecone::mods_path(&instance_id)?;
    app.opener()
        .open_path(path.to_string_lossy().to_string(), None::<&str>)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn set_mod_enabled(
    instance_id: String,
    file_name: String,
    enabled: bool,
) -> Result<(), String> {
    pinecone::set_mod_enabled(&instance_id, &file_name, enabled)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            list_instances,
            list_mods,
            open_mods_folder,
            launch_instance,
            set_mod_enabled
        ])
        .run(tauri::generate_context!())
        .expect("error while running Minecraft Control Center");
}
