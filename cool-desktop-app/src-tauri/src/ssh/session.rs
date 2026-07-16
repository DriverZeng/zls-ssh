use russh::client::{self, Handle, Handler};
use russh::*;
use russh_keys::key;
use std::sync::Arc;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::sync::Mutex;

use super::types::{AuthMethod, SshConfig, TerminalSize};

pub struct SshSession {
    pub session_id: String,
    pub config: SshConfig,
    handle: Option<Handle<ClientHandler>>,
    channel: Arc<Mutex<Option<Channel<Msg>>>>,
}

struct ClientHandler;

impl Handler for ClientHandler {
    type Error = russh::Error;

    async fn check_server_key(
        &mut self,
        _server_public_key: &key::PublicKey,
    ) -> Result<bool, Self::Error> {
        Ok(true)
    }
}

impl SshSession {
    pub fn new(session_id: String, config: SshConfig) -> Self {
        Self {
            session_id,
            config,
            handle: None,
            channel: Arc::new(Mutex::new(None)),
        }
    }

    pub async fn connect(&mut self) -> Result<(), Box<dyn std::error::Error>> {
        let config = Arc::new(client::Config::default());
        let handler = ClientHandler;

        let mut session = client::connect(
            config,
            (self.config.host.as_str(), self.config.port),
            handler,
        )
        .await?;

        let auth_result = match &self.config.auth {
            AuthMethod::Password { password } => {
                session
                    .authenticate_password(self.config.username.clone(), password.clone())
                    .await?
            }
            AuthMethod::PublicKey {
                private_key_path,
                passphrase,
            } => {
                let key_pair = russh_keys::load_secret_key(private_key_path, passphrase.as_deref())?;
                session
                    .authenticate_publickey(self.config.username.clone(), Arc::new(key_pair))
                    .await?
            }
        };

        if !auth_result {
            return Err("Authentication failed".into());
        }

        let channel = session.channel_open_session().await?;
        channel.request_pty(false, "xterm", 80, 24, 0, 0, &[]).await?;
        channel.request_shell(false).await?;

        *self.channel.lock().await = Some(channel);
        self.handle = Some(session);

        Ok(())
    }

    pub async fn write_data(&self, data: &[u8]) -> Result<(), Box<dyn std::error::Error>> {
        if let Some(channel) = self.channel.lock().await.as_mut() {
            channel.data(data).await?;
            Ok(())
        } else {
            Err("Channel not initialized".into())
        }
    }

    pub async fn resize(
        &self,
        size: TerminalSize,
    ) -> Result<(), Box<dyn std::error::Error>> {
        if let Some(channel) = self.channel.lock().await.as_mut() {
            channel
                .window_change(size.cols, size.rows, 0, 0)
                .await?;
            Ok(())
        } else {
            Err("Channel not initialized".into())
        }
    }

    pub async fn disconnect(&mut self) -> Result<(), Box<dyn std::error::Error>> {
        if let Some(channel) = self.channel.lock().await.take() {
            channel.eof().await?;
        }
        if let Some(handle) = self.handle.take() {
            handle.disconnect(Disconnect::ByApplication, "", "").await?;
        }
        Ok(())
    }

    pub fn is_connected(&self) -> bool {
        self.handle.is_some()
    }
}
