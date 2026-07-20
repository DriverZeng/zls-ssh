pub mod types;

use russh::client::Handle;
use russh_sftp::client::SftpSession;

use crate::ssh::session::ClientHandler;

/// Create a new SFTP session over a freshly opened SSH channel.
/// Each call opens a dedicated channel, so the returned session
/// should be reused for the lifetime of a transfer operation.
pub async fn create_sftp_session(
    handle: &Handle<ClientHandler>,
) -> Result<SftpSession, Box<dyn std::error::Error>> {
    let channel = handle.channel_open_session().await?;
    channel.request_subsystem(true, "sftp").await?;
    let sftp = SftpSession::new(channel.into_stream()).await?;
    Ok(sftp)
}
