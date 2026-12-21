#![windows_subsystem = "windows"]
mod actions;
mod capture;
mod pad;
mod prefs;
use actions::Sequence;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    fs,
    path::Path,
    sync::{
        atomic::{AtomicUsize, Ordering},
        mpsc, Arc,
    },
    thread,
};
use tao::{
    dpi::LogicalSize,
    event::{Event, WindowEvent},
    event_loop::{ControlFlow, DeviceEventFilter, EventLoopBuilder},
    platform::windows::{EventLoopBuilderExtWindows, WindowExtWindows},
    window::{Icon, WindowBuilder},
};
use windows_sys::Win32::{
    Foundation::{GetLastError, ERROR_ALREADY_EXISTS},
    System::Threading::CreateMutexW,
    UI::WindowsAndMessaging::*,
};
#[derive(Serialize, Deserialize, Clone)]
struct Profile {
    name: String,
    bindings: [Sequence; 6],
    #[serde(default = "default_colors")]
    colors: [[u8; 3]; 3],
}
#[derive(Serialize, Deserialize, Clone)]
struct Config {
    active: usize,
    profiles: Vec<Profile>,
    order: [usize; 6],
    #[serde(default)]
    alt: bool,
    #[serde(default)]
    led_alt: Option<bool>,
}
fn default_colors() -> [[u8; 3]; 3] {
    [[108, 255, 207], [110, 183, 255], [198, 148, 255]]
}
fn decode(v: Value) -> Result<Config, String> {
    let cfg: Config = serde_json::from_value(v).map_err(|e| e.to_string())?;
    let mut order = cfg.order;
    order.sort();
    if order != [0, 1, 2, 3, 4, 5] || cfg.active >= cfg.profiles.len() {
        return Err("Invalid profile or input order".into());
    }
    for p in &cfg.profiles {
        if p.name.trim().is_empty() {
            return Err("Enter a profile name".into());
        }
        for (i, s) in p.bindings.iter().enumerate() {
            for a in s {
                a.validate()
                    .map_err(|e| format!("{} · F{} · {e}", p.name, cfg.order[i] + 13))?
            }
        }
    }
    Ok(cfg)
}
fn save(path: &Path, c: &Config) -> Result<(), String> {
    let tmp = path.with_extension("tmp");
    fs::write(&tmp, serde_json::to_vec_pretty(c).unwrap())
        .and_then(|_| fs::rename(tmp, path))
        .map_err(|e| e.to_string())
}
enum Msg {
    Ipc(Value),
    Key(usize, bool),
    Scan,
    Refresh(usize),
    Notify(Value),
    Next,
}
fn icon() -> Icon {
    let mut pixels = vec![];
    for y in -32..32 {
        for x in -32..32 {
            let r = x * x + y * y;
            let v = if (350..=560).contains(&r)
                || r < 60
                || (x - 16) * (x - 16) + (y + 16) * (y + 16) < 60
            {
                [155, 248, 213, 255]
            } else {
                [14, 17, 20, 255]
            };
            pixels.extend(v)
        }
    }
    Icon::from_rgba(pixels, 64, 64).unwrap()
}
fn main() {
    if std::env::args().any(|a| a == "--restart-admin") && prefs::elevated() {
        thread::sleep(std::time::Duration::from_millis(900));
    }
    let name = "Local\\Orbit.11898890.v1\0"
        .encode_utf16()
        .collect::<Vec<_>>();
    unsafe {
        let _lock = CreateMutexW(std::ptr::null(), 0, name.as_ptr());
        if GetLastError() == ERROR_ALREADY_EXISTS {
            let title = "Orbit · Macropad\0".encode_utf16().collect::<Vec<_>>();
            let h = FindWindowW(std::ptr::null(), title.as_ptr());
            if !h.is_null() {
                ShowWindow(h, SW_RESTORE);
                SetForegroundWindow(h);
            }
            return;
        }
    }
    let root = std::path::PathBuf::from(std::env::var_os("LOCALAPPDATA").unwrap()).join("OrbitPad");
    let _ = fs::create_dir_all(&root);
    let mut settings = prefs::load(&root);
    let file = root.join("profiles.json");
    let loaded = fs::read(&file)
        .ok()
        .and_then(|b| serde_json::from_slice(&b).ok())
        .and_then(|v| decode(v).ok());
    let broken = file.exists() && loaded.is_none();
    let mut cfg = loaded.unwrap_or_else(|| {
        decode(serde_json::from_str(include_str!("default.json")).unwrap()).unwrap()
    });
    let mut builder = EventLoopBuilder::<Msg>::with_user_event();
    let channel =
        std::rc::Rc::new(std::cell::OnceCell::<tao::event_loop::EventLoopProxy<Msg>>::new());
    let hook = channel.clone();
    builder.with_msg_hook(move |m| {
        let m = unsafe { &*(m as *const MSG) };
        if let Some(tx) = hook.get() {
            match m.message {
                WM_INPUT => {
                    if let Some((i, down)) = pad::input(m.lParam) {
                        let _ = tx.send_event(Msg::Key(i, down));
                    }
                }
                WM_INPUT_DEVICE_CHANGE => {
                    let _ = tx.send_event(Msg::Scan);
                }
                _ => {}
            }
        }
        false
    });
    let el = builder.build();
    let _ = channel.set(el.create_proxy());
    el.set_device_event_filter(DeviceEventFilter::Always);
    let window = WindowBuilder::new()
        .with_title("Orbit · Macropad")
        .with_decorations(false)
        .with_window_icon(Some(icon()))
        .with_inner_size(LogicalSize::new(1220., 750.))
        .with_min_inner_size(LogicalSize::new(950., 580.))
        .build(&el)
        .unwrap();

    // Subscribe only to keyboard reports. Mouse traffic should never wake the worker.
    unsafe {
        use windows_sys::Win32::UI::Input::*;
        let raw = RAWINPUTDEVICE {
            usUsagePage: 1,
            usUsage: 6,
            dwFlags: RIDEV_INPUTSINK | RIDEV_DEVNOTIFY,
            hwndTarget: window.hwnd() as _,
        };
        assert_ne!(
            RegisterRawInputDevices(&raw, 1, std::mem::size_of_val(&raw) as u32),
            0
        );
    }
    let proxy = el.create_proxy();
    let html = include_str!("ui.html")
        .replace("/*MODEL*/", include_str!("model.js"))
        .replace("/*UI*/", include_str!("ui.js"))
        .replace("/*LIGHTS*/", include_str!("lighting.js"))
        .replace("/*PREFS*/", include_str!("prefs.js"))
        .replace("/*FR*/", include_str!("fr.js"))
        .replace("/*KEYBOARD*/", include_str!("keyboard.js"))
        .replace("/*STYLE*/", include_str!("style.css"))
        .replace("FONT_DATA", include_str!("font.b64"))
        .replace("FONT_LICENSE", include_str!("OFL.txt"));

    if wry::webview_version().is_err() {
        let text="Orbit needs Microsoft Edge WebView2 Runtime. Open the Microsoft download page? Install Evergreen Runtime and launch Orbit again.\0".encode_utf16().collect::<Vec<_>>();
        let title = "Orbit · WebView2 required\0"
            .encode_utf16()
            .collect::<Vec<_>>();
        unsafe {
            if MessageBoxW(
                window.hwnd() as _,
                text.as_ptr(),
                title.as_ptr(),
                MB_YESNO | MB_ICONINFORMATION,
            ) == IDYES
            {
                let url = "https://developer.microsoft.com/microsoft-edge/webview2/\0"
                    .encode_utf16()
                    .collect::<Vec<_>>();
                windows_sys::Win32::UI::Shell::ShellExecuteW(
                    std::ptr::null_mut(),
                    std::ptr::null(),
                    url.as_ptr(),
                    std::ptr::null(),
                    std::ptr::null(),
                    1,
                );
            }
        }
        return;
    }
    let mut context = wry::WebContext::new(Some(root.join("WebView")));
    let first = std::cell::Cell::new(true);
    let view = wry::WebViewBuilder::new_with_web_context(&mut context)
        .with_background_color((14, 16, 19, 255))
        .with_html(html)
        .with_navigation_handler(move |s| {
            first.replace(false) && (s.starts_with("data:text/html") || s == "about:blank")
        })
        .with_new_window_req_handler(|_, _| wry::NewWindowResponse::Deny)
        .with_drag_drop_handler(|_| true)
        .with_devtools(false)
        .with_ipc_handler(move |req| {
            if let Ok(v) = serde_json::from_str(req.body()) {
                let _ = proxy.send_event(Msg::Ipc(v));
            }
        })
        .build(&window)
        .unwrap();
    let tx = el.create_proxy();
    let worker = tx.clone();
    let generation = Arc::new(AtomicUsize::new(0));
    let counter = generation.clone();
    let cancel = generation.clone();
    let (queue, rx) = mpsc::sync_channel::<(usize, Sequence)>(24);
    thread::spawn(move || {
        while let Ok((id, seq)) = rx.recv() {
            if let Err(e) = actions::run(
                seq,
                || {
                    let _ = worker.send_event(Msg::Next);
                },
                || counter.load(Ordering::Relaxed) != id,
            ) {
                let _ = worker.send_event(Msg::Notify(json!({"error":e})));
            }
        }
    });
    let send = move |v: Value| {
        let _ = view.evaluate_script(&format!("window.receive?.({v})"));
    };
    let enqueue = move |seq: Sequence| {
        if queue
            .try_send((generation.load(Ordering::Relaxed), seq))
            .is_err()
        {
            let _ = tx.send_event(Msg::Notify(json!({"error":"Action queue full"})));
        }
    };
    let mut held = [false; 6];
    let mut paused = false;
    let mut writing = false;
    let mut ready = false;
    if std::env::args().any(|v| v == "--minimized") {
        window.set_minimized(true);
    }
    let mut count = pad::targets().len();
    let relay = el.create_proxy();
    // Vendor and keyboard collections may arrive in either order. Also check
    // after a delayed enumeration, resume or missed device notification.
    let watch = relay.clone();
    thread::spawn(move || loop {
        thread::sleep(std::time::Duration::from_secs(2));
        if watch
            .send_event(Msg::Refresh(pad::targets().len()))
            .is_err()
        {
            break;
        }
    });
    el.run(move |event, _, flow| {
        *flow = ControlFlow::Wait;
        match event {
            Event::WindowEvent {
                event: WindowEvent::CloseRequested,
                ..
            } => {
                capture::stop(None);
                if ready {
                    send(json!({"close":true}))
                } else {
                    *flow = ControlFlow::Exit
                }
            }
            Event::UserEvent(msg) => match msg {
                Msg::Scan => {
                    let _ = relay.send_event(Msg::Refresh(pad::targets().len()));
                }
                Msg::Refresh(n) => {

                    if count != n {
                        count = n;
                        held.fill(false);
                        if count != 1 {
                            capture::stop(None);
                            cancel.fetch_add(1, Ordering::Relaxed);
                        }
                        send(json!({"count":count}));
                    }
                }
                Msg::Key(k, down) => {
                    let new = down && !held[k];
                    held[k] = down;
                    if new && count == 1 && !writing && !capture::busy() {
                        let i = cfg.order.iter().position(|v| *v == k).unwrap();
                        send(json!({"hit":i,"raw":k}));
                        if !paused {
                            enqueue(cfg.profiles[cfg.active].bindings[i].clone())
                        }
                    }
                }
                Msg::Next => {
                    if !paused {
                        cfg.active = (cfg.active + 1) % cfg.profiles.len();
                        send(json!({"active":cfg.active}));
                    }
                }
                Msg::Notify(v) => {
                    if v.get("usb").is_some() {
                        writing = false;
                    }
                    send(v)
                }
                Msg::Ipc(v) => {
                    let op = v["op"].as_str().unwrap_or("");
                    let data = &v["data"];
                    match op {
                        "ready" => {
                            ready = true;
                            send(json!({"config":cfg,"count":count,"broken":broken,"settings":settings,"boot":prefs::startup(),"admin":prefs::elevated()}))
                        }

                        "preferences"=>{
                          if let Ok(p)=serde_json::from_value::<prefs::Prefs>(data.clone()){
                            let r=prefs::update(&root,&p,v["boot"].as_bool());
                            if r.is_ok(){settings=p}
                            send(json!({"settings":settings,"boot":prefs::startup(),"admin":prefs::elevated(),"error":r.err()}))
                          }
                        }
                        "elevate" if !writing&&!capture::busy()&&settings.admin_hint=>{
                           match prefs::restart(window.hwnd()){
                            Ok(())=>*flow=ControlFlow::Exit,
                            Err(e)=>send(json!({"error":e}))
                           }
                        }
                        "record" => {
                            if let Some(id) = data.as_u64() {
                                cancel.fetch_add(1, Ordering::Relaxed);
                                if count != 1 || writing {
                                    send(json!({"capture":id,"cancel":true}));
                                } else if let Err(e) =
                                    capture::start(window.hwnd(), id, relay.clone())
                                {
                                    send(json!({"capture":id,"cancel":true,"error":e}))
                                } else {
                                    send(json!({"capture":id,"preview":"Press shortcut…"}))
                                }
                            }
                        }
                        "stopRecord" => capture::stop(data.as_u64()),
                        "scan" => {
                            send(json!({"count":count}));
                            let _ = relay.send_event(Msg::Scan);
                        }
                        "drag" => {
                            let _ = window.drag_window();
                        }
                        "min" => window.set_minimized(true),
                        "max" => window.set_maximized(!window.is_maximized()),
                        "exit" if !writing => *flow = ControlFlow::Exit,
                        "pause" => {
                            paused = data.as_bool().unwrap_or(true);
                            if paused {
                                cancel.fetch_add(1, Ordering::Relaxed);
                            }
                        }
                        "save" => match decode(data.clone()).and_then(|c| {
                            if broken {
                                return Err("Move the damaged profiles.json before saving".into());
                            }
                            save(&file, &c)?;
                            Ok(c)
                        }) {
                            Ok(c) => {
                                cfg = c;
                                send(json!({"saved":true}))
                            }
                            Err(e) => send(json!({"error":e})),
                        },
                        "test" if count == 1 && !capture::busy() => {
                            if let Ok(seq) = serde_json::from_value::<Sequence>(data.clone()) {
                                if let Some(e) = seq.iter().find_map(|s| s.validate().err()) {
                                    send(json!({"error":e}))
                                } else {
                                    window.set_minimized(true);
                                    let mut s = vec![actions::Step {
                                        kind: "delay".into(),
                                        value: "450".into(),
                                    }];
                                    s.extend(seq);
                                    enqueue(s)
                                }
                            }
                        }
                        "browse" => send(json!({"path":actions::browse(window.hwnd())})),
                        "setup" | "led" if count == 1 && !writing => {
                            let mode = if op == "led" {
                                match data.as_u64() {
                                    Some(n @ 0..=2) => Some(n as u8),
                                    _ => return,
                                }
                            } else {
                                None
                            };
                            let alt = v["alt"].as_bool().unwrap_or(false);
                            writing = true;
                            let p = relay.clone();
                            thread::spawn(move || {
                                let result = pad::program(mode, alt);
                                let _ = p.send_event(Msg::Notify(
                                    json!({"usb":true,"error":result.err(),"mode":mode}),
                                ));
                            });
                        }
                        "setup" | "led" => send(json!({"usb":true,"error":"Connect one macropad"})),
                        _ => {}
                    }
                }
            },
            _ => {}
        }
    })
}
#[test]
fn defaults() {
    let mut c = decode(serde_json::from_str(include_str!("default.json")).unwrap()).unwrap();
    assert_eq!(c.profiles.len(), 3);
    c.order[0] = 1;
    assert!(decode(json!(c)).is_err());
}

#[test]
fn persistence() {
    let d = std::env::temp_dir().join(format!("orbit-test-{}", std::process::id()));
    fs::create_dir_all(&d).unwrap();
    let path = d.join("profiles.json");
    let mut c = decode(serde_json::from_str(include_str!("default.json")).unwrap()).unwrap();
    save(&path, &c).unwrap();
    c.active = 1;
    c.order.swap(0, 2);
    save(&path, &c).unwrap();
    let next = decode(serde_json::from_slice(&fs::read(&path).unwrap()).unwrap()).unwrap();
    assert_eq!(next.active, 1);
    assert_eq!(next.order[0], 2);
    fs::remove_file(path).unwrap();
    fs::remove_dir(d).unwrap()
}
