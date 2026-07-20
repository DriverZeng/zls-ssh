/// Pre-downloaded file data and metadata for a native file drag operation.
/// The file content is read via SSH before the drag starts, so platform
/// code can serve it synchronously inside COM callbacks / ObjC delegates.
pub struct DragContext {
    /// Remote file path on the SSH server, e.g. "/root/document.pdf"
    pub remote_path: String,
    /// Base file name shown during drag, e.g. "document.pdf"
    pub file_name: String,
    /// File size in bytes (from ls -la), used for the drag ghost badge
    pub file_size: u64,
    /// Pre-downloaded temp file path. When set, platform code uses this
    /// instead of writing in-memory data — eliminates second memory copy.
    pub temp_file_path: Option<std::path::PathBuf>,
    /// In-memory fallback (used by Windows IStream, or small files).
    pub file_data: Vec<u8>,
}

/// Result from the native drag operation.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DragResult {
    /// User dropped the file successfully
    Delivered,
    /// User cancelled the drag (Esc)
    Cancelled,
}

// ── Platform sub-modules ──────────────────────────────────────────────────

#[cfg(target_os = "macos")]
mod macos;
#[cfg(target_os = "windows")]
mod windows;

/// Start a native file drag on macOS. Blocks until the user drops or cancels.
/// Takes the NSWindow pointer as `usize` because `*mut c_void` is not `Send`
/// (required by `spawn_blocking`).
#[cfg(target_os = "macos")]
pub fn start_native_file_drag_macos(
    ctx: DragContext,
    ns_window: usize,
) -> Result<DragResult, String> {
    macos::start_drag(ctx, ns_window as *mut std::ffi::c_void)
}

/// Start a native file drag on Windows. Blocks until the user drops or cancels.
/// Called from a `spawn_blocking` context.
#[cfg(target_os = "windows")]
pub fn start_native_file_drag_windows(
    ctx: DragContext,
    hwnd: isize,
) -> Result<DragResult, String> {
    windows::start_drag(ctx, hwnd)
}
