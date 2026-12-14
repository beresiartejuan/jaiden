
mod expr;
mod files;
mod memory;
mod pdf;
mod integrate;
mod plot;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    memory::startup();
    tauri::Builder::default()
        .setup(|app| {
            memory::start_monitor(app.handle().clone());
            Ok(())
        })
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            plot::sample_function,
            integrate::integrate_numeric,
            files::read_sheet,
            files::write_sheet,
            files::write_binary,
            pdf::export_pdf,
            memory::get_memory_config,
            memory::set_memory_config,
            memory::get_memory_usage,
            memory::restart_app,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
