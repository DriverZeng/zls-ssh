mod commands;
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
            get_system_metrics_cmd,
            get_top_processes_cmd,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
