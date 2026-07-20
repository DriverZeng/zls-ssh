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

    pub async fn write_file(
        &self,
        session_id: &str,
        path: &str,
        content: &str,
    ) -> Result<(), Box<dyn std::error::Error>> {
        let session_arc = {
            let sessions = self.sessions.read().await;
            sessions.get(session_id).cloned()
                .ok_or_else(|| format!("Session {} not found", session_id))?
        };

        let session = session_arc.read().await;
        session.write_file(path, content).await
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

    pub async fn read_file_bytes(
        &self,
        session_id: &str,
        path: &str,
    ) -> Result<Vec<u8>, Box<dyn std::error::Error>> {
        let session_arc = {
            let sessions = self.sessions.read().await;
            sessions.get(session_id).cloned()
                .ok_or_else(|| format!("Session {} not found", session_id))?
        };

        let session = session_arc.read().await;
        session.read_file_bytes(path).await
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
