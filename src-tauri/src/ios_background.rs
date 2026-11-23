//! iOS background keep-alive helper.
//!
//! Keeps the Grindr WebSocket connection alive when the screen is locked
//! or the app is backgrounded by starting a background task via
//! `UIApplication::sharedApplication().beginBackgroundTaskWithExpirationHandler`
//! and activating a silent, zero-volume `AVAudioSession` (`AVAudioSessionCategoryPlayback`
//! with `AVAudioSessionCategoryOptionMixWithOthers`).
//!
//! Activates only while the Grindr WebSocket is connected, ensuring iOS does
//! not suspend WKWebView or drop the socket when the screen locks.

#[cfg(target_os = "ios")]
mod ios {
    use std::ffi::c_void;
    use std::os::raw::{c_char, c_long, c_ulong};
    use std::sync::atomic::{AtomicBool, AtomicPtr, AtomicUsize, Ordering};
    use std::sync::OnceLock;

    /// `UIBackgroundTaskInvalid` is defined as `0` in UIKit (`UIApplication.h`).
    const BG_TASK_INVALID: usize = 0;

    /// `BLOCK_IS_GLOBAL` flag (`1 << 28`) in Apple's Blocks ABI (`Block_private.h`).
    const BLOCK_IS_GLOBAL: i32 = 1 << 28;

    /// `AVAudioSessionCategoryOptionMixWithOthers` (`1 << 0`).
    const AV_AUDIO_SESSION_CATEGORY_OPTION_MIX_WITH_OTHERS: usize = 1;

    /// `AVAudioSessionSetActiveOptionNotifyOthersOnDeactivation` (`1 << 0`).
    const AV_AUDIO_SESSION_SET_ACTIVE_OPTION_NOTIFY_OTHERS_ON_DEACTIVATION: usize = 1;

    #[link(name = "objc")]
    extern "C" {
        fn objc_getClass(name: *const c_char) -> *mut c_void;
        fn sel_registerName(name: *const c_char) -> *mut c_void;
        fn objc_msgSend(receiver: *mut c_void, op: *mut c_void, ...) -> *mut c_void;
        fn objc_autoreleasePoolPush() -> *mut c_void;
        fn objc_autoreleasePoolPop(pool: *mut c_void);
        static _NSConcreteGlobalBlock: c_void;
    }

    #[repr(C)]
    struct BlockDescriptor {
        reserved: c_ulong,
        size: c_ulong,
    }

    static BLOCK_DESCRIPTOR: BlockDescriptor = BlockDescriptor {
        reserved: 0,
        size: std::mem::size_of::<BlockLiteral>() as c_ulong,
    };

    #[repr(C)]
    struct BlockLiteral {
        isa: *const c_void,
        flags: i32,
        reserved: i32,
        invoke: extern "C" fn(*mut BlockLiteral),
        descriptor: *const BlockDescriptor,
    }

    // SAFETY: `BlockLiteral` is initialized once in `OnceLock` with pointers to
    // static global `_NSConcreteGlobalBlock`, a function pointer, and static
    // `BLOCK_DESCRIPTOR`, and is never mutated afterward.
    unsafe impl Send for BlockLiteral {}
    unsafe impl Sync for BlockLiteral {}

    static EXPIRATION_BLOCK: OnceLock<BlockLiteral> = OnceLock::new();
    static IS_ACTIVE: AtomicBool = AtomicBool::new(false);
    static BG_TASK_ID: AtomicUsize = AtomicUsize::new(BG_TASK_INVALID);
    static AUDIO_PLAYER: AtomicPtr<c_void> = AtomicPtr::new(std::ptr::null_mut());

    #[inline]
    unsafe fn cls(name: &[u8]) -> *mut c_void {
        objc_getClass(name.as_ptr() as *const c_char)
    }

    #[inline]
    unsafe fn sel(name: &[u8]) -> *mut c_void {
        sel_registerName(name.as_ptr() as *const c_char)
    }

    #[inline]
    unsafe fn msg_id(obj: *mut c_void, selector: *mut c_void) -> *mut c_void {
        let f: unsafe extern "C" fn(*mut c_void, *mut c_void) -> *mut c_void =
            std::mem::transmute(objc_msgSend as *const ());
        f(obj, selector)
    }

    #[inline]
    unsafe fn msg_void(obj: *mut c_void, selector: *mut c_void) {
        let f: unsafe extern "C" fn(*mut c_void, *mut c_void) =
            std::mem::transmute(objc_msgSend as *const ());
        f(obj, selector);
    }

    #[inline]
    unsafe fn msg_bool(obj: *mut c_void, selector: *mut c_void) -> bool {
        let f: unsafe extern "C" fn(*mut c_void, *mut c_void) -> bool =
            std::mem::transmute(objc_msgSend as *const ());
        f(obj, selector)
    }

    unsafe fn shared_ui_application() -> *mut c_void {
        let class_ui_app = cls(b"UIApplication\0");
        if class_ui_app.is_null() {
            return std::ptr::null_mut();
        }
        msg_id(class_ui_app, sel(b"sharedApplication\0"))
    }

    unsafe fn end_bg_task(task_id: usize) {
        if task_id == BG_TASK_INVALID {
            return;
        }
        let app = shared_ui_application();
        if app.is_null() {
            return;
        }
        let f: unsafe extern "C" fn(*mut c_void, *mut c_void, usize) =
            std::mem::transmute(objc_msgSend as *const ());
        f(app, sel(b"endBackgroundTask:\0"), task_id);
        #[cfg(debug_assertions)]
        eprintln!("[iOS-BG] Ended UIApplication background task id: {task_id}");
    }

    unsafe fn shared_audio_session() -> *mut c_void {
        let class_audio_session = cls(b"AVAudioSession\0");
        if class_audio_session.is_null() {
            return std::ptr::null_mut();
        }
        msg_id(class_audio_session, sel(b"sharedInstance\0"))
    }

    extern "C" fn on_bg_expired(_block: *mut BlockLiteral) {
        #[cfg(debug_assertions)]
        eprintln!("[iOS-BG] UIApplication background task expired by OS");
        let task_id = BG_TASK_ID.swap(BG_TASK_INVALID, Ordering::SeqCst);
        if task_id != BG_TASK_INVALID {
            unsafe {
                let pool = objc_autoreleasePoolPush();
                end_bg_task(task_id);
                objc_autoreleasePoolPop(pool);
            }
        }
    }

    fn expiration_block() -> *const BlockLiteral {
        EXPIRATION_BLOCK.get_or_init(|| BlockLiteral {
            isa: unsafe { std::ptr::addr_of!(_NSConcreteGlobalBlock) },
            flags: BLOCK_IS_GLOBAL,
            reserved: 0,
            invoke: on_bg_expired,
            descriptor: &BLOCK_DESCRIPTOR,
        }) as *const BlockLiteral
    }

    /// Builds a minimal 8000Hz 16-bit mono PCM WAV buffer of silence (~1.0s).
    fn build_silent_wav() -> Vec<u8> {
        let pcm_len = 16000u32;
        let mut wav = Vec::with_capacity(44 + pcm_len as usize);
        wav.extend_from_slice(b"RIFF");
        wav.extend_from_slice(&(36 + pcm_len).to_le_bytes());
        wav.extend_from_slice(b"WAVE");
        wav.extend_from_slice(b"fmt ");
        wav.extend_from_slice(&16u32.to_le_bytes()); // Subchunk1Size
        wav.extend_from_slice(&1u16.to_le_bytes()); // PCM
        wav.extend_from_slice(&1u16.to_le_bytes()); // Mono
        wav.extend_from_slice(&8000u32.to_le_bytes()); // 8kHz
        wav.extend_from_slice(&16000u32.to_le_bytes()); // ByteRate: 8000 * 1 * 2
        wav.extend_from_slice(&2u16.to_le_bytes()); // BlockAlign: 1 * 2
        wav.extend_from_slice(&16u16.to_le_bytes()); // BitsPerSample: 16
        wav.extend_from_slice(b"data");
        wav.extend_from_slice(&pcm_len.to_le_bytes());
        for i in 0..(pcm_len / 2) {
            let sample: i16 = if i % 2 == 0 { 1 } else { -1 };
            wav.extend_from_slice(&sample.to_le_bytes());
        }
        wav
    }

    pub fn start() {
        if IS_ACTIVE.swap(true, Ordering::SeqCst) {
            #[cfg(debug_assertions)]
            eprintln!("[iOS-BG] Keep-alive already active, skipping start");
            return;
        }

        #[cfg(debug_assertions)]
        eprintln!("[iOS-BG] Activating background keep-alive helper for Grindr WebSocket...");

        unsafe {
            let pool = objc_autoreleasePoolPush();

            // 1. Begin UIApplication background task
            let app = shared_ui_application();
            if !app.is_null() {
                let msg_begin_bg: unsafe extern "C" fn(
                    *mut c_void,
                    *mut c_void,
                    *const BlockLiteral,
                ) -> usize = std::mem::transmute(objc_msgSend as *const ());
                let task_id = msg_begin_bg(
                    app,
                    sel(b"beginBackgroundTaskWithExpirationHandler:\0"),
                    expiration_block(),
                );
                let prev_task = BG_TASK_ID.swap(task_id, Ordering::SeqCst);
                if prev_task != BG_TASK_INVALID && prev_task != task_id {
                    end_bg_task(prev_task);
                }
                #[cfg(debug_assertions)]
                eprintln!("[iOS-BG] Started UIApplication background task id: {task_id}");
            }

            // 2. Configure silent AVAudioSession (Playback + MixWithOthers)
            let session = shared_audio_session();
            if !session.is_null() {
                let class_nsstring = cls(b"NSString\0");
                let category_str = if !class_nsstring.is_null() {
                    let msg_str: unsafe extern "C" fn(
                        *mut c_void,
                        *mut c_void,
                        *const c_char,
                    ) -> *mut c_void = std::mem::transmute(objc_msgSend as *const ());
                    msg_str(
                        class_nsstring,
                        sel(b"stringWithUTF8String:\0"),
                        b"AVAudioSessionCategoryPlayback\0".as_ptr() as *const c_char,
                    )
                } else {
                    std::ptr::null_mut()
                };

                if !category_str.is_null() {
                    let mut err: *mut c_void = std::ptr::null_mut();
                    let msg_set_cat: unsafe extern "C" fn(
                        *mut c_void,
                        *mut c_void,
                        *mut c_void,
                        usize,
                        *mut *mut c_void,
                    ) -> bool = std::mem::transmute(objc_msgSend as *const ());
                    let _cat_ok = msg_set_cat(
                        session,
                        sel(b"setCategory:withOptions:error:\0"),
                        category_str,
                        AV_AUDIO_SESSION_CATEGORY_OPTION_MIX_WITH_OTHERS,
                        &mut err,
                    );

                    let msg_set_act: unsafe extern "C" fn(
                        *mut c_void,
                        *mut c_void,
                        bool,
                        *mut *mut c_void,
                    ) -> bool = std::mem::transmute(objc_msgSend as *const ());
                    let _act_ok =
                        msg_set_act(session, sel(b"setActive:error:\0"), true, &mut err);

                    #[cfg(debug_assertions)]
                    eprintln!("[iOS-BG] AVAudioSession setCategory={_cat_ok}, setActive={_act_ok}");
                }
            }

            // 3. Start silent, zero-volume AVAudioPlayer
            let class_player = cls(b"AVAudioPlayer\0");
            let class_nsdata = cls(b"NSData\0");
            if !class_player.is_null() && !class_nsdata.is_null() {
                let silent_wav = build_silent_wav();
                let msg_data: unsafe extern "C" fn(
                    *mut c_void,
                    *mut c_void,
                    *const u8,
                    usize,
                ) -> *mut c_void = std::mem::transmute(objc_msgSend as *const ());
                let ns_data = msg_data(
                    class_nsdata,
                    sel(b"dataWithBytes:length:\0"),
                    silent_wav.as_ptr(),
                    silent_wav.len(),
                );

                let raw_player = msg_id(class_player, sel(b"alloc\0"));
                let mut err: *mut c_void = std::ptr::null_mut();
                let msg_init: unsafe extern "C" fn(
                    *mut c_void,
                    *mut c_void,
                    *mut c_void,
                    *mut *mut c_void,
                ) -> *mut c_void = std::mem::transmute(objc_msgSend as *const ());
                let player = msg_init(raw_player, sel(b"initWithData:error:\0"), ns_data, &mut err);

                if !player.is_null() {
                    // Loop indefinitely (-1)
                    let msg_set_loops: unsafe extern "C" fn(*mut c_void, *mut c_void, c_long) =
                        std::mem::transmute(objc_msgSend as *const ());
                    msg_set_loops(player, sel(b"setNumberOfLoops:\0"), -1);

                    // Volume: 0.01 (barely audible silence, keeps CoreAudio/AVAudioSession active without OS suspension)
                    let msg_set_vol: unsafe extern "C" fn(*mut c_void, *mut c_void, f32) =
                        std::mem::transmute(objc_msgSend as *const ());
                    msg_set_vol(player, sel(b"setVolume:\0"), 0.05f32);

                    let _ = msg_bool(player, sel(b"prepareToPlay\0"));
                    let _play_ok = msg_bool(player, sel(b"play\0"));

                    let old_player = AUDIO_PLAYER.swap(player, Ordering::SeqCst);
                    if !old_player.is_null() {
                        msg_void(old_player, sel(b"stop\0"));
                        msg_void(old_player, sel(b"release\0"));
                    }

                    #[cfg(debug_assertions)]
                    eprintln!("[iOS-BG] Silent AVAudioPlayer started (playing={_play_ok})");
                }
            }

            objc_autoreleasePoolPop(pool);
        }
    }

    pub fn stop() {
        if !IS_ACTIVE.swap(false, Ordering::SeqCst) {
            return;
        }

        #[cfg(debug_assertions)]
        eprintln!("[iOS-BG] Deactivating background keep-alive helper for Grindr WebSocket...");

        unsafe {
            let pool = objc_autoreleasePoolPush();

            // 1. Stop and release audio player
            let player = AUDIO_PLAYER.swap(std::ptr::null_mut(), Ordering::SeqCst);
            if !player.is_null() {
                msg_void(player, sel(b"stop\0"));
                msg_void(player, sel(b"release\0"));
            }

            // 2. Deactivate audio session (notify other audio apps)
            let session = shared_audio_session();
            if !session.is_null() {
                let mut err: *mut c_void = std::ptr::null_mut();
                let msg_deact: unsafe extern "C" fn(
                    *mut c_void,
                    *mut c_void,
                    bool,
                    usize,
                    *mut *mut c_void,
                ) -> bool = std::mem::transmute(objc_msgSend as *const ());
                let _ = msg_deact(
                    session,
                    sel(b"setActive:withOptions:error:\0"),
                    false,
                    AV_AUDIO_SESSION_SET_ACTIVE_OPTION_NOTIFY_OTHERS_ON_DEACTIVATION,
                    &mut err,
                );
            }

            // 3. End UIApplication background task
            let task_id = BG_TASK_ID.swap(BG_TASK_INVALID, Ordering::SeqCst);
            if task_id != BG_TASK_INVALID {
                end_bg_task(task_id);
            }

            objc_autoreleasePoolPop(pool);
        }
    }
}

/// Activate the background keep-alive helper (iOS only; no-op on other platforms).
pub fn start_keep_alive() {
    #[cfg(target_os = "ios")]
    ios::start();
}

/// Deactivate the background keep-alive helper (iOS only; no-op on other platforms).
pub fn stop_keep_alive() {
    #[cfg(target_os = "ios")]
    ios::stop();
}
