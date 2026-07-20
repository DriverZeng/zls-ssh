use objc2::rc::Retained;
use objc2::runtime::{AnyObject, NSObject};
use objc2::{msg_send, sel, ClassType};
use objc2_foundation::{NSArray, NSDate, NSDictionary, NSString, NSURL};
use std::ffi::c_void;
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::Duration;

use super::{DragContext, DragResult};

// ── Helper: bridge &str → NSString → NSURL ─────────────────────────────────

fn make_nsurl(path: &str) -> Retained<NSURL> {
    let ns_str = NSString::from_str(path);
    // Use fileURLWithPath: to create a file:// URL
    unsafe { msg_send![NSURL::class(), fileURLWithPath: &*ns_str] }
}

fn make_nsstring(s: &str) -> Retained<NSString> {
    NSString::from_str(s)
}

// ── NSDraggingSource delegate ──────────────────────────────────────────────

/// Use a simple NSObject subclass that implements NSDraggingSource.
/// We dynamically add the draggingSession:endedAtPoint:operation: method
/// so we know when the drag finishes.

static DRAG_RESULT: Mutex<Option<DragResult>> = Mutex::new(None);

extern "C-unwind" fn dragging_session_ended(
    _this: &AnyObject,
    _cmd: objc2::runtime::Sel,
    _session: &AnyObject,
    _screen_point: objc2_foundation::NSPoint,
    _operation: objc2_foundation::NSDragOperation,
) {
    let mut result = DRAG_RESULT.lock().unwrap();
    *result = Some(DragResult::Delivered);
}

pub fn start_drag(ctx: DragContext, ns_window: *mut c_void) -> Result<DragResult, String> {
    unsafe {
        // ── 1. Write file data to temp directory ──────────────────────────
        let mut temp_path: PathBuf = std::env::temp_dir();
        temp_path.push(&ctx.file_name);

        std::fs::write(&temp_path, &ctx.file_data)
            .map_err(|e| format!("Failed to write temp file: {}", e))?;

        let temp_path_str = temp_path.to_str()
            .ok_or_else(|| "Temp path is not valid UTF-8".to_string())?;

        // ── 2. Create NSURL for the temp file ────────────────────────────
        let file_url = make_nsurl(temp_path_str);

        // ── 3. Create NSDraggingItem with the file URL ───────────────────
        // NSURL conforms to NSPasteboardWriting, so we can use it directly.
        let dragging_item: Retained<AnyObject> = unsafe {
            let item: *mut AnyObject = msg_send![
                msg_send![class!(NSDraggingItem), alloc],
                initWithPasteboardWriter: &*file_url as *const AnyObject
            ];
            Retained::from_raw(item).unwrap()
        };

        // Set drag frame (where the drag ghost appears)
        let frame = objc2_foundation::NSRect {
            origin: objc2_foundation::NSPoint { x: 0.0, y: 0.0 },
            size: objc2_foundation::NSSize { width: 200.0, height: 30.0 },
        };
        let _: () = msg_send![&dragging_item, setDraggingFrame:frame contents:nil];

        let items = NSArray::from_retained_slice(&[dragging_item]);

        // ── 4. Create drag source (with callback for drag-end) ────────────
        // Build a simple NSObject subclass that implements draggingSession:endedAtPoint:operation:
        let drag_source_class = {
            let superclass = NSObject::class();
            let mut builder = objc2::runtime::ClassBuilder::new("ZlsDragSource", superclass)
                .map_err(|e| format!("ClassBuilder::new failed: {:?}", e))?;

            builder.add_method(
                sel!(draggingSession:endedAtPoint:operation:),
                dragging_session_ended as extern "C-unwind" fn(_, _, _, _, _),
            );

            // Adopt NSDraggingSource protocol
            let proto = objc2::runtime::ProtocolObject::get("NSDraggingSource")
                .ok_or("NSDraggingSource protocol not found")?;
            builder.add_protocol(&proto);

            builder.register()
        };

        let drag_source: Retained<AnyObject> = unsafe {
            let ptr: *mut AnyObject = objc2::ffi::class_createInstance(drag_source_class, 0).cast();
            Retained::from_raw(ptr).unwrap()
        };

        // ── 5. Get the content view and current event ────────────────────
        let ns_window = ns_window as *mut AnyObject;
        let content_view: *mut AnyObject = msg_send![ns_window, contentView];
        // Use the application's current event as the drag event source
        let app: *mut AnyObject = msg_send![class!(NSApplication), sharedApplication];
        let current_event: *mut AnyObject = msg_send![app, currentEvent];

        // ── 6. Begin dragging session ────────────────────────────────────
        let _session: *mut AnyObject = msg_send![
            &*content_view,
            beginDraggingSessionWithItems: &*items as *const AnyObject
            event:current_event
            source:&*drag_source as *const AnyObject
        ];

        // ── 7. Pump the run loop until drag ends ─────────────────────────
        // NSDraggingSession is modal — we poll until it finishes.
        let run_loop: *mut AnyObject = msg_send![class!(NSRunLoop), currentRunLoop];
        let default_mode = make_nsstring("kCFRunLoopDefaultMode");

        // Timeout after 5 minutes (shouldn't take that long)
        let start = std::time::Instant::now();
        loop {
            // Process one run loop iteration
            let distant_past: Retained<NSDate> = msg_send![class!(NSDate), distantPast];
            let _: () = msg_send![run_loop, runMode:&*default_mode beforeDate:&*distant_past];

            // Check if drag has completed
            let result = DRAG_RESULT.lock().unwrap().take();
            if result.is_some() {
                break;
            }

            if start.elapsed() > Duration::from_secs(300) {
                return Err("Drag timed out".into());
            }
        }

        // ── 8. Clean up temp file ────────────────────────────────────────
        let _ = std::fs::remove_file(&temp_path);

        let final_result = DRAG_RESULT.lock().unwrap().take()
            .unwrap_or(DragResult::Delivered);
        Ok(final_result)
    }
}
