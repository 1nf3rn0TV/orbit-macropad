use serde::{Deserialize, Serialize};
use std::{
    os::windows::process::CommandExt, process::Command, ptr::null_mut, thread, time::Duration,
};
use windows_sys::Win32::UI::{
    Controls::Dialogs::*, Input::KeyboardAndMouse::*, Shell::ShellExecuteW,
};
#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Step {
    pub kind: String,
    pub value: String,
}
pub type Sequence = Vec<Step>;
pub(crate) fn vk(key: &str) -> Result<u16, String> {
    let key = key.trim().to_ascii_uppercase();
    if key.len() == 1 && key.as_bytes()[0].is_ascii_alphanumeric() {
        return Ok(key.as_bytes()[0] as u16);
    }
    if let Some(n) = key
        .strip_prefix('F')
        .and_then(|v| v.parse::<u16>().ok())
        .filter(|v| (1..=24).contains(v))
    {
        return Ok(111 + n);
    }

    if let Some(n) = key
        .strip_prefix("NUM")
        .and_then(|v| v.parse::<u16>().ok())
        .filter(|v| *v <= 9)
    {
        return Ok(n + 96);
    }
    if let Some(n) = key
        .strip_prefix("VK")
        .and_then(|v| v.parse::<u16>().ok())
        .filter(|v| (1..=254).contains(v))
    {
        return Ok(n);
    }
    Ok(match key.as_str() {
        "MOUSE 1" => 256,
        "MOUSE 2" => 257,
        "MOUSE 3" => 258,
        "MOUSE 4" => 259,
        "MOUSE 5" => 260,
        "WHEEL UP" => 261,
        "WHEEL DOWN" => 262,
        "WHEEL LEFT" => 263,
        "WHEEL RIGHT" => 264,
        "MENU" => 93,
        "PAUSE" => 19,
        "CAPSLOCK" => 20,
        "MULTIPLY" => 106,
        "ADD" => 107,
        "SUBTRACT" => 109,
        "DECIMAL" => 110,
        "DIVIDE" => 111,
        "NUMLOCK" => 144,
        "SCROLLLOCK" => 145,
        "CTRL" | "CONTROL" => 17,
        "ALT" => 18,
        "SHIFT" => 16,
        "WIN" | "META" => 91,
        "TAB" => 9,
        "ENTER" | "RETURN" => 13,
        "SPACE" => 32,
        "ESC" | "ESCAPE" => 27,
        "BACKSPACE" => 8,
        "LEFT" => 37,
        "UP" => 38,
        "RIGHT" => 39,
        "DOWN" => 40,
        "DELETE" | "DEL" => 46,
        "INSERT" => 45,
        "HOME" => 36,
        "END" => 35,
        "PAGEUP" => 33,
        "PAGEDOWN" => 34,
        "PRINTSCREEN" | "PRTSC" => 44,
        "VOLUME UP" => 175,
        "VOLUME DOWN" => 174,
        "MUTE" => 173,
        "NEXT TRACK" => 176,
        "PREVIOUS TRACK" => 177,
        "PLAY / PAUSE" => 179,
        "STOP" => 178,
        "PLUS" | "=" => 187,
        "MINUS" | "-" => 189,
        "," => 188,
        "." => 190,
        "/" => 191,
        "[" => 219,
        "]" => 221,
        "\\" => 220,
        ";" => 186,
        "'" => 222,
        "\u{60}" => 192,
        _ => return Err(format!("Unknown key “{key}”")),
    })
}
fn chord(value: &str) -> Result<Vec<u16>, String> {
    let keys = value.split('+').map(vk).collect::<Result<Vec<_>, _>>()?;
    if keys.len() > 10 {
        return Err("Use up to 10 keys per step".into());
    }
    Ok(keys)
}
impl Step {
    pub fn validate(&self) -> Result<(), String> {
        let v = self.value.trim();
        match self.kind.as_str() {
            "hotkey" | "media" => {
                chord(v)?;
            }
            "url"
                if (v.starts_with("https://") || v.starts_with("http://"))
                    && v.split_once("://").unwrap().1.len() > 0
                    && !v.chars().any(char::is_whitespace) => {}
            "delay" if v.parse::<u64>().is_ok_and(|n| n <= 60000) => {}
            "text" if !self.value.is_empty() && self.value.len() <= 32768 => {}
            "program" | "cmd" if !v.is_empty() => {}
            "snip" | "screen" | "profile" => {}
            _ => return Err(format!("Check the {} step", self.kind)),
        }
        Ok(())
    }
}
fn event(vk: u16, scan: u16, flags: u32) -> INPUT {
    INPUT {
        r#type: INPUT_KEYBOARD,
        Anonymous: INPUT_0 {
            ki: KEYBDINPUT {
                wVk: vk,
                wScan: scan,
                dwFlags: flags,
                ..Default::default()
            },
        },
    }
}
fn send(events: &[INPUT]) -> Result<(), String> {
    let sent = unsafe {
        SendInput(
            events.len() as _,
            events.as_ptr(),
            std::mem::size_of::<INPUT>() as _,
        )
    } as usize;
    if sent != events.len() {
        return Err("Windows blocked input. Check the target window’s permissions.".into());
    }
    Ok(())
}

fn sequence(v: &str) -> Result<Vec<INPUT>, String> {
    let keys = chord(v)?;
    let mut events = vec![];
    let mut release = vec![];
    for key in keys {
        if key < 256 {
            let flags = if matches!(key,33..=40|44..=46|91|93|111|144|173..=179) {
                KEYEVENTF_EXTENDEDKEY
            } else {
                0
            };
            events.push(event(key, 0, flags));
            release.push(event(key, 0, flags | KEYEVENTF_KEYUP));
        } else {
            let (down, up, data) = match key {
                256 => (MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP, 0),
                257 => (MOUSEEVENTF_RIGHTDOWN, MOUSEEVENTF_RIGHTUP, 0),
                258 => (MOUSEEVENTF_MIDDLEDOWN, MOUSEEVENTF_MIDDLEUP, 0),
                259 | 260 => (MOUSEEVENTF_XDOWN, MOUSEEVENTF_XUP, (key - 258) as i32),
                261 => (MOUSEEVENTF_WHEEL, 0, 120),
                262 => (MOUSEEVENTF_WHEEL, 0, -120),
                263 => (MOUSEEVENTF_HWHEEL, 0, -120),
                264 => (MOUSEEVENTF_HWHEEL, 0, 120),
                _ => return Err("Unknown mouse button".into()),
            };
            let mouse = |dw_flags| INPUT {
                r#type: INPUT_MOUSE,
                Anonymous: INPUT_0 {
                    mi: MOUSEINPUT {
                        dwFlags: dw_flags,
                        mouseData: data as u32,
                        ..Default::default()
                    },
                },
            };
            events.push(mouse(down));
            if up != 0 {
                release.push(mouse(up))
            }
        }
    }
    events.extend(release.into_iter().rev());
    Ok(events)
}
fn shortcut(v: &str) -> Result<(), String> {
    send(&sequence(v)?)
}
#[test]
fn mouse_chords() {
    let e = sequence("Ctrl + Mouse 4 + Wheel down").unwrap();
    assert_eq!(e.len(), 5);
    unsafe {
        assert_eq!(e[0].Anonymous.ki.wVk, 17);
        assert_eq!(e[1].Anonymous.mi.dwFlags, MOUSEEVENTF_XDOWN);
        assert_eq!(e[2].Anonymous.mi.mouseData as i32, -120);
        assert_eq!(e[3].Anonymous.mi.dwFlags, MOUSEEVENTF_XUP);
        assert_eq!(e[4].Anonymous.ki.dwFlags, KEYEVENTF_KEYUP);
    }
}
pub fn run(
    steps: Sequence,
    mut cycle: impl FnMut(),
    cancel: impl Fn() -> bool,
) -> Result<(), String> {
    for step in steps {
        if cancel() {
            break;
        }
        step.validate()?;
        let v = step.value.trim();
        match step.kind.as_str() {
            "hotkey" | "media" => shortcut(v)?,
            "snip" => shortcut("Win+Shift+S")?,
            "screen" => shortcut("Win+PrintScreen")?,
            "profile" => cycle(),
            "text" => {
                let mut events = vec![];
                for unit in step.value.replace("\r\n", "\n").encode_utf16() {
                    let (k, s, f) = if unit == 10 {
                        (13, 0, 0)
                    } else {
                        (0, unit, KEYEVENTF_UNICODE)
                    };
                    events.push(event(k, s, f));
                    events.push(event(k, s, f | KEYEVENTF_KEYUP));
                }
                for batch in events.chunks(128) {
                    if cancel() {
                        break;
                    }
                    send(batch)?
                }
            }
            "delay" => {
                let mut left = v.parse::<u64>().unwrap();
                while left > 0 && !cancel() {
                    let ms = left.min(40);
                    thread::sleep(Duration::from_millis(ms));
                    left -= ms;
                }
            }
            "url" => unsafe {
                let url = v.encode_utf16().chain([0]).collect::<Vec<_>>();
                if ShellExecuteW(
                    null_mut(),
                    std::ptr::null(),
                    url.as_ptr(),
                    std::ptr::null(),
                    std::ptr::null(),
                    1,
                ) as isize
                    <= 32
                {
                    return Err("Could not open browser".into());
                }
            },
            "program" => {
                Command::new(v.trim_matches('"'))
                    .spawn()
                    .map_err(|e| e.to_string())?;
            }
            "cmd" => {
                Command::new("cmd.exe")
                    .args(["/D", "/S", "/C"])
                    .raw_arg(format!("\"{v}\""))
                    .creation_flags(0x08000000)
                    .spawn()
                    .map_err(|e| e.to_string())?;
            }
            _ => unreachable!(),
        }
    }
    Ok(())
}
pub fn browse(hwnd: isize) -> String {
    unsafe {
        let mut path = [0u16; 32768];
        let filter = "Programs\0*.exe\0All files\0*.*\0\0"
            .encode_utf16()
            .collect::<Vec<_>>();
        let mut of = OPENFILENAMEW {
            lStructSize: std::mem::size_of::<OPENFILENAMEW>() as u32,
            hwndOwner: hwnd as _,
            lpstrFile: path.as_mut_ptr(),
            nMaxFile: path.len() as _,
            lpstrFilter: filter.as_ptr(),
            Flags: OFN_FILEMUSTEXIST | OFN_NOCHANGEDIR,
            ..Default::default()
        };
        if GetOpenFileNameW(&mut of) == 0 {
            return String::new();
        }
        String::from_utf16_lossy(&path[..path.iter().position(|u| *u == 0).unwrap()])
    }
}
#[test]
fn keys() {
    assert_eq!(chord("Ctrl + Shift + A").unwrap(), [17, 16, 65]);
    assert_eq!(chord("F13+F18").unwrap(), [124, 129]);
    assert!(chord("Ctrl+").is_err());
    assert!(chord("F25").is_err());
}
#[test]
fn validation() {
    for (k, v) in [
        ("delay", "60001"),
        ("url", "file:///test"),
        ("cmd", " "),
        ("hotkey", "fake"),
    ] {
        assert!(Step {
            kind: k.into(),
            value: v.into()
        }
        .validate()
        .is_err())
    }
}
