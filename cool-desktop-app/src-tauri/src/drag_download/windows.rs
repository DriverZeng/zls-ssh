use super::{DragContext, DragResult};

pub fn start_drag(_ctx: DragContext, _hwnd: isize) -> Result<DragResult, String> {
    // TODO: Windows drag-download not yet implemented
    Err("Windows drag-download not yet implemented".to_string())
}
