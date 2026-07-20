use std::cell::RefCell;
use std::sync::Mutex;

use windows::core::{HSTRING, GUID, HRESULT, Error, Interface, RefCount, implement, imp};
use windows::Win32::Foundation::{HWND, BOOL, E_FAIL, E_NOTIMPL, S_OK, DATA_S_SAMEFORMATETC, DV_E_TYMED, DV_E_FORMATETC};
use windows::Win32::System::Com::{
    CoInitializeEx, CoUninitialize, COINIT_APARTMENTTHREADED,
    CreateStreamOnHGlobal, IStream, STGMEDIUM, TYMED_HGLOBAL, TYMED_ISTREAM,
    FORMATETC, DVASPECT_CONTENT, DATADIR_GET,
    STGMEDIUM_0, CLIPFORMAT,
};
use windows::Win32::System::Ole::{
    DoDragDrop, IDropSource, IDataObject, IDropSource_Impl,
    DROPEFFECT_COPY, DROPEFFECT_NONE,
};
use windows::Win32::UI::Shell::{
    FILEGROUPDESCRIPTORW, FILEDESCRIPTORW, FD_PROGRESSUI,
};
use windows::Win32::System::SystemServices::GMEM_MOVEABLE;

use super::{DragContext, DragResult};

// ── Clipboard format IDs (registered at runtime) ────────────────────────────

fn file_group_descriptor_format() -> CLIPFORMAT {
    static FORMAT: std::sync::OnceLock<CLIPFORMAT> = std::sync::OnceLock::new();
    *FORMAT.get_or_init(|| {
        unsafe {
            CLIPFORMAT(windows::Win32::System::Ole::RegisterClipboardFormatW(
                windows::core::w!("FileGroupDescriptorW"),
            ) as u16)
        }
    })
}

fn file_contents_format() -> CLIPFORMAT {
    static FORMAT: std::sync::OnceLock<CLIPFORMAT> = std::sync::OnceLock::new();
    *FORMAT.get_or_init(|| {
        unsafe {
            CLIPFORMAT(windows::Win32::System::Ole::RegisterClipboardFormatW(
                windows::core::w!("FileContents"),
            ) as u16)
        }
    })
}

// ── IDataObject implementation ──────────────────────────────────────────────

#[implement(IDataObject)]
struct DragDataObject {
    file_data: Vec<u8>,
    file_name: HSTRING,
    file_size: u64,
}

impl DragDataObject {
    /// Build a FILEGROUPDESCRIPTORW from file metadata.
    fn build_file_descriptor(&self) -> Result<STGMEDIUM, Error> {
        let file_name_wide: Vec<u16> = self.file_name
            .encode_utf16()
            .chain(std::iter::once(0))
            .collect();

        let mut fgd = FILEGROUPDESCRIPTORW {
            cItems: 1,
            fgd: [unsafe { std::mem::zeroed() }; 1],
        };
        fgd.fgd[0].dwFlags = FD_PROGRESSUI;
        fgd.fgd[0].nFileSizeLow = (self.file_size & 0xFFFFFFFF) as u32;
        fgd.fgd[0].nFileSizeHigh = (self.file_size >> 32) as u32;
        let name_len = std::cmp::min(file_name_wide.len(), 260);
        fgd.fgd[0].cFileName[..name_len].copy_from_slice(&file_name_wide[..name_len]);

        let size = std::mem::size_of::<FILEGROUPDESCRIPTORW>();
        unsafe {
            let hglobal = windows::Win32::System::Com::GlobalAlloc(GMEM_MOVEABLE, size)?;
            let ptr = windows::Win32::System::Com::GlobalLock(hglobal);
            std::ptr::write(ptr as *mut FILEGROUPDESCRIPTORW, fgd);
            windows::Win32::System::Com::GlobalUnlock(hglobal);

            Ok(STGMEDIUM {
                tymed: TYMED_HGLOBAL,
                u: STGMEDIUM_0 { hGlobal: hglobal },
                pUnkForRelease: None,
            })
        }
    }

    /// Build an IStream from the in-memory file data.
    fn build_file_contents_stream(&self) -> Result<STGMEDIUM, Error> {
        let len = self.file_data.len();
        unsafe {
            let hglobal = windows::Win32::System::Com::GlobalAlloc(GMEM_MOVEABLE, len)?;
            let ptr = windows::Win32::System::Com::GlobalLock(hglobal);
            std::ptr::copy_nonoverlapping(self.file_data.as_ptr(), ptr as *mut u8, len);
            windows::Win32::System::Com::GlobalUnlock(hglobal);

            let stream: IStream = CreateStreamOnHGlobal(Some(hglobal), true)?;

            Ok(STGMEDIUM {
                tymed: TYMED_ISTREAM,
                u: STGMEDIUM_0 { pstm: std::mem::transmute(stream) },
                pUnkForRelease: None,
            })
        }
    }
}

impl IDragDataObject_Impl {
    fn GetData(&self, formatetc: &FORMATETC) -> Result<STGMEDIUM, Error> {
        let cf = formatetc.cfFormat;

        if cf == file_group_descriptor_format() {
            if formatetc.tymed.0 & TYMED_HGLOBAL.0 == 0 {
                return Err(DV_E_TYMED.into());
            }
            if formatetc.dwAspect != DVASPECT_CONTENT.0 as u32 {
                return Err(DV_E_FORMATETC.into());
            }
            self.build_file_descriptor()
        } else if cf == file_contents_format() {
            if formatetc.tymed.0 & TYMED_ISTREAM.0 == 0 {
                return Err(DV_E_TYMED.into());
            }
            if formatetc.dwAspect != DVASPECT_CONTENT.0 as u32 {
                return Err(DV_E_FORMATETC.into());
            }
            // Only return content for index 0 (first file)
            if formatetc.lindex != -1 && formatetc.lindex != 0 {
                return Err(DV_E_FORMATETC.into());
            }
            self.build_file_contents_stream()
        } else {
            Err(DV_E_FORMATETC.into())
        }
    }

    fn QueryGetData(&self, formatetc: &FORMATETC) -> Result<(), Error> {
        let cf = formatetc.cfFormat;
        if cf == file_group_descriptor_format() || cf == file_contents_format() {
            Ok(())
        } else {
            Err(DV_E_FORMATETC.into())
        }
    }

    fn GetDataHere(&self, _formatetc: &FORMATETC, _medium: &STGMEDIUM) -> Result<(), Error> {
        Err(E_NOTIMPL.into())
    }

    fn GetCanonicalFormatEtc(&self, _formatetc: &FORMATETC, _out: &FORMATETC) -> Result<(), Error> {
        Err(DATA_S_SAMEFORMATETC.into())
    }

    fn SetData(&self, _formatetc: &FORMATETC, _medium: &STGMEDIUM, _release: BOOL) -> Result<(), Error> {
        Err(E_NOTIMPL.into())
    }

    fn EnumFormatEtc(&self, _direction: u32, _enumerator: windows::core::OutRef<()>) -> Result<(), Error> {
        Err(E_NOTIMPL.into())
    }

    fn DAdvise(&self, _formatetc: &FORMATETC, _advf: u32, _sink: Option<&windows::core::IUnknown>) -> Result<u32, Error> {
        Err(E_NOTIMPL.into())
    }

    fn DUnadvise(&self, _connection: u32) -> Result<(), Error> {
        Err(E_NOTIMPL.into())
    }

    fn EnumDAdvise(&self, _enumerator: windows::core::OutRef<()>) -> Result<(), Error> {
        Err(E_NOTIMPL.into())
    }
}

// ── IDropSource implementation ─────────────────────────────────────────────

#[implement(IDropSource)]
struct DragDropSource;

impl IDragDropSource_Impl {
    fn QueryContinueDrag(&self, escape_pressed: BOOL, key_state: u32) -> Result<HRESULT, Error> {
        use windows::Win32::System::Ole::{DRAGDROP_S_CANCEL, DRAGDROP_S_DROP};
        use windows::Win32::UI::Input::KeyboardAndMouse::{MK_LBUTTON, MK_RBUTTON};

        if escape_pressed.as_bool() {
            return Ok(HRESULT(DRAGDROP_S_CANCEL as _));
        }
        if (key_state & (MK_LBUTTON.0 | MK_RBUTTON.0)) == 0 {
            return Ok(HRESULT(DRAGDROP_S_DROP as _));
        }
        Ok(S_OK)
    }

    fn GiveFeedback(&self, _effect: u32) -> Result<HRESULT, Error> {
        use windows::Win32::System::Ole::DRAGDROP_S_USEDEFAULTCURSORS;
        Ok(HRESULT(DRAGDROP_S_USEDEFAULTCURSORS as _))
    }
}

// ── Public entry point ─────────────────────────────────────────────────────

pub fn start_drag(ctx: DragContext, hwnd: isize) -> Result<DragResult, String> {
    unsafe {
        // 1. Initialize COM on this thread
        CoInitializeEx(None, COINIT_APARTMENTTHREADED)
            .map_err(|e| format!("CoInitializeEx failed: {e}"))?;

        let result = start_drag_inner(ctx, hwnd);

        // Clean up COM
        CoUninitialize();

        result
    }
}

unsafe fn start_drag_inner(ctx: DragContext, hwnd: isize) -> Result<DragResult, String> {
    // 2. Create the data object
    let data_obj: IDragDataObject = DragDataObject {
        file_data: ctx.file_data,
        file_name: HSTRING::from(&ctx.file_name),
        file_size: ctx.file_size,
    }.into();

    // 3. Create the drop source
    let drop_source: IDragDropSource = DragDropSource {}.into();

    // 4. Start drag-and-drop (blocks until user drops or cancels)
    let mut effect = DROPEFFECT_NONE;
    let hr = unsafe {
        DoDragDrop(
            &data_obj,
            &drop_source,
            DROPEFFECT_COPY,
            &mut effect,
        )
    };

    match hr {
        _ if effect == DROPEFFECT_COPY => Ok(DragResult::Delivered),
        _ => {
            use windows::Win32::System::Ole::DRAGDROP_S_CANCEL;
            if hr == DRAGDROP_S_CANCEL {
                Ok(DragResult::Cancelled)
            } else {
                // Even if HRESULT isn't clean, a non-zero effect means delivered
                Ok(DragResult::Delivered)
            }
        }
    }
}
