use tokio::sync::RwLock;
use std::collections::HashMap;
use std::sync::Arc;
use uuid::Uuid;

use super::session::SshSession;
use super::types::{SessionInfo, SshConfig, TerminalSize, RemoteFileItem, CommandResult};
use crate::system::{RemoteMetrics, REMOTE_METRICS_SCRIPT, parse_remote_metrics};

pub struct SshManager {
    sessions: Arc<RwLock<HashMap<String, Arc<RwLock<SshSession>>>>>,
}

impl SshManager {
    pub fn new() -> Self {
        Self {
            sessions: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    pub async fn create_session(
        &self,
        config: SshConfig,
        app_handle: tauri::AppHandle,
    ) -> Result<String, Box<dyn std::error::Error>> {
        let session_id = Uuid::new_v4().to_string();
        let mut session = SshSession::new(session_id.clone(), config);

        session.connect(app_handle).await?;

        self.sessions
            .write().await
            .insert(session_id.clone(), Arc::new(RwLock::new(session)));

        Ok(session_id)
    }

    pub async fn write_to_session(
        &self,
        session_id: &str,
        data: &[u8],
    ) -> Result<(), Box<dyn std::error::Error>> {
        let session_arc = {
            let sessions = self.sessions.read().await;
            sessions.get(session_id).cloned()
                .ok_or_else(|| format!("Session {} not found", session_id))?
        };

        let session = session_arc.read().await;
        session.write_data(data).await?;
        Ok(())
    }

    pub async fn resize_terminal(
        &self,
        session_id: &str,
        size: TerminalSize,
    ) -> Result<(), Box<dyn std::error::Error>> {
        let session_arc = {
            let sessions = self.sessions.read().await;
            sessions.get(session_id).cloned()
                .ok_or_else(|| format!("Session {} not found", session_id))?
        };

        let session = session_arc.read().await;
        session.resize(size).await?;
        Ok(())
    }

    pub async fn mark_ready(
        &self,
        session_id: &str,
    ) -> Result<(), Box<dyn std::error::Error>> {
        let session_arc = {
            let sessions = self.sessions.read().await;
            sessions.get(session_id).cloned()
                .ok_or_else(|| format!("Session {} not found", session_id))?
        };

        let session = session_arc.read().await;
        session.mark_ready().await?;
        Ok(())
    }

    pub async fn disconnect_session(
        &self,
        session_id: &str,
    ) -> Result<(), Box<dyn std::error::Error>> {
        let session_arc = {
            let mut sessions = self.sessions.write().await;
            sessions.remove(session_id)
                .ok_or_else(|| format!("Session {} not found", session_id))?
        };

        let mut session = session_arc.write().await;
        session.disconnect().await?;
        Ok(())
    }

    pub async fn list_sessions(&self) -> Vec<SessionInfo> {
        let sessions = self.sessions.read().await;
        let mut result = Vec::new();
        for (id, session_arc) in sessions.iter() {
            let session = session_arc.read().await;
            result.push(SessionInfo {
                session_id: id.clone(),
                host: session.config.host.clone(),
                port: session.config.port,
                username: session.config.username.clone(),
                connected: session.is_connected(),
            });
        }
        result
    }

    pub async fn get_session_info(&self, session_id: &str) -> Option<SessionInfo> {
        let sessions = self.sessions.read().await;
        if let Some(session_arc) = sessions.get(session_id) {
            let session = session_arc.read().await;
            Some(SessionInfo {
                session_id: session_id.to_string(),
                host: session.config.host.clone(),
                port: session.config.port,
                username: session.config.username.clone(),
                connected: session.is_connected(),
            })
        } else {
            None
        }
    }

    pub async fn list_files(
        &self,
        session_id: &str,
        path: &str,
    ) -> Result<Vec<RemoteFileItem>, Box<dyn std::error::Error>> {
        let session_arc = {
            let sessions = self.sessions.read().await;
            sessions.get(session_id).cloned()
                .ok_or_else(|| format!("Session {} not found", session_id))?
        };

        let session = session_arc.read().await;
        session.list_files(path).await
    }

    /// Run `pwd` on the remote session and return the current directory.
    pub async fn get_current_dir(
        &self,
        session_id: &str,
    ) -> Result<String, Box<dyn std::error::Error>> {
        let session_arc = {
            let sessions = self.sessions.read().await;
            sessions.get(session_id).cloned()
                .ok_or_else(|| format!("Session {} not found", session_id))?
        };

        let session = session_arc.read().await;
        session.get_current_dir().await
    }

    pub async fn read_file(
        &self,
        session_id: &str,
        path: &str,
    ) -> Result<String, Box<dyn std::error::Error>> {
        let session_arc = {
            let sessions = self.sessions.read().await;
            sessions.get(session_id).cloned()
                .ok_or_else(|| format!("Session {} not found", session_id))?
        };

        let session = session_arc.read().await;
        session.read_file(path).await
    }

    pub async fn read_file_base64(
        &self,
        session_id: &str,
        path: &str,
    ) -> Result<String, Box<dyn std::error::Error>> {
        let session_arc = {
            let sessions = self.sessions.read().await;
            sessions.get(session_id).cloned()
                .ok_or_else(|| format!("Session {} not found", session_id))?
        };

        let session = session_arc.read().await;
        session.read_file_base64(path).await
    }

    /// Stream a remote file to a local path using a single SFTP session.
    pub async fn download_to_path<F>(
        &self,
        session_id: &str,
        remote_path: &str,
        local_path: &std::path::Path,
        total_size: u64,
        on_chunk: F,
    ) -> Result<(), Box<dyn std::error::Error>>
    where
        F: FnMut(u64, u64) + Send + 'static,
    {
        let session_arc = {
            let sessions = self.sessions.read().await;
            sessions.get(session_id).cloned()
                .ok_or_else(|| format!("Session {} not found", session_id))?
        };

        let session = session_arc.read().await;
        session.download_to_path(remote_path, local_path, total_size, on_chunk).await
    }

    /// Read a chunk of a remote file via SFTP, starting at `offset` bytes.
    pub async fn read_file_chunked(
        &self,
        session_id: &str,
        path: &str,
        offset: u64,
        size: usize,
    ) -> Result<Vec<u8>, Box<dyn std::error::Error>> {
        let session_arc = {
            let sessions = self.sessions.read().await;
            sessions.get(session_id).cloned()
                .ok_or_else(|| format!("Session {} not found", session_id))?
        };

        let session = session_arc.read().await;
        session.read_file_chunked(path, offset, size).await
    }

    /// Write a chunk (base64-encoded) to a remote file via shell append.
    pub async fn write_file_chunk(
        &self,
        session_id: &str,
        path: &str,
        content_base64: &str,
        append: bool,
    ) -> Result<(), Box<dyn std::error::Error>> {
        let session_arc = {
            let sessions = self.sessions.read().await;
            sessions.get(session_id).cloned()
                .ok_or_else(|| format!("Session {} not found", session_id))?
        };

        let session = session_arc.read().await;
        session.write_file_chunk(path, content_base64, append).await
    }

    /// Write a base64-encoded chunk via SFTP (no shell/PTY).
    pub async fn write_file_chunk_sftp(
        &self,
        session_id: &str,
        path: &str,
        content_base64: &str,
        append: bool,
    ) -> Result<(), Box<dyn std::error::Error>> {
        let session_arc = {
            let sessions = self.sessions.read().await;
            sessions.get(session_id).cloned()
                .ok_or_else(|| format!("Session {} not found", session_id))?
        };

        let session = session_arc.read().await;
        session.write_file_chunk_sftp(path, content_base64, append).await
    }

    pub async fn list_archive_entries(
        &self,
        session_id: &str,
        path: &str,
    ) -> Result<Vec<RemoteFileItem>, Box<dyn std::error::Error>> {
        let session_arc = {
            let sessions = self.sessions.read().await;
            sessions.get(session_id).cloned()
                .ok_or_else(|| format!("Session {} not found", session_id))?
        };

        let session = session_arc.read().await;
        session.list_archive_entries(path).await
    }

    pub async fn read_archive_entry_base64(
        &self,
        session_id: &str,
        path: &str,
        entry: &str,
    ) -> Result<String, Box<dyn std::error::Error>> {
        let session_arc = {
            let sessions = self.sessions.read().await;
            sessions.get(session_id).cloned()
                .ok_or_else(|| format!("Session {} not found", session_id))?
        };

        let session = session_arc.read().await;
        session.read_archive_entry_base64(path, entry).await
    }

    pub async fn exec_on_session(
        &self,
        session_id: &str,
        command: &str,
    ) -> Result<CommandResult, Box<dyn std::error::Error>> {
        let session_arc = {
            let sessions = self.sessions.read().await;
            sessions.get(session_id).cloned()
                .ok_or_else(|| format!("Session {} not found", session_id))?
        };

        let session = session_arc.read().await;
        session.exec_command_result(command).await
    }

    /// Collect performance metrics from the remote server by running a sampling
    /// script over SSH and parsing its output.
    pub async fn get_remote_metrics(
        &self,
        session_id: &str,
    ) -> Result<RemoteMetrics, Box<dyn std::error::Error>> {
        let result = self.exec_on_session(session_id, REMOTE_METRICS_SCRIPT).await?;
        Ok(parse_remote_metrics(&result.stdout))
    }
}

impl Default for SshManager {
    fn default() -> Self {
        Self::new()
    }
}
