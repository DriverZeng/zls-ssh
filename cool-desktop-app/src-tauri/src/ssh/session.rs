use russh::client::{self, Handle, Handler};
use russh::*;
use russh_keys::key;
use std::sync::Arc;
use tokio::sync::mpsc;
use tauri::Emitter;

use super::types::{AuthMethod, SshConfig, TerminalSize, RemoteFileItem, CommandResult};

/// Control messages sent to the single task that owns the shell channel.
/// Keeping read/write/resize on one task avoids lock contention on the channel.
enum SessionControl {
    Write(Vec<u8>),
    Resize(u32, u32),
    /// Sent once the frontend has registered its output listener. Until this
    /// arrives, shell output is buffered rather than emitted, so the initial
    /// prompt isn't lost in the gap between connect and listener registration.
    Ready,
}

pub struct SshSession {
    pub session_id: String,
    pub config: SshConfig,
    handle: Option<Handle<ClientHandler>>,
    control_tx: Option<mpsc::UnboundedSender<SessionControl>>,
    /// Jump-host handles kept alive for the lifetime of the session. Dropping
    /// them would tear down the tunnel the target connection rides on.
    jump_handles: Vec<Handle<ClientHandler>>,
}

struct ClientHandler;

#[async_trait::async_trait]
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
            control_tx: None,
            jump_handles: Vec::new(),
        }
    }

    /// Authenticate an already-opened session handle with the given config's
    /// credentials. Shared by direct and tunneled connections.
    async fn authenticate(
        session: &mut Handle<ClientHandler>,
        config: &SshConfig,
    ) -> Result<(), Box<dyn std::error::Error>> {
        let auth_result = match &config.auth {
            AuthMethod::Password { password } => {
                println!("Using password authentication");
                session
                    .authenticate_password(config.username.clone(), password.clone())
                    .await
                    .map_err(|e| {
                        eprintln!("Password authentication failed: {}", e);
                        e
                    })?
            }
            AuthMethod::PublicKey {
                private_key_path,
                passphrase,
            } => {
                println!("Using public key authentication from {}", private_key_path);
                let key_pair = russh_keys::load_secret_key(private_key_path, passphrase.as_deref())
                    .map_err(|e| {
                        eprintln!("Failed to load private key: {}", e);
                        e
                    })?;
                session
                    .authenticate_publickey(config.username.clone(), Arc::new(key_pair))
                    .await
                    .map_err(|e| {
                        eprintln!("Public key authentication failed: {}", e);
                        e
                    })?
            }
        };

        if !auth_result {
            eprintln!("Authentication returned false");
            return Err("Authentication failed".into());
        }
        Ok(())
    }

    /// Establish an authenticated handle to `config.host`, tunneling through
    /// `config.jump` if present. Any intermediate jump-host handles are pushed
    /// into `jump_handles` so the caller can keep them alive for the session.
    async fn establish(
        config: &SshConfig,
        jump_handles: &mut Vec<Handle<ClientHandler>>,
    ) -> Result<Handle<ClientHandler>, Box<dyn std::error::Error>> {
        let client_config = Arc::new(client::Config::default());

        let mut session = match &config.jump {
            None => {
                println!("Connecting directly to {}:{}...", config.host, config.port);
                client::connect(
                    client_config,
                    (config.host.as_str(), config.port),
                    ClientHandler,
                )
                .await
                .map_err(|e| {
                    eprintln!("Failed to connect: {}", e);
                    e
                })?
            }
            Some(jump) => {
                println!(
                    "Connecting via jump host {}:{} to {}:{}...",
                    jump.host, jump.port, config.host, config.port
                );
                // Recursively establish the jump-host connection first.
                let jump_handle = Box::pin(Self::establish(jump, jump_handles)).await?;

                // Open a direct-tcpip channel from the jump host to the target.
                let channel = jump_handle
                    .channel_open_direct_tcpip(
                        config.host.clone(),
                        config.port as u32,
                        "127.0.0.1",
                        0,
                    )
                    .await
                    .map_err(|e| {
                        eprintln!("Failed to open tunnel channel on jump host: {}", e);
                        e
                    })?;

                // Keep the jump handle alive; dropping it tears down the tunnel.
                jump_handles.push(jump_handle);

                // Run the SSH handshake with the target over the tunnel stream.
                client::connect_stream(client_config, channel.into_stream(), ClientHandler)
                    .await
                    .map_err(|e| {
                        eprintln!("Failed to connect over tunnel: {}", e);
                        e
                    })?
            }
        };

        println!("Connected, authenticating as {}...", config.username);
        Self::authenticate(&mut session, config).await?;
        Ok(session)
    }

    pub async fn connect(&mut self, app_handle: tauri::AppHandle) -> Result<(), Box<dyn std::error::Error>> {
        let mut jump_handles = Vec::new();
        let session = Self::establish(&self.config, &mut jump_handles).await?;
        self.jump_handles = jump_handles;

        println!("Authenticated successfully, opening channel...");

        let channel = session.channel_open_session().await
            .map_err(|e| {
                eprintln!("Failed to open channel: {}", e);
                e
            })?;

        println!("Channel opened, requesting PTY...");
        channel.request_pty(true, "xterm", 80, 24, 0, 0, &[]).await
            .map_err(|e| {
                eprintln!("Failed to request PTY: {}", e);
                e
            })?;

        println!("PTY requested, requesting shell...");
        channel.request_shell(true).await
            .map_err(|e| {
                eprintln!("Failed to request shell: {}", e);
                e
            })?;

        println!("SSH session established successfully!");

        self.handle = Some(session);

        // Single control channel drives writes and resizes; the owning task
        // also reads output. One task owning the channel avoids the deadlock
        // that arose when separate reader/writer tasks fought over a lock.
        let (control_tx, mut control_rx) = mpsc::unbounded_channel::<SessionControl>();
        self.control_tx = Some(control_tx);

        let session_id = self.session_id.clone();
        let app_handle_clone = app_handle.clone();

        tokio::spawn(async move {
            println!("Starting channel handler for session {}", session_id);
            let mut channel = channel;

            // Buffer output until the frontend signals it has registered its
            // listener (SessionControl::Ready). Emitting before then would drop
            // early output such as the first shell prompt.
            let mut ready = false;
            let mut pending: Vec<u8> = Vec::new();

            let emit = |data: &[u8]| {
                let _ = app_handle_clone.emit(&format!("ssh-output-{}", session_id), data.to_vec());
            };

            loop {
                tokio::select! {
                    // Drain control messages (input / resize / ready) from the frontend.
                    ctrl = control_rx.recv() => {
                        match ctrl {
                            Some(SessionControl::Write(data)) => {
                                if let Err(e) = channel.data(&data[..]).await {
                                    eprintln!("Failed to write to SSH channel: {}", e);
                                    break;
                                }
                            }
                            Some(SessionControl::Resize(cols, rows)) => {
                                if let Err(e) = channel.window_change(cols, rows, 0, 0).await {
                                    eprintln!("Failed to resize SSH channel: {}", e);
                                }
                            }
                            Some(SessionControl::Ready) => {
                                if !ready {
                                    ready = true;
                                    if !pending.is_empty() {
                                        emit(&pending);
                                        pending.clear();
                                    }
                                }
                            }
                            None => {
                                println!("Control channel closed for session {}", session_id);
                                break;
                            }
                        }
                    }
                    // Read output from the server.
                    msg = channel.wait() => {
                        match msg {
                            Some(ChannelMsg::Data { ref data }) => {
                                if ready {
                                    emit(data);
                                } else {
                                    pending.extend_from_slice(data);
                                }
                            }
                            Some(ChannelMsg::ExtendedData { ref data, .. }) => {
                                if ready {
                                    emit(data);
                                } else {
                                    pending.extend_from_slice(data);
                                }
                            }
                            Some(ChannelMsg::Eof) => {
                                println!("SSH channel EOF for session {}", session_id);
                                break;
                            }
                            Some(ChannelMsg::ExitStatus { exit_status }) => {
                                println!("SSH process exited with status {}", exit_status);
                            }
                            Some(_) => {}
                            None => {
                                println!("SSH channel closed for session {}", session_id);
                                break;
                            }
                        }
                    }
                }
            }

            println!("Channel handler stopped for session {}", session_id);
        });

        Ok(())
    }

    pub async fn write_data(&self, data: &[u8]) -> Result<(), Box<dyn std::error::Error>> {
        if let Some(tx) = &self.control_tx {
            tx.send(SessionControl::Write(data.to_vec()))
                .map_err(|e| format!("Failed to send write request: {}", e))?;
            Ok(())
        } else {
            Err("Write channel not initialized".into())
        }
    }

    pub async fn resize(
        &self,
        size: TerminalSize,
    ) -> Result<(), Box<dyn std::error::Error>> {
        if let Some(tx) = &self.control_tx {
            tx.send(SessionControl::Resize(size.cols, size.rows))
                .map_err(|e| format!("Failed to send resize request: {}", e))?;
            Ok(())
        } else {
            Err("Channel not initialized".into())
        }
    }

    /// Signal that the frontend listener is ready; flushes buffered output.
    pub async fn mark_ready(&self) -> Result<(), Box<dyn std::error::Error>> {
        if let Some(tx) = &self.control_tx {
            tx.send(SessionControl::Ready)
                .map_err(|e| format!("Failed to send ready signal: {}", e))?;
            Ok(())
        } else {
            Err("Channel not initialized".into())
        }
    }

    pub async fn disconnect(&mut self) -> Result<(), Box<dyn std::error::Error>> {
        // Dropping the control sender ends the channel-handler task, which
        // owns and drops the channel.
        self.control_tx = None;
        if let Some(handle) = self.handle.take() {
            handle.disconnect(Disconnect::ByApplication, "", "").await?;
        }
        // Drop jump-host handles last so the target disconnect can still ride
        // the tunnel on its way out.
        self.jump_handles.clear();
        Ok(())
    }

    pub fn is_connected(&self) -> bool {
        self.handle.is_some()
    }

    pub async fn list_files(&self, path: &str) -> Result<Vec<RemoteFileItem>, Box<dyn std::error::Error>> {
        let handle = self.handle.as_ref().ok_or("Session not connected")?;
        let mut channel = handle.channel_open_session().await?;

        // Simple: cd to path and list files
        let command = format!("cd {} 2>/dev/null && pwd && ls -la --color=never", path);
        println!("Executing: {}", command);

        channel.exec(true, command).await?;

        let mut output = Vec::new();
        loop {
            match channel.wait().await {
                Some(msg) => match msg {
                    ChannelMsg::Data { ref data } => output.extend_from_slice(data),
                    ChannelMsg::ExtendedData { ref data, .. } => output.extend_from_slice(data),
                    ChannelMsg::Eof | ChannelMsg::ExitStatus { .. } => break,
                    _ => {}
                }
                None => break,
            }
        }

        let output_str = String::from_utf8_lossy(&output);
        let mut lines = output_str.lines();

        // First line is pwd output
        let actual_path = lines.next()
            .map(|s| s.trim().to_string())
            .filter(|s| s.starts_with('/'))
            .unwrap_or_else(|| path.to_string());

        println!("Path: {}", actual_path);

        let mut files = Vec::new();

        // Parse ls -la output
        for line in lines {
            let line = line.trim();
            if line.is_empty() || line.starts_with("total ") {
                continue;
            }

            let parts: Vec<&str> = line.split_whitespace().collect();
            if parts.len() < 9 {
                continue;
            }

            let permissions = parts[0];
            let is_directory = permissions.starts_with('d');
            let is_symlink = permissions.starts_with('l');
            let size = parts[4].parse::<u64>().unwrap_or(0);
            let raw_name = parts[8..].join(" ");

            // Skip . and ..
            if raw_name == "." || raw_name == ".." {
                continue;
            }

            // Parse symlink: "name -> target" → extract just the name.
            // The path stays as the link itself so `cat` (which follows
            // symlinks) works correctly.
            let name: String;
            if is_symlink {
                if let Some(pos) = raw_name.find(" -> ") {
                    name = raw_name[..pos].to_string();
                } else {
                    name = raw_name;
                }
            } else {
                name = raw_name;
            }

            let file_path = if actual_path == "/" {
                format!("/{}", name)
            } else {
                format!("{}/{}", actual_path, name)
            };

            // Resolve whether a symlink points to a directory by testing
            // the full path. `ls -la` shows 'l' for all symlinks regardless
            // of the target type, so we need an extra check.
            // We defer this to a batch check below to avoid N round-trips.
            // For now, mark the flag; the batch check at the end of the
            // loop will correct it for directory targets.
            let resolved_is_dir = if is_symlink { None } else { Some(is_directory) };

            files.push(RemoteFileItem {
                name,
                path: file_path,
                is_directory: resolved_is_dir.unwrap_or(false),
                size,
                modified: None,
                permissions: Some(permissions.to_string()),
            });
        }

        // Batch-resolve symlink targets: one `test -d` per symlink, joined
        // into a single SSH exec call so we don't pay N round-trips.
        {
            let symlink_paths: Vec<&str> = files
                .iter()
                .filter(|f| f.permissions.as_ref().map_or(false, |p| p.starts_with('l')))
                .map(|f| f.path.as_str())
                .collect();

            if !symlink_paths.is_empty() {
                let check_cmd = symlink_paths
                    .iter()
                    .map(|p| format!("test -d {} && echo '{}:dir'", shell_quote(p), p))
                    .collect::<Vec<_>>()
                    .join("; ");

                if let Ok(output) = self.exec_command(&check_cmd).await {
                    let result = String::from_utf8_lossy(&output);
                    for file in &mut files {
                        if result.contains(&format!("{}:dir", file.path)) {
                            file.is_directory = true;
                        }
                    }
                }
            }
        }

        // Add parent dir if not root
        if actual_path != "/" {
            let parent_path = std::path::Path::new(&actual_path)
                .parent()
                .and_then(|p| p.to_str())
                .unwrap_or("/")
                .to_string();

            files.insert(0, RemoteFileItem {
                name: "..".to_string(),
                path: parent_path,
                is_directory: true,
                size: 0,
                modified: None,
                permissions: Some("drwxr-xr-x".to_string()),
            });
        }

        println!("Loaded {} files", files.len());
        Ok(files)
    }

    pub async fn read_file(&self, path: &str) -> Result<String, Box<dyn std::error::Error>> {
        let output = self.read_file_bytes(path).await?;
        let content = String::from_utf8_lossy(&output).to_string();
        Ok(content)
    }

    /// Read a remote file and return its raw bytes as a base64 string.
    /// Used for binary files such as images, where lossy UTF-8 decoding would corrupt the data.
    pub async fn read_file_base64(&self, path: &str) -> Result<String, Box<dyn std::error::Error>> {
        use base64::{engine::general_purpose::STANDARD, Engine as _};
        let output = self.read_file_bytes(path).await?;
        Ok(STANDARD.encode(&output))
    }

    /// Write `content_base64` (base64-encoded bytes) to a remote file at `path`.
    /// Returns an error carrying stderr if the remote command exits non-zero
    /// (e.g. permission denied).
    pub async fn write_file(&self, path: &str, content_base64: &str) -> Result<(), Box<dyn std::error::Error>> {
        let command = build_write_command(path, content_base64);
        let result = self.exec_command_result(&command).await?;
        if result.exit_code != 0 {
            let msg = if result.stderr.trim().is_empty() {
                format!("write failed with exit code {}", result.exit_code)
            } else {
                result.stderr.trim().to_string()
            };
            return Err(msg.into());
        }
        Ok(())
    }

    pub(crate) async fn read_file_bytes(&self, path: &str) -> Result<Vec<u8>, Box<dyn std::error::Error>> {
        // Use cat with proper path quoting to handle special characters.
        // Removed the separate "test -f" pre-check because:
        // 1. It required an extra SSH round-trip (slow).
        // 2. On Windows builds, ExitStatus could arrive before Data in the
        //    exec channel, causing the check to report false negatives.
        // 3. `cat` on a missing file already produces a descriptive stderr
        //    message that we surface to the user.
        let quoted_path = shell_quote(path);
        let command = format!("cat {}", quoted_path);
        println!("Reading file: {}", command);
        let output = self.exec_command(&command).await?;
        Ok(output)
    }

    /// Run a command over a fresh channel and collect its stdout/stderr bytes.
    async fn exec_command(&self, command: &str) -> Result<Vec<u8>, Box<dyn std::error::Error>> {
        let handle = self.handle.as_ref().ok_or("Session not connected")?;
        let mut channel = handle.channel_open_session().await?;
        channel.exec(true, command).await?;

        let mut output = Vec::new();
        let mut stderr_output = Vec::new();
        let mut exit_code: i32 = 0;
        loop {
            match channel.wait().await {
                Some(msg) => match msg {
                    ChannelMsg::Data { ref data } => output.extend_from_slice(data),
                    ChannelMsg::ExtendedData { ref data, .. } => stderr_output.extend_from_slice(data),
                    // Record exit status but DON'T break — Data messages may still
                    // be in-flight. Only Eof reliably signals that all output is done.
                    ChannelMsg::ExitStatus { exit_status } => exit_code = exit_status as i32,
                    ChannelMsg::Eof => break,
                    _ => {}
                }
                None => break,
            }
        }

        // If there's stderr output and no stdout, include stderr in the error
        if output.is_empty() && !stderr_output.is_empty() {
            let err_msg = String::from_utf8_lossy(&stderr_output);
            return Err(format!("Command failed: {}", err_msg.trim()).into());
        }

        // If exit code is non-zero and there's no stdout, check stderr for error message
        if exit_code != 0 && output.is_empty() && !stderr_output.is_empty() {
            let err_msg = String::from_utf8_lossy(&stderr_output);
            return Err(format!("{}", err_msg.trim()).into());
        }

        Ok(output)
    }

    /// Run a command on a fresh channel and return its stdout, stderr, and exit
    /// code separately. Used by batch execution to aggregate per-host results.
    pub async fn exec_command_result(&self, command: &str) -> Result<CommandResult, Box<dyn std::error::Error>> {
        let handle = self.handle.as_ref().ok_or("Session not connected")?;
        let mut channel = handle.channel_open_session().await?;
        channel.exec(true, command).await?;

        let mut stdout = Vec::new();
        let mut stderr = Vec::new();
        let mut exit_code: i32 = 0;
        loop {
            match channel.wait().await {
                Some(msg) => match msg {
                    ChannelMsg::Data { ref data } => stdout.extend_from_slice(data),
                    ChannelMsg::ExtendedData { ref data, .. } => stderr.extend_from_slice(data),
                    ChannelMsg::ExitStatus { exit_status } => exit_code = exit_status as i32,
                    ChannelMsg::Eof => break,
                    _ => {}
                }
                None => break,
            }
        }

        Ok(CommandResult {
            stdout: String::from_utf8_lossy(&stdout).to_string(),
            stderr: String::from_utf8_lossy(&stderr).to_string(),
            exit_code,
        })
    }
    /// Supports zip and the tar family (tar/tgz/tar.gz/tar.bz2/tar.xz/tar.zst).
    pub async fn list_archive_entries(
        &self,
        path: &str,
    ) -> Result<Vec<RemoteFileItem>, Box<dyn std::error::Error>> {
        let kind = ArchiveKind::detect(path).ok_or("Unsupported archive type")?;
        let quoted = shell_quote(path);

        match kind {
            ArchiveKind::Tar => {
                let out = self.exec_command(&format!("tar -tvf {}", quoted)).await?;
                Ok(parse_tar_listing(&String::from_utf8_lossy(&out)))
            }
            ArchiveKind::Zip => {
                let out = self.exec_command(&format!("unzip -l {}", quoted)).await?;
                Ok(parse_zip_listing(&String::from_utf8_lossy(&out)))
            }
        }
    }

    /// Read a single entry from an archive to stdout WITHOUT extracting to disk,
    /// returning its raw bytes as base64 so both text and binary (images) work.
    pub async fn read_archive_entry_base64(
        &self,
        path: &str,
        entry: &str,
    ) -> Result<String, Box<dyn std::error::Error>> {
        use base64::{engine::general_purpose::STANDARD, Engine as _};
        let kind = ArchiveKind::detect(path).ok_or("Unsupported archive type")?;
        let quoted = shell_quote(path);
        let quoted_entry = shell_quote(entry);

        let command = match kind {
            ArchiveKind::Tar => format!("tar -xOf {} {}", quoted, quoted_entry),
            ArchiveKind::Zip => format!("unzip -p {} {}", quoted, quoted_entry),
        };

        let out = self.exec_command(&command).await?;
        Ok(STANDARD.encode(&out))
    }
}

enum ArchiveKind {
    Tar,
    Zip,
}

impl ArchiveKind {
    fn detect(path: &str) -> Option<Self> {
        let lower = path.to_lowercase();
        if lower.ends_with(".zip") {
            Some(ArchiveKind::Zip)
        } else if lower.ends_with(".tar")
            || lower.ends_with(".tar.gz")
            || lower.ends_with(".tgz")
            || lower.ends_with(".tar.bz2")
            || lower.ends_with(".tbz2")
            || lower.ends_with(".tar.xz")
            || lower.ends_with(".txz")
            || lower.ends_with(".tar.zst")
        {
            Some(ArchiveKind::Tar)
        } else {
            None
        }
    }
}

/// Single-quote a path for safe use in a remote shell command.
fn shell_quote(s: &str) -> String {
    format!("'{}'", s.replace('\'', "'\\''"))
}

/// Build the shell command that writes `content_base64` (a base64-encoded
/// payload) to `path`. base64 contains only [A-Za-z0-9+/=], so it is safe to
/// embed in single quotes; the path is shell-quoted separately.
fn build_write_command(path: &str, content_base64: &str) -> String {
    format!("printf '%s' '{}' | base64 -d > {}", content_base64, shell_quote(path))
}

/// Parse `tar -tvf` output into archive entries.
fn parse_tar_listing(output: &str) -> Vec<RemoteFileItem> {
    let mut items = Vec::new();
    for line in output.lines() {
        let line = line.trim_end();
        if line.is_empty() {
            continue;
        }
        let parts: Vec<&str> = line.split_whitespace().collect();
        // perms owner/group size date time name...
        if parts.len() < 6 {
            continue;
        }
        let permissions = parts[0];
        let size = parts[2].parse::<u64>().unwrap_or(0);
        let mut name = parts[5..].join(" ");
        // tar shows "link -> target" for symlinks; keep only the entry name.
        if let Some(idx) = name.find(" -> ") {
            name.truncate(idx);
        }
        let is_directory = permissions.starts_with('d') || name.ends_with('/');
        let name = name.trim_end_matches('/').to_string();
        if name.is_empty() {
            continue;
        }
        items.push(RemoteFileItem {
            name: name.clone(),
            path: name,
            is_directory,
            size,
            modified: None,
            permissions: Some(permissions.to_string()),
        });
    }
    items
}

/// Parse `unzip -l` output into archive entries.
fn parse_zip_listing(output: &str) -> Vec<RemoteFileItem> {
    let mut items = Vec::new();
    let mut in_body = false;
    for line in output.lines() {
        let trimmed = line.trim();
        // The body is delimited by dashed separator lines.
        if trimmed.starts_with("---------") {
            in_body = !in_body;
            continue;
        }
        if !in_body {
            continue;
        }
        // "  Length      Date    Time    Name" -> size, date, time, name...
        let parts: Vec<&str> = line.split_whitespace().collect();
        if parts.len() < 4 {
            continue;
        }
        let size = parts[0].parse::<u64>().unwrap_or(0);
        // Name starts after size + date + time (3 columns). Preserve spaces in name.
        let name = parts[3..].join(" ");
        if name.is_empty() {
            continue;
        }
        let is_directory = name.ends_with('/');
        let name = name.trim_end_matches('/').to_string();
        if name.is_empty() {
            continue;
        }
        items.push(RemoteFileItem {
            name: name.clone(),
            path: name,
            is_directory,
            size,
            modified: None,
            permissions: None,
        });
    }
    items
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn build_write_command_quotes_path_and_pipes_base64() {
        let cmd = build_write_command("/tmp/a b.txt", "aGVsbG8=");
        assert_eq!(cmd, "printf '%s' 'aGVsbG8=' | base64 -d > '/tmp/a b.txt'");
    }

    #[test]
    fn build_write_command_escapes_single_quote_in_path() {
        let cmd = build_write_command("/tmp/it's.txt", "eA==");
        assert_eq!(cmd, "printf '%s' 'eA==' | base64 -d > '/tmp/it'\\''s.txt'");
    }
}
