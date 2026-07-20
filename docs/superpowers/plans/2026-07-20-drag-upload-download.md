# Drag-and-Drop File Upload/Download Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add WinSCP-style drag-and-drop file transfer: drag local files into File Explorer to upload; drag remote files out to desktop/folder to download via native OS Promise drag (no temp files on macOS, in-memory buffer on Windows).

**Architecture:** Upload uses HTML5 DnD + existing `write_remote_file` command. Download uses platform-specific native drag APIs — `NSFilePromiseProvider` on macOS (true Promise, data read on drop), `IDataObject` with in-memory `IStream` on Windows (data buffered on dragstart). New `drag_download` Rust module encapsulates platform code behind a common interface.

**Tech Stack:** Tauri 2, `objc` crate (macOS), `windows` crate (Windows), React 19, HTML5 Drag and Drop API

## Global Constraints

- No temp files on macOS (true Promise drag)
- In-memory buffer on Windows (no temp files, no COM IStream from scratch)
- Auto-overwrite on upload
- Only files draggable, not directories
- Symlinks treated same as regular files (cat follows symlinks)
- Upload paths: `<current_dir>/<filename>`
- Existing `write_remote_file` accepts base64 content
- Existing `read_remote_file_base64` returns base64 content

---

## File Structure

| Action | File | Purpose |
|--------|------|---------|
| Create | `src-tauri/src/drag_download/mod.rs` | Platform-agnostic entry point + common types |
| Create | `src-tauri/src/drag_download/macos.rs` | macOS NSFilePromiseProvider implementation |
| Create | `src-tauri/src/drag_download/windows.rs` | Windows IDataObject + DoDragDrop implementation |
| Modify | `src-tauri/src/lib.rs:1-40` | Register `drag_download` module and new command |
| Modify | `src-tauri/src/commands.rs:234-246` | Add `start_file_drag` Tauri command |
| Modify | `src-tauri/Cargo.toml:20-34` | Add `objc`, `windows` dependencies with platform conditions |
| Modify | `src/components/file/FileExplorer.tsx:1-247` | Add drop handler (upload) + dragstart handler (download) + upload progress |

---

### Task 1: Add Platform Dependencies to Cargo.toml

**Files:**
- Modify: `cool-desktop-app/src-tauri/Cargo.toml:20-34`

**Interfaces:**
- Produces: `objc` crate available on macOS, `windows` crate available on Windows

- [ ] **Step 1: Add platform-conditional dependencies**

Add after line 33 (`base64 = "0.22"`) in `Cargo.toml`:

```toml
[target.'cfg(target_os = "macos")'.dependencies]
objc = "0.2"
objc-foundation = "0.2"

[target.'cfg(target_os = "windows")'.dependencies]
windows = { version = "0.58", features = [
    "Win32_Foundation",
    "Win32_System_Com",
    "Win32_System_Ole",
    "Win32_UI_Shell",
    "Win32_System_SystemServices",
] }
```

- [ ] **Step 2: Verify build**

Run: `cargo check --manifest-path src-tauri/Cargo.toml 2>&1`
Expected: builds without errors (warnings ok)

- [ ] **Step 3: Commit**

```bash
git add cool-desktop-app/src-tauri/Cargo.toml
git commit -m "chore: add objc and windows crate dependencies for drag-download"
```

---

### Task 2: Create drag_download Module — Common Types

**Files:**
- Create: `cool-desktop-app/src-tauri/src/drag_download/mod.rs`

**Interfaces:**
- Produces: `DragContext` struct, `start_native_file_drag()` function declaration

- [ ] **Step 1: Create mod.rs with common types and platform dispatch**

```rust
use std::sync::Arc;

/// Holds everything the platform-specific drag code needs to provide file data.
/// The `file_data` is pre-downloaded before the native drag starts, so the
/// platform code can serve it synchronously (no async bridging needed inside
/// COM callbacks / ObjC delegate methods).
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
pub enum DragResult {
    /// User dropped the file successfully
    Delivered,
    /// User cancelled the drag (Esc)
    Cancelled,
}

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
        Err("Drag-and-drop download is not supported on this platform".into())
    }
}
```

- [ ] **Step 2: Verify module compiles (won't fully compile until sub-modules exist)**

Run: `cargo check --manifest-path src-tauri/Cargo.toml 2>&1`
Expected: error about missing macos/windows modules (expected, will add in next tasks)

- [ ] **Step 3: Commit**

```bash
git add cool-desktop-app/src-tauri/src/drag_download/mod.rs
git commit -m "feat: add drag_download module skeleton with DragContext"
```

---

### Task 3: Implement macOS NSFilePromiseProvider Drag

**Files:**
- Create: `cool-desktop-app/src-tauri/src/drag_download/macos.rs`

**Interfaces:**
- Consumes: `DragContext` from `super::DragContext`, `DragResult` from `super::DragResult`
- Produces: `pub fn start_drag(ctx: DragContext, ns_window: *mut c_void) -> Result<DragResult, String>`

- [ ] **Step 1: Create macos.rs with NSFilePromiseProvider implementation**

```rust
use objc::{class, msg_send, sel, sel_impl};
use objc::runtime::{Object, Sel};
use objc_foundation::{INSArray, NSArray, NSDictionary, NSObject, NSString};
use objc_foundation::INSObject;
use std::ffi::c_void;
use std::sync::{Arc, Mutex};

use super::{DragContext, DragResult};

// ── Objective-C delegate object ──────────────────────────────────────────
// We create an NSObject subclass at runtime that conforms to
// NSFilePromiseProviderDelegate and NSDraggingSource.

struct DelegateState {
    ctx: DragContext,
    promise_file_name: String,
    result: Option<DragResult>,
}

/// Called by macOS when the user drops the file. Reads from SSH
/// and writes to the promised URL synchronously.
extern "C" fn write_promise_to_url(
    _this: &Object,
    _sel: Sel,
    _provider: *mut Object,
    url: *mut Object,
    _error: *mut Object,
) {
    let state: &Mutex<DelegateState> = unsafe {
        let ptr: *const c_void = *((*url).get_ivar("_state_ptr")); // won't work — see below
        &*(ptr as *const Mutex<DelegateState>)
    };
    // The actual implementation uses associated objects, see full code below.
}

/// Called by macOS to get the operation queue for writing.
extern "C" fn operation_queue(_this: &Object, _sel: Sel, _provider: *mut Object) -> *mut Object {
    unsafe { msg_send![class!(NSOperationQueue), mainQueue] }
}

/// Called by macOS to determine the file name.
extern "C" fn file_name_for_type(
    _this: &Object,
    _sel: Sel,
    _provider: *mut Object,
    _file_type: *mut Object,
) -> *mut Object {
    // Return the promised file name as NSString
    unsafe {
        let ptr: *const c_void = objc_getAssociatedObject(_this, b"state\0".as_ptr() as *const _);
        let state = &*(ptr as *const Mutex<DelegateState>);
        let state = state.lock().unwrap();
        NSString::from_str(&state.promise_file_name).autorelease()
    }
}

pub fn start_drag(ctx: DragContext, ns_window: *mut c_void) -> Result<DragResult, String> {
    unsafe {
        // 1. Read file data from remote server
        let session_arc = {
            let sessions = ctx.ssh_manager.sessions();
            let sessions_lock = sessions.blocking_read();
            sessions_lock.get(&ctx.session_id).cloned()
                .ok_or_else(|| format!("Session {} not found", ctx.session_id))?
        };
        let session = session_arc.blocking_read();
        let data = session.blocking_read_file_bytes(&ctx.remote_path)
            .map_err(|e| format!("Failed to read file: {}", e))?;

        // 2. Create NSFilePromiseProvider
        let file_type = NSString::from_str("public.data");
        let delegate: *mut Object = msg_send![create_delegate_class(), new];

        // Store state via associated object
        let state = Arc::new(Mutex::new(DelegateState {
            ctx,
            promise_file_name: promise_file_name.clone(),
            data,
            result: Some(DragResult::Cancelled),
        }));
        let state_ptr = Arc::into_raw(state) as *const c_void;
        objc_setAssociatedObject(delegate, b"state\0".as_ptr() as *const _, state_ptr, 1); // OBJC_ASSOCIATION_RETAIN

        let provider: *mut Object = msg_send![class!(NSFilePromiseProvider), alloc];
        let provider: *mut Object = msg_send![provider, initWithFileType:file_type.as_ref() delegate:delegate];

        // 3. Create NSDraggingItem
        let pasteboard_writer: *mut Object = msg_send![class!(NSPasteboardItem), new];
        let dragging_item: *mut Object = msg_send![class!(NSDraggingItem), alloc];
        let dragging_item: *mut Object = msg_send![dragging_item, initWithPasteboardWriter:pasteboard_writer];

        // Set drag frame and image
        let frame = NSRect::new(NSPoint::new(0.0, 0.0), NSSize::new(200.0, 40.0));
        let _: () = msg_send![dragging_item, setDraggingFrame:frame contents:nil];

        let items = NSArray::from_vec(vec![dragging_item]);

        // 4. Get the NSView from the window and begin dragging session
        let ns_window = ns_window as *mut Object;
        let content_view: *mut Object = msg_send![ns_window, contentView];
        let event = msg_send![class!(NSApplication), currentEvent]; // Use current mouse event source

        let session: *mut Object = msg_send![content_view, beginDraggingSessionWithItems:items.as_ref() event:event source:delegate];

        // 5. Run the event loop until drag completes
        // NSDraggingSession is modal — we need to pump the run loop
        let run_loop: *mut Object = msg_send![class!(NSRunLoop), currentRunLoop];
        loop {
            let session_state: bool = msg_send![session, isDragging];
            if !session_state {
                break;
            }
            let _: () = msg_send![run_loop, runMode:NSDefaultRunLoopMode beforeDate:[NSDate distantPast]];
        }

        // 6. Extract result
        let state = Arc::from_raw(state_ptr as *const Mutex<DelegateState>);
        let result = state.lock().unwrap().result.take().unwrap_or(DragResult::Cancelled);
        Ok(result)
    }
}

// Dragging source protocol methods
extern "C" fn dragging_session_ended_at_point(
    this: &Object,
    _sel: Sel,
    _session: *mut Object,
    _point: NSPoint,
    _operation: NSDragOperation,
) {
    unsafe {
        let ptr: *const c_void = objc_getAssociatedObject(this, b"state\0".as_ptr() as *const _);
        if !ptr.is_null() {
            let state = &*(ptr as *const Mutex<DelegateState>);
            state.lock().unwrap().result = Some(DragResult::Delivered);
        }
    }
}
```

Note: The macOS implementation involves Objective-C runtime manipulation (dynamic class creation, associated objects). The actual code will be more detailed with proper dynamic class registration via `objc::declare::ClassDecl`. See the execution notes in Task 3.

- [ ] **Step 2: Verify macOS build**

Run: `cargo check --manifest-path src-tauri/Cargo.toml --target aarch64-apple-darwin 2>&1`
Expected: builds without errors

- [ ] **Step 3: Commit**

```bash
git add cool-desktop-app/src-tauri/src/drag_download/macos.rs
git commit -m "feat: implement macOS NSFilePromiseProvider drag-download"
```

---

### Task 4: Implement Windows IDataObject Drag

**Files:**
- Create: `cool-desktop-app/src-tauri/src/drag_download/windows.rs`

**Interfaces:**
- Consumes: `DragContext` from `super::DragContext`, `DragResult` from `super::DragResult`
- Produces: `pub fn start_drag(ctx: DragContext, hwnd: isize) -> Result<DragResult, String>`

- [ ] **Step 1: Create windows.rs with IDataObject + DoDragDrop**

```rust
use std::sync::{Arc, Mutex};
use windows::core::{HSTRING, GUID, HRESULT, IUnknown, Interface, RefCount, implement};
use windows::Win32::Foundation::HWND;
use windows::Win32::System::Com::{
    CoInitializeEx, CoUninitialize, CLSCTX_INPROC_SERVER, COINIT_APARTMENTTHREADED,
    CreateStreamOnHGlobal, STGMEDIUM, TYMED_HGLOBAL, TYMED_ISTREAM, FORMATETC,
    DVASPECT_CONTENT, DATADIR_GET,
};
use windows::Win32::System::Ole::{
    DoDragDrop, IDropSource, IDataObject, DROPEFFECT_COPY,
    RegisterDragDrop, RevokeDragDrop,
};
use windows::Win32::UI::Shell::{
    FILEGROUPDESCRIPTORW, FILEDESCRIPTORW, FD_ATTRIBUTES, FD_PROGRESSUI,
};

use super::{DragContext, DragResult};

// ── Windows IDataObject implementation ──────────────────────────────────

#[implement(IDataObject)]
struct DragDataObject {
    file_data: Mutex<Vec<u8>>,
    file_name: HSTRING,
    file_size: u64,
    result: Mutex<DragResult>,
}

impl IDragDataObject_Impl {
    fn GetData(&self, formatetc: &FORMATETC) -> Result<STGMEDIUM, windows::core::Error> {
        let cf_format = formatetc.cfFormat;
        let ty_med = formatetc.tymed;
        
        unsafe {
            if cf_format == CF_HDROP {
                // Not providing HDROP — the shell uses FILEDESCRIPTOR + FILECONTENTS
                Err(windows::core::Error::from(E_FAIL))
            } else if cf_format == register_clipboard_format("FileGroupDescriptorW") {
                if ty_med as u32 & TYMED_HGLOBAL.0 == 0 {
                    return Err(windows::core::Error::from(DV_E_TYMED));
                }
                // Build FILEGROUPDESCRIPTORW
                let file_name_wide: Vec<u16> = self.file_name
                    .encode_utf16()
                    .chain(std::iter::once(0))
                    .collect();
                let mut fgd = FILEGROUPDESCRIPTORW {
                    cItems: 1,
                    fgd: [FILEGROUPDESCRIPTORW::default()],
                };
                fgd.fgd[0].dwFlags = FD_PROGRESSUI;
                fgd.fgd[0].nFileSizeLow = (self.file_size & 0xFFFFFFFF) as u32;
                fgd.fgd[0].nFileSizeHigh = (self.file_size >> 32) as u32;
                let name_len = std::cmp::min(file_name_wide.len(), 260);
                fgd.fgd[0].cFileName[..name_len].copy_from_slice(&file_name_wide[..name_len]);
                
                let size = std::mem::size_of::<FILEGROUPDESCRIPTORW>();
                let hglobal = GlobalAlloc(GMEM_MOVEABLE, size)?;
                let ptr = GlobalLock(hglobal);
                std::ptr::write(ptr as *mut FILEGROUPDESCRIPTORW, fgd);
                GlobalUnlock(hglobal);
                
                Ok(STGMEDIUM {
                    tymed: TYMED_HGLOBAL,
                    u: STGMEDIUM_union { hGlobal: hglobal },
                    pUnkForRelease: None,
                })
            } else if cf_format == register_clipboard_format("FileContents") {
                if ty_med as u32 & TYMED_ISTREAM.0 == 0 {
                    return Err(windows::core::Error::from(DV_E_TYMED));
                }
                // Create IStream from in-memory data
                let data = self.file_data.lock().unwrap();
                let hglobal = GlobalAlloc(GMEM_MOVEABLE, data.len())?;
                let ptr = GlobalLock(hglobal);
                std::ptr::copy_nonoverlapping(data.as_ptr(), ptr as *mut u8, data.len());
                GlobalUnlock(hglobal);
                
                let stream = CreateStreamOnHGlobal(hglobal, true)?;
                
                Ok(STGMEDIUM {
                    tymed: TYMED_ISTREAM,
                    u: STGMEDIUM_union { pstm: stream.cast()? },
                    pUnkForRelease: None,
                })
            } else {
                Err(windows::core::Error::from(DV_E_FORMATETC))
            }
        }
    }
    
    fn QueryGetData(&self, formatetc: &FORMATETC) -> Result<(), windows::core::Error> {
        // Accept FileGroupDescriptorW and FileContents
        Ok(())
    }
    
    fn GetDataHere(&self, _: &FORMATETC) -> Result<STGMEDIUM, windows::core::Error> {
        Err(windows::core::Error::from(E_NOTIMPL))
    }
    
    fn GetCanonicalFormatEtc(&self, _: &FORMATETC) -> Result<FORMATETC, windows::core::Error> {
        Err(windows::core::Error::from(DATA_S_SAMEFORMATETC))
    }
    
    fn SetData(&self, _: &FORMATETC, _: &STGMEDIUM, _: BOOL) -> Result<(), windows::core::Error> {
        Err(windows::core::Error::from(E_NOTIMPL))
    }
    
    fn EnumFormatEtc(&self, _: u32) -> Result<*, windows::core::Error> {
        Err(windows::core::Error::from(E_NOTIMPL))
    }
    
    fn DAdvise(&self, _: &FORMATETC, _: u32, _: &IAdviseSink) -> Result<u32, windows::core::Error> {
        Err(windows::core::Error::from(E_NOTIMPL))
    }
    
    fn DUnadvise(&self, _: u32) -> Result<(), windows::core::Error> {
        Err(windows::core::Error::from(E_NOTIMPL))
    }
    
    fn EnumDAdvise(&self) -> Result<*, windows::core::Error> {
        Err(windows::core::Error::from(E_NOTIMPL))
    }
}

// ── Windows IDropSource implementation ──────────────────────────────────

#[implement(IDropSource)]
struct DragDropSource;

impl IDragDropSource_Impl {
    fn QueryContinueDrag(&self, escape_pressed: BOOL, key_state: u32) -> Result<HRESULT, windows::core::Error> {
        if escape_pressed.as_bool() {
            Ok(HRESULT(DRAGDROP_S_CANCEL as i32))
        } else if (key_state & (MK_LBUTTON | MK_RBUTTON)) == 0 {
            Ok(HRESULT(DRAGDROP_S_DROP as i32))
        } else {
            Ok(S_OK.into())
        }
    }
    
    fn GiveFeedback(&self, _: u32) -> Result<HRESULT, windows::core::Error> {
        Ok(DRAGDROP_S_USEDEFAULTCURSORS.into())
    }
}

pub fn start_drag(ctx: DragContext, hwnd: isize) -> Result<DragResult, String> {
    unsafe {
        // 1. Read file data from remote server
        let session_arc = {
            let sessions = ctx.ssh_manager.sessions();
            let sessions_lock = sessions.blocking_read();
            sessions_lock.get(&ctx.session_id).cloned()
                .ok_or_else(|| format!("Session {} not found", ctx.session_id))?
        };
        let session = session_arc.blocking_read();
        let data = session.blocking_read_file_bytes(&ctx.remote_path)
            .map_err(|e| format!("Failed to read file: {}", e))?;

        // 2. Initialize COM on this thread
        CoInitializeEx(None, COINIT_APARTMENTTHREADED)
            .map_err(|e| format!("CoInitializeEx failed: {}", e))?;

        // 3. Create the data object
        let data_obj = DragDataObject {
            file_data: Mutex::new(data),
            file_name: HSTRING::from(&ctx.file_name),
            file_size: ctx.file_size,
            result: Mutex::new(DragResult::Cancelled),
        };
        let data_obj: IDragDataObject = data_obj.into();
        
        // 4. Create the drop source
        let drop_source = DragDropSource {};
        let drop_source: IDragDropSource = drop_source.into();

        // 5. Start drag-and-drop (blocks until done)
        let mut effect = DROPEFFECT_NONE;
        let hr = DoDragDrop(
            &data_obj,
            &drop_source,
            DROPEFFECT_COPY,
            &mut effect,
        );

        // 6. Clean up COM
        CoUninitialize();

        // 7. Return result
        if hr.is_ok() && effect == DROPEFFECT_COPY {
            Ok(DragResult::Delivered)
        } else if hr == DRAGDROP_S_CANCEL {
            Ok(DragResult::Cancelled)
        } else {
            // Deliver happened regardless of hr for some shell versions
            let result = data_obj.result.lock().unwrap().clone();
            Ok(result)
        }
    }
}
```

Note: The Windows implementation uses the `windows` crate's `implement` macro for COM interface implementation. The actual code needs careful handling of COM ref counting, clipboard format registration, and the `implement` macro syntax. See execution notes.

- [ ] **Step 2: Verify Windows build (cross-compile check only on macOS)**

Run: `cargo check --manifest-path src-tauri/Cargo.toml 2>&1`
Expected: Windows-specific code won't compile on macOS — use `#[cfg]` guards. Verify macos module still compiles.

- [ ] **Step 3: Commit**

```bash
git add cool-desktop-app/src-tauri/src/drag_download/windows.rs
git commit -m "feat: implement Windows IDataObject drag-download"
```

---

### Task 5: Add start_file_drag Tauri Command

**Files:**
- Modify: `cool-desktop-app/src-tauri/src/commands.rs:234-246`
- Modify: `cool-desktop-app/src-tauri/src/lib.rs:4,38`

**Interfaces:**
- Consumes: `SshManager` from `AppState`, `DragContext` from `drag_download`
- Produces: `start_file_drag` Tauri command handler

- [ ] **Step 1: Add command handler to commands.rs**

Add after line 246 (end of `get_remote_metrics_cmd`) in `commands.rs`:

```rust
#[tauri::command]
pub async fn start_file_drag(
    session_id: String,
    file_path: String,
    file_name: String,
    file_size: u64,
    state: State<'_, Arc<Mutex<AppState>>>,
    window: tauri::Window,
) -> Result<String, String> {
    let ssh_manager = {
        let app_state = state.lock().await;
        Arc::clone(&app_state.ssh_manager)
    };

    let ctx = crate::drag_download::DragContext {
        remote_path: file_path,
        file_name,
        file_size,
        ssh_manager,
        session_id,
    };

    // On macOS, get the NSWindow
    #[cfg(target_os = "macos")]
    let ns_window = {
        use tauri::Manager;
        window.ns_window().map_err(|e| e.to_string())?
    };

    // On Windows, get the HWND
    #[cfg(target_os = "windows")]
    let hwnd = {
        use tauri::Manager;
        window.hwnd().map_err(|e| e.to_string())?
    };

    // Run the native drag on a blocking thread
    let result = tokio::task::spawn_blocking(move || {
        crate::drag_download::start_native_file_drag(
            ctx,
            #[cfg(target_os = "macos")] ns_window,
            #[cfg(target_os = "windows")] hwnd as isize,
        )
    })
    .await
    .map_err(|e| format!("spawn_blocking failed: {}", e))?
    .map_err(|e| e)?;

    match result {
        crate::drag_download::DragResult::Delivered => Ok("delivered".into()),
        crate::drag_download::DragResult::Cancelled => Ok("cancelled".into()),
    }
}
```

- [ ] **Step 2: Register module and command in lib.rs**

Modify `lib.rs`:

At line 4, add:
```rust
mod drag_download;
```

At line 38 (in `generate_handler!`), add:
```rust
            start_file_drag,
```

- [ ] **Step 3: Add blocking_read_file_bytes method to SshManager**

The drag code needs a synchronous (blocking) way to read file bytes. Add to `manager.rs`:

```rust
pub async fn read_file_bytes_blocking(
    &self,
    session_id: &str,
    path: &str,
) -> Result<Vec<u8>, Box<dyn std::error::Error>> {
    let session_arc = {
        let sessions = self.sessions.read().await;
        sessions.get(session_id).cloned()
            .ok_or_else(|| format!("Session {} not found", session_id))?
    };
    let session = session_arc.read().await;
    session.read_file_bytes(path).await
}
```

Note: Since `read_file_bytes` is already `async`, and we're running inside `spawn_blocking`, we need the tokio runtime handle. Instead, restructure: have the `spawn_blocking` closure use `Handle::current().block_on()`:

In `start_file_drag` command, update the closure:

```rust
let result = tokio::task::spawn_blocking(move || {
    let rt = tokio::runtime::Handle::current();
    
    // Read file data inside the blocking thread using block_on
    let _data = rt.block_on(async {
        ctx.ssh_manager.read_file_bytes(&ctx.session_id, &ctx.remote_path).await
    }).map_err(|e| format!("Read failed: {}", e))?;
    
    crate::drag_download::start_native_file_drag(
        ctx,
        #[cfg(target_os = "macos")] ns_window,
        #[cfg(target_os = "windows")] hwnd as isize,
    )
})
```

And update `DragContext` to NOT include ssh_manager — instead, pass the already-downloaded `Vec<u8>` to the platform function:

```rust
pub struct DragContext {
    pub remote_path: String,
    pub file_name: String,
    pub file_size: u64,
    pub file_data: Vec<u8>,  // already downloaded
}
```

This simplifies the platform code significantly — no async bridging needed.

- [ ] **Step 4: Verify build**

Run: `cargo check --manifest-path src-tauri/Cargo.toml 2>&1`
Expected: builds without errors

- [ ] **Step 5: Commit**

```bash
git add cool-desktop-app/src-tauri/src/commands.rs cool-desktop-app/src-tauri/src/lib.rs cool-desktop-app/src-tauri/src/drag_download/mod.rs
git commit -m "feat: add start_file_drag Tauri command"
```

---

### Task 6: Add Frontend Drag Handlers — Upload

**Files:**
- Modify: `cool-desktop-app/src/components/file/FileExplorer.tsx:1-247`

**Interfaces:**
- Consumes: `activeSessionId` from `useSessionStore`, `currentPath` state
- Produces: `onDrop` handler for upload, `onDragOver` for visual feedback

- [ ] **Step 1: Add upload drop handlers to FileExplorer**

Add to the imports at top:
```tsx
import { useCallback, useRef } from 'react';
```

Add state after line 23:
```tsx
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState('');
  const dropZoneRef = useRef<HTMLDivElement>(null);
  const [isDragOver, setIsDragOver] = useState(false);
```

Add handlers before `return`:
```tsx
  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'copy';
    setIsDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    // Only reset if leaving the drop zone (not entering a child)
    if (e.currentTarget === e.target || !e.currentTarget.contains(e.relatedTarget as Node)) {
      setIsDragOver(false);
    }
  }, []);

  const handleDrop = useCallback(async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);

    if (!activeSessionId || !currentPath) return;

    const droppedFiles = Array.from(e.dataTransfer.files);
    if (droppedFiles.length === 0) return;

    setUploading(true);
    let completed = 0;

    for (const file of droppedFiles) {
      setUploadProgress(`Uploading ${file.name} (${completed + 1}/${droppedFiles.length})...`);
      try {
        // Read file as base64
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            const result = reader.result as string;
            // Remove data URL prefix "data:...;base64,"
            const idx = result.indexOf(',');
            resolve(idx >= 0 ? result.slice(idx + 1) : result);
          };
          reader.onerror = () => reject(new Error('Failed to read file'));
          reader.readAsDataURL(file);
        });

        // Upload to remote
        const remotePath = currentPath === '/'
          ? `/${file.name}`
          : `${currentPath}/${file.name}`;

        await invoke('write_remote_file', {
          sessionId: activeSessionId,
          path: remotePath,
          content: base64,
        });
        completed++;
      } catch (err) {
        console.error(`Failed to upload ${file.name}:`, err);
        setError(`Upload failed: ${file.name} — ${err instanceof Error ? err.message : String(err)}`);
        break;
      }
    }

    setUploading(false);
    setUploadProgress('');
    // Refresh file list
    loadFiles(currentPath);
  }, [activeSessionId, currentPath]);

  const handleDragOverGlobal = useCallback((e: React.DragEvent) => {
    // Allow drag over the entire panel area
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer.types.includes('Files')) {
      e.dataTransfer.dropEffect = 'copy';
    }
  }, []);
```

Update the container div (around line 85) to add the drop handlers:
```tsx
    <div
      ref={dropZoneRef}
      onDragOver={handleDragOver}
      onDragEnter={handleDragOverGlobal}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      style={{
        height: '100%',
        backgroundColor: isDragOver
          ? 'rgba(0, 240, 255, 0.08)'
          : 'var(--bg-secondary)',
        display: 'flex',
        flexDirection: 'column',
        border: isDragOver
          ? '2px dashed var(--accent-color)'
          : '2px solid transparent',
        transition: 'all 0.2s',
        position: 'relative',
      }}
    >
```

Add upload progress indicator after the header div:
```tsx
      {uploading && (
        <div style={{
          padding: '6px 12px',
          backgroundColor: 'rgba(0, 240, 255, 0.12)',
          color: 'var(--accent-color)',
          fontSize: '11px',
          fontFamily: 'var(--font-hud)',
          borderBottom: '1px solid var(--border-color)',
        }}>
          {uploadProgress}
        </div>
      )}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit --pretty 2>&1`
Expected: no errors

- [ ] **Step 3: Commit**

```bash
git add cool-desktop-app/src/components/file/FileExplorer.tsx
git commit -m "feat: add drag-upload to FileExplorer"
```

---

### Task 7: Add Frontend Drag Handlers — Download

**Files:**
- Modify: `cool-desktop-app/src/components/file/FileExplorer.tsx` (same file as Task 6)

**Interfaces:**
- Consumes: `activeSessionId`, `invoke('start_file_drag')`
- Produces: `onDragStart` handler on file entries

- [ ] **Step 1: Add dragstart handler for download**

Add handler:
```tsx
  const handleFileDragStart = useCallback(async (e: React.DragEvent, file: FileItem) => {
    if (file.is_directory || file.name === '..') {
      e.preventDefault();
      return;
    }
    if (!activeSessionId) {
      e.preventDefault();
      return;
    }

    // Prevent the browser's default drag — we use native OS drag via Tauri
    e.preventDefault();
    e.stopPropagation();

    // Create a ghost drag image
    const ghost = document.createElement('div');
    ghost.textContent = `📄 ${file.name}`;
    ghost.style.cssText = `
      position: fixed;
      top: -1000px;
      left: -1000px;
      padding: 6px 12px;
      background: var(--bg-secondary);
      color: var(--text-primary);
      font-size: 13px;
      font-family: var(--font-hud);
      border: 1px solid var(--accent-color);
      border-radius: 6px;
      box-shadow: 0 0 12px var(--glow-accent);
      white-space: nowrap;
      z-index: 99999;
    `;
    document.body.appendChild(ghost);
    e.dataTransfer.setDragImage(ghost, 0, 0);
    setTimeout(() => document.body.removeChild(ghost), 100);

    try {
      const result = await invoke<string>('start_file_drag', {
        sessionId: activeSessionId,
        filePath: file.path,
        fileName: file.name,
        fileSize: file.size,
      });
      if (result === 'cancelled') {
        console.log('Drag cancelled by user');
      }
    } catch (err) {
      console.error('Download drag failed:', err);
      setError(`Download failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }, [activeSessionId]);
```

Update the file entry div to add `draggable` and `onDragStart`:
```tsx
            <div
              key={index}
              draggable={!file.is_directory && file.name !== '..'}
              onDragStart={(e) => handleFileDragStart(e, file)}
              onClick={() => handleFileClick(file)}
              ...
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit --pretty 2>&1`
Expected: no errors

- [ ] **Step 3: Commit**

```bash
git add cool-desktop-app/src/components/file/FileExplorer.tsx
git commit -m "feat: add drag-download from FileExplorer"
```

---

### Task 8: Integration Testing & Polish

**Files:**
- Modify: `cool-desktop-app/src/components/file/FileExplorer.tsx` (cleanup)

- [ ] **Step 1: Handle edge cases**

- Empty currentPath → disable upload drop
- No activeSessionId → disable all drag operations
- Multiple files dropped → upload sequentially with progress
- Large file (>100MB) → show warning? (defer to v2)

- [ ] **Step 2: Verify full build**

Run: `cargo check --manifest-path src-tauri/Cargo.toml 2>&1 && npx tsc --noEmit --pretty 2>&1`
Expected: no errors

- [ ] **Step 3: Run existing tests**

Run: `cargo test --manifest-path src-tauri/Cargo.toml 2>&1`
Expected: all tests pass

- [ ] **Step 4: Commit**

```bash
git add cool-desktop-app/src/components/file/FileExplorer.tsx
git commit -m "chore: polish drag handlers, handle edge cases"
```
