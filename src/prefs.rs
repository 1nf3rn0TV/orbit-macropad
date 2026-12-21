use serde::{Deserialize, Serialize};
use std::path::Path;
use windows_registry::CURRENT_USER;
use windows_sys::Win32::UI::Shell::{IsUserAnAdmin, ShellExecuteW};
const RUN: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";
const ENTRY: &str = "OrbitMacropad";
#[derive(Serialize, Deserialize, Clone)]
#[serde(default)]
pub struct Prefs {
    pub lang: String,
    pub ask: bool,
    pub admin_hint: bool,
    pub motion: bool,
}
impl Default for Prefs {
    fn default() -> Self {
        Self {
            lang: "en".into(),
            ask: true,
            admin_hint: true,
            motion: true,
        }
    }
}
pub fn load(root: &Path) -> Prefs {
    std::fs::read(root.join("settings.json"))
        .ok()
        .and_then(|b| serde_json::from_slice(&b).ok())
        .unwrap_or_default()
}
pub fn elevated() -> bool {
    unsafe { IsUserAnAdmin() != 0 }
}
fn command() -> Result<String, String> {
    let path = std::env::current_exe().map_err(|e| e.to_string())?;
    Ok(format!("\"{}\" --minimized", path.display()))
}
pub fn startup() -> bool {
    let current = CURRENT_USER
        .open(RUN)
        .and_then(|k| k.get_string(ENTRY))
        .ok();
    current.is_some() && current == command().ok()
}
pub fn update(root: &Path, p: &Prefs, boot: Option<bool>) -> Result<(), String> {
    if !matches!(p.lang.as_str(), "en" | "fr") {
        return Err("Invalid language".into());
    }
    if let Some(on) = boot {
        let key = CURRENT_USER.create(RUN).map_err(|e| e.to_string())?;
        if on {
            key.set_string(ENTRY, command()?)
                .map_err(|e| e.to_string())?
        } else if key.get_string(ENTRY).is_ok() {
            key.remove_value(ENTRY).map_err(|e| e.to_string())?
        }
    }
    let tmp = root.join("settings.tmp");
    std::fs::write(&tmp, serde_json::to_vec_pretty(p).unwrap())
        .and_then(|_| std::fs::rename(tmp, root.join("settings.json")))
        .map_err(|e| e.to_string())
}
pub fn restart(hwnd: isize) -> Result<(), String> {
    use std::os::windows::ffi::OsStrExt;
    if elevated() {
        return Err("Orbit is already elevated".into());
    }
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let file = exe.as_os_str().encode_wide().chain([0]).collect::<Vec<_>>();
    let verb = "runas\0".encode_utf16().collect::<Vec<_>>();
    let args = "--restart-admin\0".encode_utf16().collect::<Vec<_>>();
    let ret = unsafe {
        ShellExecuteW(
            hwnd as _,
            verb.as_ptr(),
            file.as_ptr(),
            args.as_ptr(),
            std::ptr::null(),
            1,
        )
    };
    if ret as isize <= 32 {
        Err("Administrator restart cancelled".into())
    } else {
        Ok(())
    }
}
#[test]
fn startup_is_standard() {
    let cmd = command().unwrap();
    assert!(cmd.starts_with('"') && cmd.ends_with("\" --minimized"));
    assert!(!cmd.contains("restart-admin"))
}
