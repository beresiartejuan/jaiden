
mod ai;
mod config;
mod expr;
mod files;
mod memory;
mod pdf;
mod pdf_background;
mod integrate;
mod plot;
mod preview;
mod recovery;
mod surface;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    memory::startup();
    tauri::Builder::default()
        .manage(ai::AiState::new())
        .setup(|app| {
            ai::init(app.handle());
            memory::start_monitor(app.handle().clone());
            Ok(())
        })
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            plot::sample_function,
            surface::sample_surface,
            integrate::integrate_numeric,
            files::read_sheet,
            files::write_sheet,
            files::write_binary,
            files::paths_exist,
            preview::sheet_preview,
            files::get_launch_path,
            recovery::recovery_write,
            recovery::recovery_delete,
            recovery::recovery_list,
            pdf::export_pdf,
            config::get_app_config,
            config::set_app_config,
            config::take_config_warnings,
            memory::get_memory_config,
            memory::set_memory_config,
            memory::get_memory_usage,
            memory::restart_app,
            ai::ai_get_config,
            ai::ai_save_profile,
            ai::ai_delete_profile,
            ai::ai_set_active_profile,
            ai::ai_set_key,
            ai::ai_set_permissions,
            ai::ai_set_key_file_storage,
            ai::ai_list_models,
            ai::ai_test_connection,
            ai::ai_chat,
            ai::ai_cancel_chat,
            ai::ai_web_fetch,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
