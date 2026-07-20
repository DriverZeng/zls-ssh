use super::{DragContext, DragResult};

pub fn start_drag(_ctx: DragContext, _ns_window: *mut std::ffi::c_void) -> Result<DragResult, String> {
    Err("macOS drag-download not yet implemented".into())
}
