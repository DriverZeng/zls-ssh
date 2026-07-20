use objc2::encode::{Encode, Encoding};
use objc2::rc::Retained;
use objc2::runtime::{AnyClass, AnyObject, AnyProtocol, ClassBuilder, Sel};
use objc2::{msg_send, sel, ClassType};
use objc2_foundation::{NSArray, NSString, NSURL};
use std::ffi::{c_void, CStr};
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::Duration;

use super::{DragContext, DragResult};

// ── Geometry types (objc2_foundation::geometry is private) ──────────────────

#[repr(C)]
#[derive(Debug, Clone, Copy)]
struct CGPoint {
    x: f64,
    y: f64,
}

#[repr(C)]
#[derive(Debug, Clone, Copy)]
struct CGSize {
    width: f64,
    height: f64,
}

#[repr(C)]
#[derive(Debug, Clone, Copy)]
struct CGRect {
    origin: CGPoint,
    size: CGSize,
}

unsafe impl Encode for CGPoint {
    const ENCODING: Encoding = Encoding::Struct("CGPoint", &[f64::ENCODING, f64::ENCODING]);
}
unsafe impl Encode for CGSize {
    const ENCODING: Encoding = Encoding::Struct("CGSize", &[f64::ENCODING, f64::ENCODING]);
}
unsafe impl Encode for CGRect {
    const ENCODING: Encoding = Encoding::Struct("CGRect", &[CGPoint::ENCODING, CGSize::ENCODING]);
}

// ── Static storage for drag completion signal ──────────────────────────────

static DRAG_RESULT: Mutex<Option<DragResult>> = Mutex::new(None);

// ── NSDraggingSource callback ──────────────────────────────────────────────

extern "C" fn dragging_session_ended(
    _this: &AnyObject,
    _cmd: Sel,
    _session: *mut AnyObject,
    _screen_point: CGPoint,
    _operation: u64, // NSDragOperation is an NSUInteger
) {
    let mut result = DRAG_RESULT.lock().unwrap();
    *result = Some(DragResult::Delivered);
}

/// Create an NSObject subclass that implements NSDraggingSource protocol.
unsafe fn create_drag_source_class() -> &'static AnyClass {
    let name = CStr::from_bytes_with_nul(b"ZlsDragSource\0").unwrap();
    if let Some(existing) = AnyClass::get(name) {
        return existing;
    }

    let superclass = AnyClass::get(CStr::from_bytes_with_nul(b"NSObject\0").unwrap()).unwrap();
    let mut builder = ClassBuilder::new(name, superclass).unwrap();

    let proto = AnyProtocol::get(CStr::from_bytes_with_nul(b"NSDraggingSource\0").unwrap()).unwrap();
    builder.add_protocol(proto);

    let cls = builder.register();

    // Add the delegate method via the runtime directly — avoids
    // the `MethodImplementation` HRTB issue with `ClassBuilder::add_method`.
    let sel = sel!(draggingSession:endedAtPoint:operation:);
    // Type encoding: void(id, SEL, id, CGPoint, NSUInteger)
    // v = void, @ = object, : = selector, {CGPoint=dd} = struct, Q = unsigned long long
    let types = CStr::from_bytes_with_nul(b"v@:@@{CGPoint=dd}Q\0").unwrap();
    unsafe {
        let imp: objc2::runtime::Imp = std::mem::transmute(dragging_session_ended as *const ());
        objc2::ffi::class_addMethod(
            cls as *const AnyClass as *mut AnyClass,
            sel,
            imp,
            types.as_ptr(),
        );
    }
    cls
}

pub fn start_drag(ctx: DragContext, ns_window: *mut c_void) -> Result<DragResult, String> {
    // ── 1. Determine temp file path ────────────────────────────────────
    let (temp_path, owned_temp) = if let Some(ref existing) = ctx.temp_file_path {
        (existing.clone(), false) // pre-downloaded by caller
    } else {
        let mut p: PathBuf = std::env::temp_dir();
        p.push(&ctx.file_name);
        std::fs::write(&p, &ctx.file_data)
            .map_err(|e| format!("Failed to write temp file: {}", e))?;
        (p, true)
    };

    let temp_path_str = temp_path
        .to_str()
        .ok_or_else(|| "Temp path is not valid UTF-8".to_string())?;

    unsafe {

        // ── 2. Create NSURL pointing to the temp file ──────────────────────
        let ns_str = NSString::from_str(temp_path_str);
        let file_url: Retained<NSURL> = msg_send![
            NSURL::class(),
            fileURLWithPath: &*ns_str,
        ];

        // ── 3. Create NSDraggingItem with the file URL ────────────────────
        let drag_item_class =
            AnyClass::get(CStr::from_bytes_with_nul(b"NSDraggingItem\0").unwrap()).unwrap();
        let dragging_item: Retained<AnyObject> = {
            let alloc: *mut AnyObject = msg_send![drag_item_class, alloc];
            let item: *mut AnyObject = msg_send![
                alloc,
                initWithPasteboardWriter: &*file_url,
            ];
            Retained::from_raw(item).unwrap()
        };

        // Set drag frame
        let frame = CGRect {
            origin: CGPoint { x: 0.0, y: 0.0 },
            size: CGSize {
                width: 200.0,
                height: 30.0,
            },
        };
        let _: () = msg_send![&dragging_item, setDraggingFrame: frame, contents: std::ptr::null_mut::<AnyObject>(),];

        let items = NSArray::from_retained_slice(&[dragging_item]);

        // ── 4. Create drag source delegate ────────────────────────────────
        let drag_source_class = create_drag_source_class();
        let drag_source: Retained<AnyObject> = {
            let ptr: *mut AnyObject =
                objc2::ffi::class_createInstance(drag_source_class, 0) as *mut _;
            Retained::from_raw(ptr).unwrap()
        };

        // ── 5. Get content view and create synthetic mouse-down event ─────
        // We can't rely on [NSApp currentEvent] because the download phase
        // happens before the drag starts — the original mouse event is long
        // gone. Create a synthetic left-mouse-down event at the current
        // mouse position so NSDraggingSession has a valid event to work with.
        let ns_window_obj = ns_window as *mut AnyObject;
        let content_view: *mut AnyObject = msg_send![ns_window_obj, contentView];

        // Get current mouse position via NSEvent
        let nsevent_class =
            AnyClass::get(CStr::from_bytes_with_nul(b"NSEvent\0").unwrap()).unwrap();
        let mouse_location: CGPoint = msg_send![nsevent_class, mouseLocation];

        // Convert screen coordinates to window coordinates
        let window_frame: CGRect = msg_send![ns_window_obj, frame];
        let local_point = CGPoint {
            x: mouse_location.x - window_frame.origin.x,
            y: mouse_location.y - window_frame.origin.y,
        };

        // Get window number for the synthetic event
        let win_num: isize = msg_send![ns_window_obj, windowNumber];

        // Create synthetic left-mouse-down event so NSDraggingSession has
        // a valid event even though the original mouse-down is long gone.
        let drag_event: *mut AnyObject = msg_send![
            nsevent_class,
            mouseEventWithType: 1u64,   // NSEventTypeLeftMouseDown = 1
            location: local_point,
            modifierFlags: 0u64,
            timestamp: 0f64,
            windowNumber: win_num,
            context: std::ptr::null_mut::<AnyObject>(),
            eventNumber: 0isize,
            clickCount: 1isize,
            pressure: 1.0f32,
        ];

        // ── 6. Begin dragging session ─────────────────────────────────────
        let _session: *mut AnyObject = msg_send![
            &*content_view,
            beginDraggingSessionWithItems: &*items,
            event: drag_event,
            source: &*drag_source,
        ];

        // ── 7. Pump the run loop until drag ends ──────────────────────────
        let rl_class =
            AnyClass::get(CStr::from_bytes_with_nul(b"NSRunLoop\0").unwrap()).unwrap();
        let run_loop: *mut AnyObject = msg_send![rl_class, currentRunLoop];
        let default_mode = NSString::from_str("kCFRunLoopDefaultMode");

        let start = std::time::Instant::now();
        loop {
            let dp_class =
                AnyClass::get(CStr::from_bytes_with_nul(b"NSDate\0").unwrap()).unwrap();
            let distant_past: *mut AnyObject = msg_send![dp_class, distantPast];
            let _: () = msg_send![run_loop, runMode: &*default_mode, beforeDate: distant_past,];

            let result = DRAG_RESULT.lock().unwrap().take();
            if result.is_some() {
                break;
            }

            if start.elapsed() > Duration::from_secs(300) {
                return Err("Drag timed out".into());
            }
        }

        // ── 8. Clean up temp file (only if we created it) ──────────────────
        if owned_temp {
            let _ = std::fs::remove_file(&temp_path);
        }

        let final_result = DRAG_RESULT
            .lock()
            .unwrap()
            .take()
            .unwrap_or(DragResult::Delivered);
        Ok(final_result)
    }
}
