use tauri::State;
use std::sync::Arc;
use tokio::sync::Mutex;

use crate::ssh::{SshManager, SshConfig, TerminalSize, SessionInfo, RemoteFileItem, CommandResult};
use crate::system::{SystemMetrics, ProcessInfo, RemoteMetrics, get_system_metrics, get_top_processes};

pub struct AppState {
    pub ssh_manager: Arc<SshManager>,
}

#[tauri::command]
pub async fn ssh_connect(
    config: SshConfig,
    state: State<'_, Arc<Mutex<AppState>>>,
    app_handle: tauri::AppHandle,
) -> Result<String, String> {
    let ssh_manager = {
        let app_state = state.lock().await;
        Arc::clone(&app_state.ssh_manager)
    };
    ssh_manager
        .create_session(config, app_handle)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn ssh_disconnect(
    session_id: String,
    state: State<'_, Arc<Mutex<AppState>>>,
) -> Result<(), String> {
    let ssh_manager = {
        let app_state = state.lock().await;
        Arc::clone(&app_state.ssh_manager)
    };
    ssh_manager
        .disconnect_session(&session_id)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn terminal_write(
    session_id: String,
    data: Vec<u8>,
    state: State<'_, Arc<Mutex<AppState>>>,
) -> Result<(), String> {
    let ssh_manager = {
        let app_state = state.lock().await;
        Arc::clone(&app_state.ssh_manager)
    };
    ssh_manager
        .write_to_session(&session_id, &data)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn terminal_resize(
    session_id: String,
    cols: u32,
    rows: u32,
    state: State<'_, Arc<Mutex<AppState>>>,
) -> Result<(), String> {
    let ssh_manager = {
        let app_state = state.lock().await;
        Arc::clone(&app_state.ssh_manager)
    };
    let size = TerminalSize { cols, rows };
    ssh_manager
        .resize_terminal(&session_id, size)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn terminal_ready(
    session_id: String,
    state: State<'_, Arc<Mutex<AppState>>>,
) -> Result<(), String> {
    let ssh_manager = {
        let app_state = state.lock().await;
        Arc::clone(&app_state.ssh_manager)
    };
    ssh_manager
        .mark_ready(&session_id)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn list_sessions(
    state: State<'_, Arc<Mutex<AppState>>>,
) -> Result<Vec<SessionInfo>, String> {
    let app_state = state.lock().await;
    Ok(app_state.ssh_manager.list_sessions().await)
}

#[tauri::command]
pub async fn get_session_info(
    session_id: String,
    state: State<'_, Arc<Mutex<AppState>>>,
) -> Result<Option<SessionInfo>, String> {
    let app_state = state.lock().await;
    Ok(app_state.ssh_manager.get_session_info(&session_id).await)
}

#[tauri::command]
pub fn get_system_metrics_cmd() -> Result<SystemMetrics, String> {
    Ok(get_system_metrics())
}

#[tauri::command]
pub async fn list_remote_files(
    session_id: String,
    path: String,
    state: State<'_, Arc<Mutex<AppState>>>,
) -> Result<Vec<RemoteFileItem>, String> {
    let ssh_manager = {
        let app_state = state.lock().await;
        Arc::clone(&app_state.ssh_manager)
    };
    ssh_manager
        .list_files(&session_id, &path)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_top_processes_cmd(limit: usize) -> Result<Vec<ProcessInfo>, String> {
    Ok(get_top_processes(limit))
}

#[tauri::command]
pub async fn read_remote_file(
    session_id: String,
    path: String,
    state: State<'_, Arc<Mutex<AppState>>>,
) -> Result<String, String> {
    let ssh_manager = {
        let app_state = state.lock().await;
        Arc::clone(&app_state.ssh_manager)
    };
    ssh_manager
        .read_file(&session_id, &path)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn read_remote_file_base64(
    session_id: String,
    path: String,
    state: State<'_, Arc<Mutex<AppState>>>,
) -> Result<String, String> {
    let ssh_manager = {
        let app_state = state.lock().await;
        Arc::clone(&app_state.ssh_manager)
    };
    ssh_manager
        .read_file_base64(&session_id, &path)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn write_remote_file(
    session_id: String,
    path: String,
    content: String,
    state: State<'_, Arc<Mutex<AppState>>>,
) -> Result<(), String> {
    let ssh_manager = {
        let app_state = state.lock().await;
        Arc::clone(&app_state.ssh_manager)
    };
    ssh_manager
        .write_file(&session_id, &path, &content)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn list_archive_entries(
    session_id: String,
    path: String,
    state: State<'_, Arc<Mutex<AppState>>>,
) -> Result<Vec<RemoteFileItem>, String> {
    let ssh_manager = {
        let app_state = state.lock().await;
        Arc::clone(&app_state.ssh_manager)
    };
    ssh_manager
        .list_archive_entries(&session_id, &path)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn read_archive_entry_base64(
    session_id: String,
    path: String,
    entry: String,
    state: State<'_, Arc<Mutex<AppState>>>,
) -> Result<String, String> {
    let ssh_manager = {
        let app_state = state.lock().await;
        Arc::clone(&app_state.ssh_manager)
    };
    ssh_manager
        .read_archive_entry_base64(&session_id, &path, &entry)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn batch_exec(
    session_id: String,
    command: String,
    state: State<'_, Arc<Mutex<AppState>>>,
) -> Result<CommandResult, String> {
    let ssh_manager = {
        let app_state = state.lock().await;
        Arc::clone(&app_state.ssh_manager)
    };
    ssh_manager
        .exec_on_session(&session_id, &command)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_remote_metrics_cmd(
    session_id: String,
    state: State<'_, Arc<Mutex<AppState>>>,
) -> Result<RemoteMetrics, String> {
    let ssh_manager = {
        let app_state = state.lock().await;
        Arc::clone(&app_state.ssh_manager)
    };
    ssh_manager
        .get_remote_metrics(&session_id)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn start_file_drag(
    session_id: String,
    file_path: String,
    file_name: String,
    file_size: u64,
    state: State<'_, Arc<Mutex<AppState>>>,
    window: tauri::Window,
) -> Result<String, String> {
    let ssh_manager = {
        let app_state = state.lock().await;
        Arc::clone(&app_state.ssh_manager)
    };

    // Pre-download the file data before starting the native drag.
    // This avoids async bridging inside COM callbacks / ObjC delegate methods.
    let file_data = ssh_manager
        .read_file_bytes(&session_id, &file_path)
        .await
        .map_err(|e| e.to_string())?;

    let ctx = crate::drag_download::DragContext {
        remote_path: file_path,
        file_name,
        file_size,
        file_data,
    };

    // Run the native drag on a blocking thread — DoDragDrop / NSDraggingSession
    // are modal and block until the user drops or cancels.
    // We use usize for raw pointer values because *mut c_void is not Send.
    #[cfg(target_os = "macos")]
    let result = {
        let ns_window_ptr = window.ns_window().map_err(|e| e.to_string())? as usize;
        tokio::task::spawn_blocking(move || {
            crate::drag_download::start_native_file_drag_macos(ctx, ns_window_ptr)
        })
    };

    #[cfg(target_os = "windows")]
    let result = {
        let hwnd_val = window.hwnd().map_err(|e| e.to_string())? as isize;
        tokio::task::spawn_blocking(move || {
            crate::drag_download::start_native_file_drag_windows(ctx, hwnd_val)
        })
    };

    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    let result: Result<Result<crate::drag_download::DragResult, String>, _> =
        Err(tokio::task::JoinError::from_panic("unsupported platform", ""));

    let result = result
        .await
        .map_err(|e| format!("spawn_blocking failed: {}", e))?
        .map_err(|e| e.to_string())?;

    match result {
        crate::drag_download::DragResult::Delivered => Ok("delivered".into()),
        crate::drag_download::DragResult::Cancelled => Ok("cancelled".into()),
    }
}
