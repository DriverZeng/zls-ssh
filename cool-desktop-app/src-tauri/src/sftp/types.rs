use serde::{Deserialize, Serialize};
use std::path::PathBuf;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FileInfo {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub size: u64,
    pub modified: Option<u64>,
    pub permissions: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TransferProgress {
    pub transfer_id: String,
    pub file_name: String,
    pub bytes_transferred: u64,
    pub total_bytes: u64,
    pub completed: bool,
    pub speed_mbps: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TransferTask {
    pub transfer_id: String,
    pub local_path: PathBuf,
    pub remote_path: String,
    pub is_upload: bool,
    pub total_bytes: u64,
}
