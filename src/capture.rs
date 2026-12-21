//! A temporary Windows shortcut recorder. Installed only while an Orbit
//! shortcut field has focus. Never handle keys for another foreground window.
use crate::Msg;
use serde_json::json;
use std::{
    cell::RefCell,
    ptr::null_mut,
    time::{Duration, Instant},
};
use tao::event_loop::EventLoopProxy;
use windows_sys::Win32::UI::WindowsAndMessaging::*;

#[derive(Default)]
struct Chord {
    down: Vec<u32>, // physical VKs, including distinct left and right modifiers
    result: Option<String>,
}
enum Change {
    Preview(String),
    Done(String),
    Cancel,
    Ignore,
    Pass,
}
fn modifier(k: u32) -> bool {
    matches!(k,16..=18|91|92|160..=165)
}
fn label(k: u32) -> String {
    match k {
        16 | 160 | 161 => "Shift".into(),
        17 | 162 | 163 => "Ctrl".into(),
        18 | 164 | 165 => "Alt".into(),
        91 | 92 => "Win".into(),
        48..=57 | 65..=90 => (k as u8 as char).to_string(),
        112..=135 => format!("F{}", k - 111),
        96..=105 => format!("Num{}", k - 96),
        _ => match k {
            8 => "Backspace",
            9 => "Tab",
            13 => "Enter",
            19 => "Pause",
            20 => "CapsLock",
            27 => "Esc",
            32 => "Space",
            33 => "PageUp",
            34 => "PageDown",
            35 => "End",
            36 => "Home",
            37 => "Left",
            38 => "Up",
            39 => "Right",
            40 => "Down",
            44 => "PrintScreen",
            45 => "Insert",
            46 => "Delete",
            93 => "Menu",
            106 => "Multiply",
            107 => "Add",
            109 => "Subtract",
            110 => "Decimal",
            111 => "Divide",
            144 => "NumLock",
            145 => "ScrollLock",
            173 => "Mute",
            174 => "Volume down",
            175 => "Volume up",
            176 => "Next track",
            177 => "Previous track",
            178 => "Stop",
            179 => "Play / pause",
            186 => ";",
            187 => "Plus",
            188 => ",",
            189 => "Minus",
            190 => ".",
            191 => "/",
            192 => "\u{60}",
            219 => "[",
            220 => "\\",
            221 => "]",
            222 => "'",
            _ => return format!("VK{k}"),
        }
        .to_string(),
    }
}
impl Chord {
    fn update(&mut self, k: u32, down: bool) -> Change {
        if down {
            if self.down.contains(&k) {
                return Change::Ignore;
            }
            if self.result.is_some() {
                return Change::Ignore;
            }
            if k == 27 && self.down.is_empty() {
                return Change::Cancel;
            }
            self.down.push(k);
        } else {
            if !self.down.contains(&k) {
                return Change::Pass;
            }
            self.down.retain(|v| *v != k);
            if let Some(value) = &self.result {
                return if self.down.is_empty() {
                    Change::Done(value.clone())
                } else {
                    Change::Ignore
                };
            }
        }
        let mut names = vec![];
        for &key in &self.down {
            let name = label(key);
            if !names.contains(&name) {
                names.push(name)
            }
        }
        let text = names.join(" + ");
        if down && !modifier(k) {
            self.result = Some(text.clone());
            Change::Preview(text)
        } else if names.is_empty() {
            Change::Preview("Press shortcut…".into())
        } else {
            Change::Preview(format!("{text} + …"))
        }
    }
}
struct Recorder {
    hook: HHOOK,
    hwnd: isize,
    id: u64,
    tx: EventLoopProxy<Msg>,
    chord: Chord,
    deadline: Instant,
}
impl Drop for Recorder {
    fn drop(&mut self) {
        unsafe {
            UnhookWindowsHookEx(self.hook);
        }
    }
}
thread_local! {static ACTIVE:RefCell<Option<Recorder>>=const{RefCell::new(None)};}

use std::sync::atomic::{AtomicU64, Ordering};
static SESSION: AtomicU64 = AtomicU64::new(0);
pub fn busy() -> bool {
    SESSION.load(Ordering::Acquire) != 0
}
pub fn stop(id: Option<u64>) {
    if let Some(id) = id {
        let _ = SESSION.compare_exchange(id, 0, Ordering::AcqRel, Ordering::Relaxed);
    } else {
        SESSION.store(0, Ordering::Release)
    }
}
pub fn start(hwnd: isize, id: u64, tx: EventLoopProxy<Msg>) -> Result<(), String> {
    stop(None);
    if id == 0 || unsafe { GetForegroundWindow() } as isize != hwnd {
        return Err("Click the shortcut field again to record.".into());
    }
    SESSION.store(id, Ordering::Release);
    let (send, recv) = std::sync::mpsc::channel();
    std::thread::spawn(move || unsafe {
        let mut m = MSG::default();
        PeekMessageW(&mut m, null_mut(), 0, 0, PM_NOREMOVE);
        let hook = SetWindowsHookExW(WH_KEYBOARD_LL, Some(key), null_mut(), 0);
        if hook.is_null() {
            stop(Some(id));
            let _ = send.send(Err(std::io::Error::last_os_error().to_string()));
            return;
        }
        let deadline = Instant::now() + Duration::from_secs(20);
        ACTIVE.with(|c| {
            *c.borrow_mut() = Some(Recorder {
                hook,
                hwnd,
                id,
                tx: tx.clone(),
                chord: Chord::default(),
                deadline,
            })
        });
        let timer = SetTimer(null_mut(), 0, 60, None);
        let _ = send.send(Ok(()));
        while timer != 0
            && SESSION.load(Ordering::Acquire) == id
            && Instant::now() < deadline
            && GetForegroundWindow() as isize == hwnd
        {
            if GetMessageW(&mut m, null_mut(), 0, 0) <= 0 {
                break;
            }
            if m.message != WM_TIMER {
                DispatchMessageW(&m);
            }
        }
        if timer != 0 {
            KillTimer(null_mut(), timer);
        }
        stop(Some(id));
        if ACTIVE.with(|c| c.borrow_mut().take()).is_some() {
            let _ = tx.send_event(Msg::Notify(json!({"capture":id,"cancel":true})));
        }
    });
    recv.recv_timeout(Duration::from_secs(1))
        .unwrap_or_else(|_| {
            stop(Some(id));
            Err("Could not start recording".into())
        })
}
unsafe extern "system" fn key(code: i32, w: usize, l: isize) -> isize {
    if code >= 0
        && l != 0
        && ACTIVE.with(|c| {
            let Ok(mut slot) = c.try_borrow_mut() else {
                return false;
            };
            let Some(r) = slot.as_mut() else { return false };
            if SESSION.load(Ordering::Acquire) != r.id
                || GetForegroundWindow() as isize != r.hwnd
                || Instant::now() > r.deadline
            {
                let _ =
                    r.tx.send_event(Msg::Notify(json!({"capture":r.id,"cancel":true})));
                slot.take();
                return false;
            }
            let down = matches!(w as u32, WM_KEYDOWN | WM_SYSKEYDOWN);
            let vk = (*(l as *const KBDLLHOOKSTRUCT)).vkCode;
            let (msg, done) = match r.chord.update(vk, down) {
                Change::Pass => return false,
                Change::Ignore => return true,
                Change::Preview(text) => (json!({"capture":r.id,"preview":text}), false),
                Change::Done(text) => (json!({"capture":r.id,"value":text}), true),
                Change::Cancel => (json!({"capture":r.id,"cancel":true}), true),
            };
            let _ = r.tx.send_event(Msg::Notify(msg));
            if done {
                stop(Some(r.id));
                PostQuitMessage(0);
                slot.take();
            }
            true
        })
    {
        return 1;
    }
    CallNextHookEx(null_mut(), code, w, l)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn win_shift_s() {
        let mut c = Chord::default();
        for (k, v) in [
            (91, "Win + …"),
            (160, "Win + Shift + …"),
            (83, "Win + Shift + S"),
        ] {
            assert!(matches!(c.update(k,true),Change::Preview(s) if s==v))
        }
        assert!(matches!(c.update(83, true), Change::Ignore));
        for k in [91, 83] {
            assert!(matches!(c.update(k, false), Change::Ignore))
        }
        assert!(matches!(c.update(160,false),Change::Done(s) if s=="Win + Shift + S"));
    }
    #[test]
    fn released_modifiers() {
        let mut c = Chord::default();
        c.update(162, true);
        c.update(163, true);
        assert!(matches!(c.update(162,false),Change::Preview(v) if v=="Ctrl + …"));
        assert!(matches!(c.update(163,false),Change::Preview(v) if v=="Press shortcut…"));
        assert!(matches!(c.update(27, true), Change::Cancel));
    }
    #[test]
    fn playback() {
        for k in 1..=254 {
            let key = label(k);
            let code = crate::actions::vk(&key).unwrap();
            if !modifier(k) {
                assert_eq!(code as u32, k, "{key}")
            }
        }
    }
}
