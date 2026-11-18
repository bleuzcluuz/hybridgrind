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

    extern "C" {
        fn objc_getClass(name: *const c_char) -> *mut c_void;
        fn sel_registerName(name: *const c_char) -> *mut c_void;
        fn objc_msgSend(receiver: *mut c_void, op: *mut c_void, ...) -> *mut c_void;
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

    extern "C" fn on_bg_expired(_block: *mut BlockLiteral) {
        #[cfg(debug_assertions)]
        eprintln!("[iOS-BG] UIApplication background task expired by OS");
        let task_id = BG_TASK_ID.swap(usize::MAX, Ordering::SeqCst);
        if task_id != usize::MAX {
            unsafe {
                let class_ui_app = objc_getClass(b"UIApplication\0".as_ptr() as *const c_char);
                if !class_ui_app.is_null() {
                    let sel_shared_app = sel_registerName(b"sharedApplication\0".as_ptr() as *const c_char);
                    let sel_end_bg = sel_registerName(b"endBackgroundTask:\0".as_ptr() as *const c_char);
                    let msg_no_args: unsafe extern "C" fn(*mut c_void, *mut c_void) -> *mut c_void =
                        std::mem::transmute(objc_msgSend as *const ());
                    let app = msg_no_args(class_ui_app, sel_shared_app);
                    if !app.is_null() {
                        let msg_end: unsafe extern "C" fn(*mut c_void, *mut c_void, usize) =
                            std::mem::transmute(objc_msgSend as *const ());
                        msg_end(app, sel_end_bg, task_id);
                    }
                }
            }
        }
    }

    static EXPIRATION_BLOCK: BlockLiteral = BlockLiteral {
        isa: unsafe { &_NSConcreteGlobalBlock as *const _ },
        flags: 0x30000000, // BLOCK_IS_GLOBAL
        reserved: 0,
        invoke: on_bg_expired,
        descriptor: &BLOCK_DESCRIPTOR,
    };

    static IS_ACTIVE: AtomicBool = AtomicBool::new(false);
    static BG_TASK_ID: AtomicUsize = AtomicUsize::new(usize::MAX);
    static AUDIO_PLAYER: AtomicPtr<c_void> = AtomicPtr::new(std::ptr::null_mut());

    /// Builds a minimal 8000Hz 16-bit mono PCM WAV buffer of silence (~0.05s).
    fn build_silent_wav() -> Vec<u8> {
        let pcm_len = 800u32;
        let mut wav = Vec::with_capacity(44 + pcm_len as usize);
        wav.extend_from_slice(b"RIFF");
        wav.extend_from_slice(&(36 + pcm_len).to_le_bytes());
        wav.extend_from_slice(b"WAVE");
        wav.extend_from_slice(b"fmt ");
        wav.extend_from_slice(&16u32.to_le_bytes()); // Subchunk1Size
        wav.extend_from_slice(&1u16.to_le_bytes());  // PCM
        wav.extend_from_slice(&1u16.to_le_bytes());  // Mono
        wav.extend_from_slice(&8000u32.to_le_bytes()); // 8kHz
        wav.extend_from_slice(&16000u32.to_le_bytes()); // ByteRate: 8000 * 1 * 2
        wav.extend_from_slice(&2u16.to_le_bytes());   // BlockAlign: 1 * 2
        wav.extend_from_slice(&16u16.to_le_bytes());  // BitsPerSample: 16
        wav.extend_from_slice(b"data");
        wav.extend_from_slice(&pcm_len.to_le_bytes());
        wav.resize(44 + pcm_len as usize, 0u8);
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
            // 1. Begin UIApplication background task
            let class_ui_app = objc_getClass(b"UIApplication\0".as_ptr() as *const c_char);
            if !class_ui_app.is_null() {
                let sel_shared_app = sel_registerName(b"sharedApplication\0".as_ptr() as *const c_char);
                let sel_begin_bg = sel_registerName(b"beginBackgroundTaskWithExpirationHandler:\0".as_ptr() as *const c_char);
                let msg_no_args: unsafe extern "C" fn(*mut c_void, *mut c_void) -> *mut c_void =
                    std::mem::transmute(objc_msgSend as *const ());
                let app = msg_no_args(class_ui_app, sel_shared_app);
                if !app.is_null() {
                    let msg_begin_bg: unsafe extern "C" fn(*mut c_void, *mut c_void, *const BlockLiteral) -> usize =
                        std::mem::transmute(objc_msgSend as *const ());
                    let task_id = msg_begin_bg(app, sel_begin_bg, &EXPIRATION_BLOCK);
                    BG_TASK_ID.store(task_id, Ordering::SeqCst);
                    #[cfg(debug_assertions)]
                    eprintln!("[iOS-BG] Started UIApplication background task id: {task_id}");
                }
            }

            // 2. Configure silent AVAudioSession (Playback + MixWithOthers)
            let class_audio_session = objc_getClass(b"AVAudioSession\0".as_ptr() as *const c_char);
            if !class_audio_session.is_null() {
                let sel_shared_instance = sel_registerName(b"sharedInstance\0".as_ptr() as *const c_char);
                let msg_no_args: unsafe extern "C" fn(*mut c_void, *mut c_void) -> *mut c_void =
                    std::mem::transmute(objc_msgSend as *const ());
                let session = msg_no_args(class_audio_session, sel_shared_instance);
                if !session.is_null() {
                    let class_nsstring = objc_getClass(b"NSString\0".as_ptr() as *const c_char);
                    let sel_str_utf8 = sel_registerName(b"stringWithUTF8String:\0".as_ptr() as *const c_char);
                    let msg_str: unsafe extern "C" fn(*mut c_void, *mut c_void, *const c_char) -> *mut c_void =
                        std::mem::transmute(objc_msgSend as *const ());
                    let category_str = msg_str(
                        class_nsstring,
                        sel_str_utf8,
                        b"AVAudioSessionCategoryPlayback\0".as_ptr() as *const c_char,
                    );

                    let sel_set_category = sel_registerName(b"setCategory:withOptions:error:\0".as_ptr() as *const c_char);
                    // AVAudioSessionCategoryOptionMixWithOthers = 1 (1 << 0)
                    let options: usize = 1;
                    let mut err: *mut c_void = std::ptr::null_mut();
                    let msg_set_cat: unsafe extern "C" fn(*mut c_void, *mut c_void, *mut c_void, usize, *mut *mut c_void) -> bool =
                        std::mem::transmute(objc_msgSend as *const ());
                    let cat_ok = msg_set_cat(session, sel_set_category, category_str, options, &mut err);

                    let sel_set_active = sel_registerName(b"setActive:error:\0".as_ptr() as *const c_char);
                    let msg_set_act: unsafe extern "C" fn(*mut c_void, *mut c_void, bool, *mut *mut c_void) -> bool =
                        std::mem::transmute(objc_msgSend as *const ());
                    let act_ok = msg_set_act(session, sel_set_active, true, &mut err);

                    #[cfg(debug_assertions)]
                    eprintln!("[iOS-BG] AVAudioSession setCategory={cat_ok}, setActive={act_ok}");
                }
            }

            // 3. Start silent, zero-volume AVAudioPlayer
            let class_player = objc_getClass(b"AVAudioPlayer\0".as_ptr() as *const c_char);
            let class_nsdata = objc_getClass(b"NSData\0".as_ptr() as *const c_char);
            if !class_player.is_null() && !class_nsdata.is_null() {
                let silent_wav = build_silent_wav();
                let sel_data_bytes = sel_registerName(b"dataWithBytes:length:\0".as_ptr() as *const c_char);
                let msg_data: unsafe extern "C" fn(*mut c_void, *mut c_void, *const u8, usize) -> *mut c_void =
                    std::mem::transmute(objc_msgSend as *const ());
                let ns_data = msg_data(class_nsdata, sel_data_bytes, silent_wav.as_ptr(), silent_wav.len());

                let sel_alloc = sel_registerName(b"alloc\0".as_ptr() as *const c_char);
                let msg_no_args: unsafe extern "C" fn(*mut c_void, *mut c_void) -> *mut c_void =
                    std::mem::transmute(objc_msgSend as *const ());
                let raw_player = msg_no_args(class_player, sel_alloc);

                let sel_init_data = sel_registerName(b"initWithData:error:\0".as_ptr() as *const c_char);
                let mut err: *mut c_void = std::ptr::null_mut();
                let msg_init: unsafe extern "C" fn(*mut c_void, *mut c_void, *mut c_void, *mut *mut c_void) -> *mut c_void =
                    std::mem::transmute(objc_msgSend as *const ());
                let player = msg_init(raw_player, sel_init_data, ns_data, &mut err);

                if !player.is_null() {
                    // Loop indefinitely (-1)
                    let sel_set_loops = sel_registerName(b"setNumberOfLoops:\0".as_ptr() as *const c_char);
                    let msg_set_loops: unsafe extern "C" fn(*mut c_void, *mut c_void, c_long) =
                        std::mem::transmute(objc_msgSend as *const ());
                    msg_set_loops(player, sel_set_loops, -1);

                    // Zero volume
                    let sel_set_volume = sel_registerName(b"setVolume:\0".as_ptr() as *const c_char);
                    let msg_set_vol: unsafe extern "C" fn(*mut c_void, *mut c_void, f32) =
                        std::mem::transmute(objc_msgSend as *const ());
                    msg_set_vol(player, sel_set_volume, 0.0f32);

                    let sel_prep = sel_registerName(b"prepareToPlay\0".as_ptr() as *const c_char);
                    let msg_bool: unsafe extern "C" fn(*mut c_void, *mut c_void) -> bool =
                        std::mem::transmute(objc_msgSend as *const ());
                    let _ = msg_bool(player, sel_prep);

                    let sel_play = sel_registerName(b"play\0".as_ptr() as *const c_char);
                    let play_ok = msg_bool(player, sel_play);

                    let old_player = AUDIO_PLAYER.swap(player, Ordering::SeqCst);
                    if !old_player.is_null() {
                        let sel_stop = sel_registerName(b"stop\0".as_ptr() as *const c_char);
                        let sel_rel = sel_registerName(b"release\0".as_ptr() as *const c_char);
                        let _ = msg_no_args(old_player, sel_stop);
                        let _ = msg_no_args(old_player, sel_rel);
                    }

                    #[cfg(debug_assertions)]
                    eprintln!("[iOS-BG] Silent AVAudioPlayer started (playing={play_ok})");
                }
            }
        }
    }

    pub fn stop() {
        if !IS_ACTIVE.swap(false, Ordering::SeqCst) {
            return;
        }

        #[cfg(debug_assertions)]
        eprintln!("[iOS-BG] Deactivating background keep-alive helper for Grindr WebSocket...");

        unsafe {
            // 1. Stop and release audio player
            let player = AUDIO_PLAYER.swap(std::ptr::null_mut(), Ordering::SeqCst);
            if !player.is_null() {
                let sel_stop = sel_registerName(b"stop\0".as_ptr() as *const c_char);
                let sel_rel = sel_registerName(b"release\0".as_ptr() as *const c_char);
                let msg_no_args: unsafe extern "C" fn(*mut c_void, *mut c_void) -> *mut c_void =
                    std::mem::transmute(objc_msgSend as *const ());
                let _ = msg_no_args(player, sel_stop);
                let _ = msg_no_args(player, sel_rel);
            }

            // 2. Deactivate audio session (with notify others)
            let class_audio_session = objc_getClass(b"AVAudioSession\0".as_ptr() as *const c_char);
            if !class_audio_session.is_null() {
                let sel_shared_instance = sel_registerName(b"sharedInstance\0".as_ptr() as *const c_char);
                let msg_no_args: unsafe extern "C" fn(*mut c_void, *mut c_void) -> *mut c_void =
                    std::mem::transmute(objc_msgSend as *const ());
                let session = msg_no_args(class_audio_session, sel_shared_instance);
                if !session.is_null() {
                    let sel_deact = sel_registerName(b"setActive:withOptions:error:\0".as_ptr() as *const c_char);
                    // AVAudioSessionSetActiveOptionNotifyOthersOnDeactivation = 1
                    let mut err: *mut c_void = std::ptr::null_mut();
                    let msg_deact: unsafe extern "C" fn(*mut c_void, *mut c_void, bool, usize, *mut *mut c_void) -> bool =
                        std::mem::transmute(objc_msgSend as *const ());
                    msg_deact(session, sel_deact, false, 1, &mut err);
                }
            }

            // 3. End UIApplication background task
            let task_id = BG_TASK_ID.swap(usize::MAX, Ordering::SeqCst);
            if task_id != usize::MAX {
                let class_ui_app = objc_getClass(b"UIApplication\0".as_ptr() as *const c_char);
                if !class_ui_app.is_null() {
                    let sel_shared_app = sel_registerName(b"sharedApplication\0".as_ptr() as *const c_char);
                    let sel_end_bg = sel_registerName(b"endBackgroundTask:\0".as_ptr() as *const c_char);
                    let msg_no_args: unsafe extern "C" fn(*mut c_void, *mut c_void) -> *mut c_void =
                        std::mem::transmute(objc_msgSend as *const ());
                    let app = msg_no_args(class_ui_app, sel_shared_app);
                    if !app.is_null() {
                        let msg_end: unsafe extern "C" fn(*mut c_void, *mut c_void, usize) =
                            std::mem::transmute(objc_msgSend as *const ());
                        msg_end(app, sel_end_bg, task_id);
                        #[cfg(debug_assertions)]
                        eprintln!("[iOS-BG] Ended UIApplication background task id: {task_id}");
                    }
                }
            }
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
