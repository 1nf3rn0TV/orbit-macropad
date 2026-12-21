# Orbit

**A Windows shortcut editor for the little USB macropad with three keys and a knob.**

[Download Orbit.exe](https://github.com/1nf3rn0TV/orbit-macropad/releases/latest/download/Orbit.exe) · [Releases](https://github.com/1nf3rn0TV/orbit-macropad/releases) · [Guide en français](docs/guide-fr.md)

I bought one of those tiny macropads on AliExpress. I wanted to set the middle key to take a screenshot, keep the knob for volume, and change what everything does without programming the pad again. That's how Orbit started.

![Orbit showing the Desktop profile with Copy, Screen snip, Paste and volume controls](docs/orbit.png)

Click a key on the model to edit it. The knob gives you three more shortcuts, one for each direction and one for pressing it. You can drag the model around to get a better look. If you'd rather skip the camera sweep at startup, turn off **Smooth transitions** in Settings.

## Will it work with my pad?

- **Windows 10 or 11, x64**, with the [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/). You don't need Rust to run the app.
- A **three-key, one-knob USB pad** with hardware ID `VID_1189&PID_8890` and a compatible programming interface. Connect one pad at a time with a USB data cable.

Several boards look identical. In Device Manager, unplug and reconnect the pad to find its USB entry, then check **Properties → Details → Hardware Ids**. Even with the same ID, firmware can vary. Orbit checks the HID report layout before offering access.

## First run

1. Download **Orbit.exe**, put it somewhere you want to keep it, and open it. Starting with Windows is optional.
2. Open **Input check**. Press all three keys, turn the dial both ways and press it. If you see **6/6**, skip the next step.
3. On a fresh compatible pad, open **Device setup → Set up layer 1 → Write to pad**. Read the warning below before you confirm. Run **Input check** again.
4. If the controls are out of order, use **Device setup → Match controls** with the knob on the right. Pick a profile and click **Save profile**.

> [!WARNING]
> Writing layer 1 replaces all six onboard assignments with F13 through F18. Orbit can't read or back up your previous assignments. The keys stay programmed after you quit. No firmware flash is involved.

Orbit listens for those six keys from the pad and runs your saved actions on the PC. Keep it open or minimized. Other apps can still see F13–F18, so check for conflicts if a press does two things.

## A couple of shortcuts to try

**Capture part of the screen.** Pick the middle key and choose **Screen snip**. To build the shortcut yourself, choose **Hotkey → Keyboard and mouse**, click **Win**, **Shift**, then **S**, and apply it. This way you can bind a Windows shortcut without firing it while you edit.

![Visual shortcut builder with Win, Shift and S selected alongside the mouse buttons](docs/shortcut.png)

**Open a scratchpad.** Add a program step for `notepad.exe`, a short delay, then a text step. Give the app enough time to take focus. **Test** runs the actual steps, so check which window will receive the text.

You can also open links, run CMD commands, send mouse clicks and scroll events, or use the knob to switch profiles. The interface supports English and French, with QWERTY and AZERTY layouts in the shortcut builder.

## Lights and profiles

The color picker controls the **on-screen preview**. The physical LEDs have separate mode buttons under Lighting. Their behavior depends on your firmware, and the pad doesn't report which LEDs lit up.

Profiles and settings live in `%LOCALAPPDATA%\OrbitPad`. To move your profiles, close Orbit on both PCs and copy `profiles.json` into that folder on the new PC. Check program paths after moving. Profiles are plain text and may contain commands. Keep secrets out of them and only use profiles you trust.

## Build from source

Install [Rust](https://rustup.rs/) with the x64 MSVC toolchain and Visual Studio Build Tools with **Desktop development with C++** and a Windows SDK. Run these commands from the repository root, keeping `.cargo/config.toml` in place.

```powershell
cargo test --locked --release --bin Orbit
cargo build --locked --release
```

The executable lands in `target/x86_64-pc-windows-msvc/release/Orbit.exe`. Cargo embeds the interface and font. There's no separate frontend build.

## Credits and license

Thanks to [Dreth-Ma5ter](https://github.com/Dreth-Ma5ter/3key-macropad) and [kriomant](https://github.com/kriomant/ch57x-keyboard-tool) for documenting the USB formats used by these pads.

Orbit's code is available under the [MIT license](LICENSE). The embedded Inter font uses the [SIL Open Font License](src/OFL.txt). See [third-party notices](THIRD-PARTY-NOTICES.txt) for dependency licenses.

