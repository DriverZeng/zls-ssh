use tokio::sync::RwLock;
use std::collections::HashMap;
use std::sync::Arc;
use uuid::Uuid;

use super::session::SshSession;
use super::types::{SessionInfo, SshConfig, TerminalSize, RemoteFileItem};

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
}

impl Default for SshManager {
    fn default() -> Self {
        Self::new()
    }
}
