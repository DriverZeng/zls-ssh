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
    /// Pre-downloaded file content — ready to serve when OS requests it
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

/// Start a native file drag. Blocks until the user drops or cancels.
/// Called from a `spawn_blocking` context.
pub fn start_native_file_drag(
    ctx: DragContext,
    #[cfg(target_os = "macos")] ns_window: *mut std::ffi::c_void,
    #[cfg(target_os = "windows")] hwnd: isize,
) -> Result<DragResult, String> {
    #[cfg(target_os = "macos")]
    {
        macos::start_drag(ctx, ns_window)
    }
    #[cfg(target_os = "windows")]
    {
        windows::start_drag(ctx, hwnd)
    }
    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    {
        let _ = (ctx,);
        Err("Drag-and-drop download is not supported on this platform".into())
    }
}
