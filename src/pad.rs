use std::{
    mem::{size_of, zeroed},
    ptr::null_mut,
};
use windows_sys::Win32::{
    Devices::HumanInterfaceDevice::*, Foundation::*, Storage::FileSystem::*, UI::Input::*,
};
pub fn path(handle: HANDLE) -> Option<Vec<u16>> {
    unsafe {
        let mut buf = vec![0u16; 1024];
        let mut len = 1024;
        let n = GetRawInputDeviceInfoW(handle, RIDI_DEVICENAME, buf.as_mut_ptr().cast(), &mut len);
        if n >= 1024
            || !String::from_utf16_lossy(&buf[..n as usize])
                .to_ascii_lowercase()
                .contains("vid_1189&pid_8890")
        {
            return None;
        }
        Some(buf)
    }
}
pub fn devices() -> Vec<(Vec<u16>, u16, u16, u16, String)> {
    unsafe {
        let mut count = 0;
        let size = size_of::<RAWINPUTDEVICELIST>() as u32;
        if GetRawInputDeviceList(null_mut(), &mut count, size) == u32::MAX {
            return vec![];
        }
        count = count.saturating_add(8);
        let mut list: Vec<RAWINPUTDEVICELIST> = vec![zeroed(); count as usize];
        let n = GetRawInputDeviceList(
            list.as_mut_ptr(),
            &mut count,
            size_of::<RAWINPUTDEVICELIST>() as u32,
        );
        if n as usize > list.len() {
            return vec![];
        }
        list.iter()
            .take(n as usize)
            .filter_map(|e| {
                let p = path(e.hDevice)?;
                let h = CreateFileW(p.as_ptr(), 0, 3, null_mut(), OPEN_EXISTING, 0, null_mut());
                if h == INVALID_HANDLE_VALUE {
                    return None;
                }
                let mut data = 0;
                let mut c: HIDP_CAPS = zeroed();
                let mut name = [0u16; 128];
                HidD_GetProductString(h, name.as_mut_ptr().cast(), 256);
                if HidD_GetPreparsedData(h, &mut data) {
                    HidP_GetCaps(data, &mut c);
                    if c.UsagePage == 0xff00 {
                        let mut v: [HIDP_VALUE_CAPS; 32] = zeroed();
                        let mut n = 32;
                        if HidP_GetValueCaps(HidP_Output, v.as_mut_ptr(), &mut n, data) < 0
                            || n != 1
                            || v[0].ReportID != 3
                            || v[0].ReportCount != 64
                            || v[0].BitSize != 8
                        {
                            c.OutputReportByteLength = 0;
                        }
                    }
                    HidD_FreePreparsedData(data);
                }
                CloseHandle(h);
                Some((
                    p,
                    c.UsagePage,
                    c.Usage,
                    c.OutputReportByteLength,
                    String::from_utf16_lossy(&name)
                        .trim_matches('\0')
                        .to_owned(),
                ))
            })
            .collect()
    }
}

pub fn targets() -> Vec<Vec<u16>> {
    devices()
        .into_iter()
        .filter(|(p, page, u, len, _)| {
            *page == 0xff00
                && *u == 1
                && *len == 65
                && String::from_utf16_lossy(p)
                    .to_ascii_lowercase()
                    .contains("&mi_01#")
        })
        .map(|d| d.0)
        .collect()
}
pub fn packets(mode: Option<u8>, alt: bool) -> Vec<[u8; 65]> {
    let mut result = vec![];
    let mut push = |b: &[u8]| {
        let mut buf = [0; 65];
        buf[0] = 3;
        buf[1..=b.len()].copy_from_slice(b);
        result.push(buf)
    };

    // Some 8890 firmware versions encode layer 1 in the high nibble.
    if alt {
        if let Some(m) = mode {
            push(&[0xa1, 1]);
            push(&[0xb0, 0x18, m]);
            push(&[0xaa, 0xa1]);
        } else {
            for (i, key) in [1, 2, 3, 13, 14, 15].into_iter().enumerate() {
                push(&[0xfe, 1, 1, 1]);
                push(&[key, 0x11, 1, 0, 0, 0]);
                push(&[key, 0x11, 1, 1, 0, 104 + i as u8]);
                push(&[0xaa, 0xaa]);
            }
        }
        return result;
    }
    push(&[0xa1, 1]);
    if let Some(m) = mode {
        push(&[0xb0, 8, m]);
    } else {
        for (index, slot) in [1, 2, 3, 13, 14, 15].into_iter().enumerate() {
            push(&[slot, 1, 1, 0, 0, 0]);
            push(&[slot, 1, 1, 1, 0, 104 + index as u8]);
        }
    }
    push(&[0xaa, 0xaa]);
    result
}
pub fn program(mode: Option<u8>, alt: bool) -> Result<(), String> {
    use std::{
        io::Write,
        os::windows::{ffi::OsStringExt, fs::OpenOptionsExt},
    };
    if mode.is_some_and(|m| m > 2) {
        return Err("Unknown lighting mode".into());
    }
    let d = targets();
    let [p] = d.as_slice() else {
        return Err("Connect exactly one compatible pad".into());
    };
    let name = std::ffi::OsString::from_wide(&p[..p.iter().position(|v| *v == 0).unwrap()]);
    let mut file = std::fs::OpenOptions::new()
        .write(true)
        .share_mode(3)
        .open(name)
        .map_err(|e| e.to_string())?;
    for packet in packets(mode, alt) {
        if file.write(&packet).map_err(|e| e.to_string())? != 65 {
            return Err("Incomplete USB write".into());
        }
        std::thread::sleep(std::time::Duration::from_millis(if packet[1] == 0xaa {
            50
        } else {
            18
        }));
    }
    Ok(())
}

pub fn input(param: isize) -> Option<(usize, bool)> {
    unsafe {
        let mut r = RAWINPUT::default();
        let mut size = size_of::<RAWINPUT>() as u32;
        if GetRawInputData(
            param as _,
            RID_INPUT,
            (&mut r as *mut RAWINPUT).cast(),
            &mut size,
            size_of::<RAWINPUTHEADER>() as u32,
        ) == u32::MAX
            || r.header.dwType != RIM_TYPEKEYBOARD
        {
            return None;
        }
        let k = r.data.keyboard;
        if !(124..=129).contains(&k.VKey) {
            return None;
        }
        path(r.header.hDevice)?;
        Some(((k.VKey - 124) as usize, k.Flags & 1 == 0))
    }
}
#[test]
fn report_layout() {
    let p = packets(None, false);
    assert_eq!(p.len(), 14);
    assert_eq!(&p[0][..3], &[3, 161, 1]);
    for (i, s) in [1, 2, 3, 13, 14, 15].into_iter().enumerate() {
        assert_eq!(&p[2 * i + 2][..7], &[3, s, 1, 1, 1, 0, i as u8 + 104]);
    }
    assert_eq!(&p[13][..3], &[3, 170, 170]);
    assert_eq!(&packets(Some(2), false)[1][..4], &[3, 176, 8, 2]);
}

#[test]
fn alternate_reports() {
    let p = packets(None, true);
    assert_eq!(p.len(), 24);
    assert_eq!(&p[0][..5], &[3, 254, 1, 1, 1]);
    assert_eq!(&p[22][..7], &[3, 15, 17, 1, 1, 0, 109]);
    assert_eq!(&packets(Some(1), true)[2][..3], &[3, 170, 161]);
}
