use super::{DragContext, DragResult};
use windows::core::*;
use windows::Win32::Foundation::*;
use windows::Win32::System::Com::*;
use windows::Win32::System::Memory::*;
use windows::Win32::System::Ole::*;
use windows::Win32::System::SystemServices::*;
use windows::Win32::UI::Input::KeyboardAndMouse::MODIFIERKEYS_FLAGS;
use windows::Win32::UI::Shell::*;

// MK_LBUTTON constant for left mouse button
const MK_LBUTTON: u32 = 0x0001;

pub fn start_drag(ctx: DragContext, hwnd: isize) -> Result<DragResult, String> {
    unsafe {
        // Initialize COM for this thread
        CoInitializeEx(None, COINIT_APARTMENTTHREADED)
            .map_err(|e| format!("CoInitializeEx failed: {}", e))?;

        let result = start_drag_impl(ctx, hwnd);

        // Clean up COM
        CoUninitialize();

        result
    }
}

unsafe fn start_drag_impl(ctx: DragContext, _hwnd: isize) -> Result<DragResult, String> {
    // Get the temp file path
    let temp_path = ctx.temp_file_path
        .as_ref()
        .ok_or_else(|| "No temp file path provided".to_string())?;

    let temp_path_str = temp_path
        .to_str()
        .ok_or_else(|| "Temp path is not valid UTF-8".to_string())?;

    // Create IDataObject for the file
    let data_object = create_file_data_object(temp_path_str)?;

    // Create IDropSource
    let drop_source = DropSource::new();
    let drop_source: IDropSource = drop_source.into();

    // Perform the drag-drop operation
    let mut effect: DROPEFFECT = DROPEFFECT_NONE;
    let hr = DoDragDrop(
        &data_object,
        &drop_source,
        DROPEFFECT_COPY,
        &mut effect,
    );

    match hr {
        Ok(_) => {
            if effect == DROPEFFECT_COPY {
                Ok(DragResult::Delivered)
            } else {
                Ok(DragResult::Cancelled)
            }
        }
        Err(e) if e.code() == DRAGDROP_S_CANCEL => Ok(DragResult::Cancelled),
        Err(e) => Err(format!("DoDragDrop failed: {}", e)),
    }
}

unsafe fn create_file_data_object(file_path: &str) -> Result<IDataObject, String> {
    // Convert path to wide string (null-terminated)
    let wide_path: Vec<u16> = file_path
        .encode_utf16()
        .chain(std::iter::once(0))
        .collect();

    // Calculate sizes
    let drop_files_size = std::mem::size_of::<DROPFILES>();
    let path_bytes = wide_path.len() * 2;
    let total_size = drop_files_size + path_bytes + 2; // +2 for final null terminator

    // Allocate global memory
    let hglobal = GlobalAlloc(GMEM_MOVEABLE, total_size)
        .map_err(|e| format!("GlobalAlloc failed: {}", e))?;

    let ptr = GlobalLock(hglobal);
    if ptr.is_null() {
        GlobalFree(hglobal);
        return Err("GlobalLock failed".to_string());
    }

    // Fill DROPFILES structure
    let drop_files = ptr as *mut DROPFILES;
    (*drop_files).pFiles = drop_files_size as u32;
    (*drop_files).pt = POINT { x: 0, y: 0 };
    (*drop_files).fNC = BOOL::from(false);
    (*drop_files).fWide = BOOL::from(true); // Unicode paths

    // Copy file path after DROPFILES header
    let path_ptr = ptr.add(drop_files_size) as *mut u16;
    std::ptr::copy_nonoverlapping(wide_path.as_ptr(), path_ptr, wide_path.len());

    // Add final null terminator
    *path_ptr.add(wide_path.len()) = 0;

    GlobalUnlock(hglobal);

    // Create IDataObject
    let data_object = DataObject::new(hglobal)?;
    Ok(data_object.into())
}

// ── IDropSource implementation ──────────────────────────────────────────────

#[implement(IDropSource)]
struct DropSource;

impl DropSource {
    fn new() -> Self {
        Self
    }
}

impl IDropSource_Impl for DropSource {
    fn QueryContinueDrag(&self, fescapepressed: BOOL, grfkeystate: MODIFIERKEYS_FLAGS) -> HRESULT {
        if fescapepressed.as_bool() {
            return DRAGDROP_S_CANCEL;
        }

        // Check if left mouse button is still pressed
        if (grfkeystate.0 & MK_LBUTTON) == 0 {
            return DRAGDROP_S_DROP;
        }

        S_OK
    }

    fn GiveFeedback(&self, _dweffect: DROPEFFECT) -> HRESULT {
        DRAGDROP_S_USEDEFAULTCURSORS
    }
}

// ── IDataObject implementation ──────────────────────────────────────────────

#[implement(IDataObject)]
struct DataObject {
    hglobal: isize,
}

impl DataObject {
    unsafe fn new(hglobal: isize) -> Result<Self, String> {
        Ok(Self { hglobal })
    }
}

impl IDataObject_Impl for DataObject {
    fn GetData(&self, pformatetc: *const FORMATETC) -> Result<STGMEDIUM> {
        unsafe {
            if pformatetc.is_null() {
                return Err(E_INVALIDARG.into());
            }

            let format = &*pformatetc;

            // CF_HDROP = 15
            const CF_HDROP: u16 = 15;

            // Only support CF_HDROP format
            if format.cfFormat != CF_HDROP {
                return Err(DV_E_FORMATETC.into());
            }

            if format.tymed != TYMED_HGLOBAL.0 as u32 {
                return Err(DV_E_TYMED.into());
            }

            // Duplicate the global memory
            let size = GlobalSize(self.hglobal);
            let new_hglobal = GlobalAlloc(GMEM_MOVEABLE, size)?;

            let src = GlobalLock(self.hglobal);
            let dst = GlobalLock(new_hglobal);

            if src.is_null() || dst.is_null() {
                if !dst.is_null() {
                    GlobalUnlock(new_hglobal);
                }
                if !src.is_null() {
                    GlobalUnlock(self.hglobal);
                }
                GlobalFree(new_hglobal);
                return Err(E_FAIL.into());
            }

            std::ptr::copy_nonoverlapping(src as *const u8, dst as *mut u8, size);

            GlobalUnlock(new_hglobal);
            GlobalUnlock(self.hglobal);

            Ok(STGMEDIUM {
                tymed: TYMED_HGLOBAL.0 as u32,
                Anonymous: STGMEDIUM_0 { hGlobal: new_hglobal },
                pUnkForRelease: std::mem::ManuallyDrop::new(None),
            })
        }
    }

    fn GetDataHere(&self, _pformatetc: *const FORMATETC, _pmedium: *mut STGMEDIUM) -> Result<()> {
        Err(E_NOTIMPL.into())
    }

    fn QueryGetData(&self, pformatetc: *const FORMATETC) -> HRESULT {
        unsafe {
            if pformatetc.is_null() {
                return E_INVALIDARG;
            }

            let format = &*pformatetc;
            const CF_HDROP: u16 = 15;

            if format.cfFormat == CF_HDROP && format.tymed == TYMED_HGLOBAL.0 as u32 {
                S_OK
            } else {
                DV_E_FORMATETC
            }
        }
    }

    fn GetCanonicalFormatEtc(&self, _pformatetcin: *const FORMATETC, pformatetcout: *mut FORMATETC) -> HRESULT {
        unsafe {
            if !pformatetcout.is_null() {
                (*pformatetcout).ptd = std::ptr::null_mut();
            }
            E_NOTIMPL
        }
    }

    fn SetData(&self, _pformatetc: *const FORMATETC, _pmedium: *const STGMEDIUM, _frelease: BOOL) -> Result<()> {
        Err(E_NOTIMPL.into())
    }

    fn EnumFormatEtc(&self, _dwdirection: u32) -> Result<IEnumFORMATETC> {
        Err(E_NOTIMPL.into())
    }

    fn DAdvise(&self, _pformatetc: *const FORMATETC, _advf: u32, _padvsink: Option<&IAdviseSink>) -> Result<u32> {
        Err(E_NOTIMPL.into())
    }

    fn DUnadvise(&self, _dwconnection: u32) -> Result<()> {
        Err(E_NOTIMPL.into())
    }

    fn EnumDAdvise(&self) -> Result<IEnumSTATDATA> {
        Err(E_NOTIMPL.into())
    }
}
