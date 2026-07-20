use super::{DragContext, DragResult};

pub fn start_drag(_ctx: DragContext, _hwnd: isize) -> Result<DragResult, String> {
    Err("Windows drag-download not yet implemented".into())
}
