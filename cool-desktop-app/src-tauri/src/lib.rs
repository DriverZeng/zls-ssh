mod commands;
mod drag_download;
mod ssh;
mod sftp;
mod system;

use commands::*;
use tokio::sync::Mutex;
use std::sync::Arc;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app_state = Arc::new(Mutex::new(commands::AppState {
        ssh_manager: Arc::new(ssh::SshManager::new()),
    }));

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(app_state)
        .invoke_handler(tauri::generate_handler![
            ssh_connect,
            ssh_disconnect,
            terminal_write,
            terminal_resize,
            terminal_ready,
            list_sessions,
            get_session_info,
            list_remote_files,
            read_remote_file,
            read_remote_file_base64,
            write_remote_file,
            list_archive_entries,
            read_archive_entry_base64,
            get_system_metrics_cmd,
            get_top_processes_cmd,
            batch_exec,
            get_remote_metrics_cmd,
            start_file_drag,
            get_current_dir,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
