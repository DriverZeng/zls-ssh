use parking_lot::RwLock;
use std::collections::HashMap;
use std::sync::Arc;
use uuid::Uuid;

use super::session::SshSession;
use super::types::{SessionInfo, SshConfig, TerminalSize};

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
    ) -> Result<String, Box<dyn std::error::Error>> {
        let session_id = Uuid::new_v4().to_string();
        let mut session = SshSession::new(session_id.clone(), config);

        session.connect().await?;

        self.sessions
            .write()
            .insert(session_id.clone(), Arc::new(RwLock::new(session)));

        Ok(session_id)
    }

    pub async fn write_to_session(
        &self,
        session_id: &str,
        data: &[u8],
    ) -> Result<(), Box<dyn std::error::Error>> {
        let sessions = self.sessions.read();
        if let Some(session) = sessions.get(session_id) {
            let session = session.read();
            session.write_data(data).await?;
            Ok(())
        } else {
            Err(format!("Session {} not found", session_id).into())
        }
    }

    pub async fn resize_terminal(
        &self,
        session_id: &str,
        size: TerminalSize,
    ) -> Result<(), Box<dyn std::error::Error>> {
        let sessions = self.sessions.read();
        if let Some(session) = sessions.get(session_id) {
            let session = session.read();
            session.resize(size).await?;
            Ok(())
        } else {
            Err(format!("Session {} not found", session_id).into())
        }
    }

    pub async fn disconnect_session(
        &self,
        session_id: &str,
    ) -> Result<(), Box<dyn std::error::Error>> {
        let mut sessions = self.sessions.write();
        if let Some(session_arc) = sessions.remove(session_id) {
            let mut session = session_arc.write();
            session.disconnect().await?;
            Ok(())
        } else {
            Err(format!("Session {} not found", session_id).into())
        }
    }

    pub fn list_sessions(&self) -> Vec<SessionInfo> {
        let sessions = self.sessions.read();
        sessions
            .iter()
            .map(|(id, session_arc)| {
                let session = session_arc.read();
                SessionInfo {
                    session_id: id.clone(),
                    host: session.config.host.clone(),
                    port: session.config.port,
                    username: session.config.username.clone(),
                    connected: session.is_connected(),
                }
            })
            .collect()
    }

    pub fn get_session_info(&self, session_id: &str) -> Option<SessionInfo> {
        let sessions = self.sessions.read();
        sessions.get(session_id).map(|session_arc| {
            let session = session_arc.read();
            SessionInfo {
                session_id: session_id.to_string(),
                host: session.config.host.clone(),
                port: session.config.port,
                username: session.config.username.clone(),
                connected: session.is_connected(),
            }
        })
    }
}

impl Default for SshManager {
    fn default() -> Self {
        Self::new()
    }
}
