use windows::core::{HSTRING, HRESULT, Error, implement};
use windows::Win32::Foundation::{
    BOOL, S_OK, E_NOTIMPL, DATA_S_SAMEFORMATETC, DV_E_TYMED, DV_E_FORMATETC,
};
use windows::Win32::System::Com::{
    CoInitializeEx, CoUninitialize, COINIT_APARTMENTTHREADED,
    IStream, IAdviseSink, IEnumFORMATETC, IEnumSTATDATA,
    IDataObject, IDataObject_Impl,
    TYMED_HGLOBAL, TYMED_ISTREAM, STGMEDIUM, STGMEDIUM_0,
    FORMATETC, DVASPECT_CONTENT,
};
use windows::Win32::System::Com::StructuredStorage::CreateStreamOnHGlobal;
use windows::Win32::System::Memory::{GlobalAlloc, GlobalLock, GlobalUnlock, GMEM_MOVEABLE};
use windows::Win32::System::Ole::{
    DoDragDrop, IDropSource, IDropSource_Impl,
    DROPEFFECT, DROPEFFECT_COPY, DROPEFFECT_NONE,
};
use windows::Win32::System::SystemServices::{
    DRAGDROP_S_CANCEL, DRAGDROP_S_DROP, DRAGDROP_S_USEDEFAULTCURSORS,
};
use windows::Win32::System::DataExchange::RegisterClipboardFormatW;
use windows::Win32::UI::Shell::{FILEGROUPDESCRIPTORW, FD_PROGRESSUI};
use windows::Win32::UI::Input::KeyboardAndMouse::MODIFIERKEYS_FLAGS;

use super::{DragContext, DragResult};

// MK_LBUTTON = 0x0001, MK_RBUTTON = 0x0002
const MK_LBUTTON: u32 = 0x0001;
const MK_RBUTTON: u32 = 0x0002;

type CF = u16;

fn file_group_descriptor_format() -> CF {
    static FORMAT: std::sync::OnceLock<CF> = std::sync::OnceLock::new();
    *FORMAT.get_or_init(|| unsafe {
        RegisterClipboardFormatW(windows::core::w!("FileGroupDescriptorW")) as u16
    })
}

fn file_contents_format() -> CF {
    static FORMAT: std::sync::OnceLock<CF> = std::sync::OnceLock::new();
    *FORMAT.get_or_init(|| unsafe {
        RegisterClipboardFormatW(windows::core::w!("FileContents")) as u16
    })
}

// ── IDataObject ────────────────────────────────────────────────────────────

#[implement(IDataObject)]
struct DragDataObject {
    file_data: Vec<u8>,
    file_name: HSTRING,
    file_size: u64,
}

impl DragDataObject {
    fn build_file_descriptor(&self) -> Result<STGMEDIUM, Error> {
        let wide: Vec<u16> = self.file_name
            .encode_utf16()
            .chain(std::iter::once(0))
            .collect();

        let mut fgd = FILEGROUPDESCRIPTORW {
            cItems: 1,
            fgd: [unsafe { std::mem::zeroed() }; 1],
        };
        fgd.fgd[0].dwFlags = FD_PROGRESSUI;
        fgd.fgd[0].nFileSizeLow  = (self.file_size & 0xFFFFFFFF) as u32;
        fgd.fgd[0].nFileSizeHigh = (self.file_size >> 32) as u32;
        let n = std::cmp::min(wide.len(), 260);
        fgd.fgd[0].cFileName[..n].copy_from_slice(&wide[..n]);

        let size = std::mem::size_of::<FILEGROUPDESCRIPTORW>();
        unsafe {
            let hg = GlobalAlloc(GMEM_MOVEABLE, size)?;
            let p = GlobalLock(hg);
            std::ptr::write(p as *mut FILEGROUPDESCRIPTORW, fgd);
            let _ = GlobalUnlock(hg);
            Ok(STGMEDIUM {
                tymed: TYMED_HGLOBAL.0,
                u: STGMEDIUM_0 { hGlobal: hg },
                pUnkForRelease: std::mem::ManuallyDrop::new(None),
            })
        }
    }

    fn build_file_contents_stream(&self) -> Result<STGMEDIUM, Error> {
        let len = self.file_data.len();
        unsafe {
            let hg = GlobalAlloc(GMEM_MOVEABLE, len)?;
            let p = GlobalLock(hg);
            std::ptr::copy_nonoverlapping(self.file_data.as_ptr(), p as *mut u8, len);
            let _ = GlobalUnlock(hg);
            let stream: IStream = CreateStreamOnHGlobal(Some(hg), true)?;
            Ok(STGMEDIUM {
                tymed: TYMED_ISTREAM.0,
                u: STGMEDIUM_0 { pstm: std::mem::ManuallyDrop::new(Some(stream)) },
                pUnkForRelease: std::mem::ManuallyDrop::new(None),
            })
        }
    }
}

impl IDataObject_Impl for DragDataObject_Impl {
    fn GetData(&self, pformatetc: *const FORMATETC) -> Result<STGMEDIUM, Error> {
        let fmt = unsafe { &*pformatetc };
        let cf = fmt.cfFormat;
        if cf == file_group_descriptor_format() {
            if fmt.tymed & TYMED_HGLOBAL.0 == 0 { return Err(DV_E_TYMED.into()); }
            if fmt.dwAspect != DVASPECT_CONTENT.0 as u32 { return Err(DV_E_FORMATETC.into()); }
            self.build_file_descriptor()
        } else if cf == file_contents_format() {
            if fmt.tymed & TYMED_ISTREAM.0 == 0 { return Err(DV_E_TYMED.into()); }
            if fmt.dwAspect != DVASPECT_CONTENT.0 as u32 { return Err(DV_E_FORMATETC.into()); }
            if fmt.lindex != -1 && fmt.lindex != 0 { return Err(DV_E_FORMATETC.into()); }
            self.build_file_contents_stream()
        } else {
            Err(DV_E_FORMATETC.into())
        }
    }

    fn GetDataHere(&self, _pformatetc: *const FORMATETC, _pmedium: *mut STGMEDIUM) -> HRESULT {
        E_NOTIMPL
    }

    fn QueryGetData(&self, pformatetc: *const FORMATETC) -> HRESULT {
        let fmt = unsafe { &*pformatetc };
        let cf = fmt.cfFormat;
        if cf == file_group_descriptor_format() || cf == file_contents_format() {
            S_OK
        } else {
            DV_E_FORMATETC
        }
    }

    fn GetCanonicalFormatEtc(
        &self,
        _pformatetcin: *const FORMATETC,
        _pformatetcout: *mut FORMATETC,
    ) -> HRESULT {
        DATA_S_SAMEFORMATETC
    }

    fn SetData(
        &self,
        _pformatetc: *const FORMATETC,
        _pmedium: *const STGMEDIUM,
        _frelease: BOOL,
    ) -> HRESULT {
        E_NOTIMPL
    }

    fn EnumFormatEtc(&self, _dwdirection: u32) -> Result<IEnumFORMATETC, Error> {
        Err(E_NOTIMPL.into())
    }

    fn DAdvise(
        &self,
        _pformatetc: *const FORMATETC,
        _advf: u32,
        _padvsink: Option<&IAdviseSink>,
    ) -> Result<u32, Error> {
        Err(E_NOTIMPL.into())
    }

    fn DUnadvise(&self, _dwconnection: u32) -> HRESULT {
        E_NOTIMPL
    }

    fn EnumDAdvise(&self) -> Result<IEnumSTATDATA, Error> {
        Err(E_NOTIMPL.into())
    }
}

// ── IDropSource ────────────────────────────────────────────────────────────

#[implement(IDropSource)]
struct DragDropSource;

impl IDropSource_Impl for DragDropSource_Impl {
    fn QueryContinueDrag(
        &self,
        fescapepressed: BOOL,
        grfkeystate: MODIFIERKEYS_FLAGS,
    ) -> HRESULT {
        if fescapepressed.as_bool() {
            return HRESULT(DRAGDROP_S_CANCEL);
        }
        if (grfkeystate.0 & (MK_LBUTTON | MK_RBUTTON)) == 0 {
            return HRESULT(DRAGDROP_S_DROP);
        }
        S_OK
    }

    fn GiveFeedback(&self, _dweffect: DROPEFFECT) -> HRESULT {
        HRESULT(DRAGDROP_S_USEDEFAULTCURSORS)
    }
}

// ── Public entry point ─────────────────────────────────────────────────────

pub fn start_drag(ctx: DragContext, _hwnd: isize) -> Result<DragResult, String> {
    unsafe {
        CoInitializeEx(None, COINIT_APARTMENTTHREADED)
            .map_err(|e| format!("CoInitializeEx failed: {e}"))?;

        let data_obj: IDataObject = DragDataObject {
            file_data: ctx.file_data,
            file_name: HSTRING::from(&ctx.file_name),
            file_size: ctx.file_size,
        }.into();

        let drop_source: IDropSource = DragDropSource.into();

        let mut effect = DROPEFFECT_NONE;
        let _ = DoDragDrop(&data_obj, &drop_source, DROPEFFECT_COPY, &mut effect);

        CoUninitialize();

        if effect == DROPEFFECT_COPY {
            Ok(DragResult::Delivered)
        } else {
            Ok(DragResult::Cancelled)
        }
    }
}
