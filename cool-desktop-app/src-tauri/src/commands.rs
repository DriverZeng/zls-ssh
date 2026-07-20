use tauri::{Emitter, State};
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
    #[allow(non_snake_case)]
    append: Option<bool>,
    state: State<'_, Arc<Mutex<AppState>>>,
) -> Result<(), String> {
    let ssh_manager = {
        let app_state = state.lock().await;
        Arc::clone(&app_state.ssh_manager)
    };
    let is_append = append.unwrap_or(false);
    ssh_manager
        .write_file_chunk_sftp(&session_id, &path, &content, is_append)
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
pub async fn get_current_dir(
    session_id: String,
    state: State<'_, Arc<Mutex<AppState>>>,
) -> Result<String, String> {
    let ssh_manager = {
        let app_state = state.lock().await;
        Arc::clone(&app_state.ssh_manager)
    };
    ssh_manager
        .get_current_dir(&session_id)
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
    app_handle: tauri::AppHandle,
) -> Result<String, String> {
    use crate::sftp::types::TransferProgress;

    let ssh_manager = {
        let app_state = state.lock().await;
        Arc::clone(&app_state.ssh_manager)
    };

    // Phase 1: Stream download to temp file (single SFTP session).
    let mut temp_path = std::env::temp_dir();
    temp_path.push(&file_name);

    let start_time = std::time::Instant::now();
    let session_id_clone = session_id.clone();
    let file_name_clone = file_name.clone();
    let app_handle_ref = app_handle.clone();

    ssh_manager
        .download_to_path(
            &session_id,
            &file_path,
            &temp_path,
            file_size,
            move |transferred, total| {
                let elapsed = start_time.elapsed().as_secs_f64();
                let speed_mbps = if elapsed > 0.0 {
                    (transferred as f64 / 1_048_576.0) / elapsed
                } else {
                    0.0
                };
                let completed = transferred >= total;
                let progress = TransferProgress {
                    transfer_id: session_id_clone.clone(),
                    file_name: file_name_clone.clone(),
                    bytes_transferred: transferred,
                    total_bytes: total,
                    completed,
                    speed_mbps,
                };
                let _ = app_handle_ref.emit(
                    &format!("download-progress-{}", session_id_clone),
                    &progress,
                );
            },
        )
        .await
        .map_err(|e| e.to_string())?;

    let ctx = crate::drag_download::DragContext {
        remote_path: file_path.clone(),
        file_name: file_name.clone(),
        file_size,
        temp_file_path: Some(temp_path.clone()),
        file_data: Vec::new(),
    };

    // Phase 2: Native drag on platform-appropriate thread.
    #[cfg(target_os = "macos")]
    let result = {
        let ns_window_raw = window.ns_window().map_err(|e| e.to_string())? as usize;
        // macOS NSDraggingSession MUST run on the main thread.
        // Use a oneshot channel to bridge the result back.
        let (tx, rx) = tokio::sync::oneshot::channel();
        app_handle
            .run_on_main_thread(move || {
                let drag_result =
                    crate::drag_download::start_native_file_drag_macos(ctx, ns_window_raw);
                let _ = tx.send(drag_result);
            })
            .map_err(|e| format!("run_on_main_thread failed: {}", e))?;
        rx.await.map_err(|e| format!("drag result recv failed: {}", e))?
    };

    #[cfg(target_os = "windows")]
    let result = {
        let hwnd_val = window.hwnd().map_err(|e| e.to_string())?.0 as isize;
        tokio::task::spawn_blocking(move || {
            crate::drag_download::start_native_file_drag_windows(ctx, hwnd_val)
        })
        .await
        .map_err(|e| format!("spawn_blocking failed: {}", e))?
    };

    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    let result: Result<crate::drag_download::DragResult, String> =
        Err("Unsupported platform".into());

    // Only clean up temp file if the user CANCELLED the drag.
    // If delivered, Finder still needs the file — deleting it now
    // causes error -43 "file not found".
    match &result {
        Ok(crate::drag_download::DragResult::Cancelled) => {
            let _ = std::fs::remove_file(&temp_path);
        }
        Err(_) => {
            let _ = std::fs::remove_file(&temp_path);
        }
        _ => {} // Delivered: keep temp file for Finder
    }

    match result? {
        crate::drag_download::DragResult::Delivered => Ok("delivered".into()),
        crate::drag_download::DragResult::Cancelled => Ok("cancelled".into()),
    }
}
