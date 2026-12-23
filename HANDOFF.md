# Handoff: OneXConsole bug fixes (GraphiteUltra build)

Context for resuming this work in Claude Code. Written 2026-12-22.

## Goal

Fix long-standing bugs in **OneXConsole** on Gibson's OneXPlayer handheld (Windows, often used in **Xbox Full Screen Experience / FSE**). The installed app is the community **GraphiteUltra** build, which adds a theme colour picker. Patches are for personal use only; nothing is to be redistributed.

## What the software is

- **GraphiteUltra.exe** (~177 MB) is a Go **patcher/installer**, not the app. It finds OneXConsole via the Windows Uninstall registry, backs up the originals, writes its own `resources\app.asar`, rewrites the `uiAccess` value in OneXConsole.exe's manifest to `false`, strips the exe's Authenticode signature, and creates a self-signed "GraphitePlus" code-signing certificate that it imports into the root stores.
  - It contains gzip copies of 4 variants of `background.js` (stock, themed, etc.). The installed one is the one found at file offset 10038016.
  - Compared with stock, it adds no new network hosts. Its extra code includes a C# helper compiled at runtime via PowerShell `Add-Type`, which installs a low-level keyboard hook and uses SendInput, for its on-screen keyboard and shortcuts.
- **OneXConsole.exe** is Electron. Fuses: `EnableEmbeddedAsarIntegrityValidation` is ON, so the exe embeds the SHA-256 of the app.asar **header JSON** as a 64-char hex string. Any app.asar change must update that string in the exe (same length, in place). The exe is unsigned (Graphite stripped the signature) and has `uiAccess=false`.
- **resources\app.asar** holds a webpack-minified Electron main process `background.js` (~10 MB) and Vue renderer chunks under `js/`. Main-app module is webpack module 25376 (offsets ~3.38M–6.18M in background.js). Every name used by the patches resolves inside it. The installed copy is byte-identical to the GraphiteUltra variant at file offset 10038016.
- **CompatLayerCT.exe** is a .NET native-ish backend (HTTP on localhost:1013 plus pipes) that the app calls via `w.invoke("/...")`. It handles HID, controllers (`/handledHID/*`), TDP, fan, motor (vibration), etc. About 95% of its method bodies (2,674 of 2,804) are encrypted stubs that throw `"Runtime exception"` and are decrypted at runtime. **Decision: do not bypass this protection.** Treat it as a black box.

## Known file hashes (SHA-256)

| File | State | Hash |
|---|---|---|
| app.asar | original GraphiteUltra | 4c01f26d3df8fd17f76b7e018d6e87c802c77e526197271d3eb46ea7f6c63071 |
| OneXConsole.exe | original GraphiteUltra | 5172809f51cc38d5320c52b1c0ad0f9c2b04ac14482cd9a345ad6ef31c848e2b |
| asar header hash in exe | original | 9b38dd27d34aa89072467b31be99d7dd28e7b1c68dff2664f2cd23bb6692efa9 |
| app.asar | fix v1 | f5c81ddb4ab1163e1e7c07983012ef6760d24114b50904f907b0e77967430b87 |
| OneXConsole.exe | fix v1 | 4760f9e150aa124cc53c82114cce01e22cac7eec0ecc06e9074597380aa538cb |
| asar header hash | fix v1 | a4eeb91a3dd73314554d2a699c488e301e5408f5b55d71835cbeae4f781a02d7 |
| app.asar | **fix v3** | fe6696ae6e671a798622deffb287a65eef89fc0e6c2b423b481460812b3c2fdb |
| OneXConsole.exe | **fix v3** | 52c27da8145a5329e4b4e8a3b252b63834cfc1f5f3b9d51e8fd34a4990e98041 |
| asar header hash | **fix v3** | 99930295a2a57d2b9b43be5b956fe5ca8ff8af6ed3f94cc130049b1f2bf80c1b |
| app.asar | fix v2 (installed 2026-12-14) | 940c6879566eb7db18e97320b742c9b755da66b3a358029a9140059ed7b0b9dd |
| OneXConsole.exe | **fix v2** | fca12619516f87da097481d6114f2a9234d0940c167e615282e71efaa7fcf141 |
| asar header hash | **fix v2** | 33bfd430085ee0474c6cc442ed6241f548615d42308a9494093685e771a52174 |

Install path: `C:\Program Files\OneXConsole` (registry auto-detect failed on the device, so the installer falls back to known folders).

## Bugs and status

| # | Bug | Status |
|---|---|---|
| 1 | Vibration resets to max after wake | Fixed in v1/v2. The resume handler restored TDP, GPU clock etc. but never vibration. Now re-sends `H.setLevel(saved,false)` at +6s and +12s after the resume work (~+8s/+14s after wake). |
| 2 | Full-screen app doesn't get focus on first launch after boot (FSE) | Fixed in v1/v2 (untested on device). `GameMgrAppWindow.show()` only called `ty.show()`. Added the `__gxForceFg` helper: if the window isn't focused after show, it tries 3 times (80/600/1500 ms) with setAlwaysOnTop + show + moveTop + focus. In FSE only, it first taps Shift through the bundled robotjs (`r(85200).keyTap("shift")`) to satisfy Windows' foreground-lock rule. Graphite setting uiAccess=false likely makes this worse. |
| 3 | Overlay buttons slow to respond after wake | Fixed in v2. Resume runs `Ne.clearAll()` + `markReload()`, then HID is re-checked only once, from the monitor loop, which restarted ≥10s later (2s + 5s + Zn.run's own 3s). Now calls `Oe.checkHIDStatus()` at +0.6/2/4.5/8s, and the loop restart delay is cut from 5s to 2s. |
| 4 | Plugged/battery TDP presets (35W/20W) unreliable | Fixed in v2. (a) `effectPreset` silently dropped calls made while a previous one was still running (`if(pr)return`). It now waits for the previous one, up to 15s. (b) Power state came only from on-ac/on-battery events. The loop now reads `powerMonitor.isOnBatteryPower()` every pass. (c) TDP was skipped if the saved value already matched. On a power change it is now always re-sent, and again after 4s. |
| 5 | Fan mode toggle doesn't move / fan switch unclear | Fixed in v2. Auto (0) was never saved (`r.fanMode=0` missing), so the monitor loop kept driving the manual curve. Live `setCurrentSetting` also never carried fanMode. The main process now sends it, and the quick-settings renderer chunk `js/chunk-c5d96a04.b25d5cf9.js` applies it. |
| 3b | Controller slow (>10s) after wake **if the screen turned off on the lock screen before unlocking** | Fixed in v3 (2026-12-22). Device is Modern Standby (S0 Low Power Idle). Screen-off on the lock screen re-enters standby; the second wake doesn't reliably fire `resume`, so only the app's WM_DEVICECHANGE path ran (4s debounce, then reconnect left to the next monitor-loop pass). v3 adds `globalThis.__gxHidKick` (clearAll + markReload + raw `Oe.checkHIDStatus()` at 0.3/1.5/3.5/7s), runs it on `unlock-screen`, and makes the device-change path call it after 1.5s. Wake events now go to the log file (`C:\Windows\OEM\gz_log\<date>.log`, lines starting `gx:`). |
| 6 | External controllers (Razer Wolverine V3 Pro, Scuf Envision Pro) don't work in the overlay without the Xbox app, and input leaks to the game behind | **Not fixed; dropped by Gibson.** Cause: the main process only passes the built-in pads to `Oe.initGamepads` (045E:028E and 2563:058D), the overlay windows are non-focusable, and the real input code is in the protected CompatLayerCT. The proposed own-helper approach (HidHide + ViGEm) was dropped because remaps and trigger rumble would be lost. |

**Device testing state is unknown.** v1's first install attempt failed on registry auto-detect (fixed with folder fallback). It is not known whether v1 or v2 was then installed and tested. Ask Gibson first.

## Files in this bundle

- `patch/onex-fixes.js`: all v2 patches, as anchor → replacement string edits, in two sets, `background` and `qs`. Each anchor must match exactly once or the script aborts. Each patch has a `why`.
  `node onex-fixes.js background <in> <out>` and `node onex-fixes.js qs <in> <out>`
- `scripts/build_asar.py`: rebuilds app.asar with replaced files, recomputing offsets, per-file integrity hashes and 4 MB block hashes, then verifies every file and prints the new header SHA-256 (the value to write into the exe).
  `python3 build_asar.py orig.asar out.asar background.js=bg.js js/chunk-c5d96a04.b25d5cf9.js=qs.js`
- `scripts/scope.js`: acorn + eslint-scope check that identifiers in the inserted code resolve to the intended declarations (no shadowing/TDZ). Needs `npm i acorn eslint-scope`.
- `scripts/il.py`: dnfile + dncil IL dumper for CompatLayerCT (only shows the stubs, because the bodies are encrypted).
- `installer/Install-OnexFixes.ps1`: admin installer. It accepts the original or v1 state (verified by hash), backs up to `resources\onex-fixes-backup\<timestamp>`, swaps app.asar, patches the header hash in the exe, verifies, and rolls back on failure.
- `installer/Restore-OnexFixes.ps1`: restores the **oldest** backup, i.e. the original GraphiteUltra files.
- The patched v2 `app.asar` (62 MB) is not included. Rebuild it from the device's original app.asar with the steps below, or use the copy Gibson already downloaded.

## Rebuild procedure (from an original app.asar + OneXConsole.exe)

1. Extract `background.js` and `js/chunk-c5d96a04.b25d5cf9.js` from the asar. Header: 16-byte pickle (`4, hdrPickleSize, payloadSize, jsonLen`), then JSON; data starts at `8 + hdrPickleSize`.
2. Run both patch sets, then `node --check` both outputs and `scripts/scope.js` on the background output.
3. Run `build_asar.py` and note the printed header hash.
4. In OneXConsole.exe, replace the old 64-char header hash with the new one (exactly one occurrence).
5. Update the hashes in `Install-OnexFixes.ps1`, adding the previous version as an accepted starting state.

## Caveats and ideas for next steps

- The fixes have only been checked statically (syntax, scope analysis, asar integrity). Real behaviour on the device still needs testing: wake timing, FSE focus, plug/unplug, fan toggle. Logs from the patches start with `gx:`, in OneXConsole's main-process console/log.
- Any OneXConsole update or GraphiteUltra reinstall overwrites the patches. The installer refuses unknown builds, so a new build must be re-patched from its own files.
- Possible refinements: tune retry delays. If a game preset is active, the wake-time vibration re-send uses the global level, not the preset's. Restoring uiAccess=true would need trusted signing, which isn't recommended. Consider whether the Shift-tap is needed at all.
- Safety notes given to Gibson: GraphiteUltra showed no malicious behaviour in what was checked (not a full audit), but it runs as admin, strips the signature, adds a root certificate, and installs a global keyboard hook. Remove the "GraphitePlus" certificate if the mod is ever uninstalled.

## Keyboard ignores the controller in keyboard-and-mouse mode (PARKED 2026-12-22: accepted as a limitation)

**Still happened after 34854cd** when entering the mode by holding the hardware keyboard button. Answers from the stock `background.js`:

1. **Software or firmware?** The app has no long-press code for the keyboard button. Its only inputs from the button are the helper's events `KeyboardButtonStatus` (release only) and `ToggleKeyboard`. If the hold switches the app's mouse mode, it arrives as the helper's `SetMouseSimulateEnabled` event, which goes through `setMouseSimulateEnabled`. Nothing else sets `simulateEnabled` around it (the other writers are quick settings, the full-screen app, the keyboard itself, presets and the settings toggle). The in-app combo is Back+Start held 0.6 s, not the keyboard button.
2. **Order:** the keyboard opens on the button's **release** (every release with `funcButtonMode`, otherwise a double press; a single press opens quick settings after 0.5 s). The keyboard's `show()` awaits three slow calls (sync mouse mode, read resolution, load settings) before the window is visible, and 34854cd only treated the keyboard as open once visible. A `SetMouseSimulateEnabled(true)` landing in that gap was applied, so the keyboard opened with mouse mode on and its `HANDLED` filter (`!simulateEnabled`) dropped every controller event. This is the likely cause.
3. **Do `HANDLED` messages reach the keyboard?** Not answerable from code; the app logged nothing about mouse mode.

**Fix (patches "keyboard race: ...")**
- The keyboard counts as open from the start of `show()` (`__gxKbWant`) until `hide()`, so mouse-mode requests in that gap are deferred to the close.
- If mouse mode is on anyway when the keyboard becomes visible, it is paused again and restored on close (`lastSimulateEnabled = true`). Not done when the library window is open (stock never paused it there).

**Logging** (lines start with `gx:` in `C:\Windows\OEM\gz_log\<date>.log`): helper events `KeyboardButtonStatus` / `ToggleKeyboard` / `SetMouseSimulateEnabled`, every `setMouseSimulateEnabled` call, keyboard show / shown / hide with the flag values, and the first 8 controller events per opening marked "sent" or "dropped". If it still fails and the log shows **no** "kb HANDLED" lines while pressing buttons, the mode lives in the helper or firmware (question 1 "false") and the controller never reaches the app; the fix would then need another call to the helper.

### Device test result (2026-12-22 18:05): the mode is in the controller, not the app

Debug log: `%APPDATA%\gamerzone\gx-debug-<date>.log` (written by `__gxLog`; OneXConsole's own logger never wrote our `gx:` lines to `gz_log`).
- Holding the keyboard button sends the app **nothing**: no `KeyboardButtonStatus`, no `SetMouseSimulateEnabled`, and `simulateEnabled` stays false throughout. The keyboard-and-mouse mode lives in the controller firmware (or the helper), so the app-side mouse-mode patches never come into play. They are harmless and still fix the quick-settings case.
- In that mode the helper still reports the **D-pad** (2400-2407), the keyboard page receives it and moves its focus. **A, B, X and Y never arrive** (no 2300/2301 from the helper), presumably sent as mouse/keyboard input instead. Switching the mode off while the keyboard is open makes everything work.
- The stock keyboard has the same limitation (it was the original complaint).
- Possible routes: (a) ask the helper to change the report mode while the keyboard is open (`/programhandle/ph/changeReportMode` with `defaultOpen` / `immediately`, already called with no arguments on show when `supportFunc.enableProgramHandle`; meaning of the arguments unknown, so it needs careful testing); (b) make the keyboard usable with what the mode does send, e.g. move the mouse pointer onto the focused key so the button that clicks in that mode presses it.

### Pointer-follows-focus attempt (0d7d434, reverted in the next commit)

Moved the mouse pointer onto the focused key after each D-pad move (a hidden PowerShell helper calling `SetCursorPos`, started on show and stopped on hide), so A's click in that mode would press the key. It did not work on the device, so it was reverted and the feature is parked. The debug log (`gx-debug-<date>.log`) is still in place for when this is picked up again. Untried: route (a), `changeReportMode` while the keyboard is open.

## Charger badge (2026-12-22, not yet tested on the device)

`qcIcon` is not a fast-charger flag. It is the power-source icon from `adjustMaxTdpMap[powerSupplyMode].qcIcon`, sent to quick settings through `setCurrentSetting` whenever the source changes, and only on devices with an `adjustMaxTdpType` (the power-supply-mode models). Values: `icon_power_battery` (on battery), `icon_power_battery_low` (500), `icon_power_battery_overheat` (501), `icon_power_typec65` (modes 8, 9), `icon_power_typec100` (2, 3), `icon_power_typec140` and `icon_power_dcin` (4, 5, by model). `o.default.qcIcon` is never assigned, so the first `showInit` has none.
The overlay now names the charger (only while on AC) or shows "Low battery" / "Battery hot" (always); plain battery shows nothing.

## Reported on the device 2026-12-23 (changes on branch claude/wake-focus-charging, not yet tested on the device)

**1. Controller takes over 10 s after hibernate wake -> screen goes black on the lock screen -> power button -> unlock. STILL OPEN.** The v3 reconnect on unlock did not solve it, and the cause is not known. Our wake lines went through `k.A.info`, which never reached a file, so there was no evidence either way. They now go to `%APPDATA%\gamerzone\gx-debug-<date>.log` through `__gxLog`. After a reproduction (press the D-pad repeatedly from the moment of unlocking, with quick settings open), read it like this:
- No `unlock-screen` line, or a late one: the event is missing or delayed, so the reconnect needs another trigger.
- `hid cleared` or `hid recheck ... took` with large times: the helper is blocking.
- Several `hid kick devchange` lines: device-change events keep clearing the link. Our own `clearAll` on each one may be making the wait longer.
- `controller event 1 from helper Nms after unlock` early, but `quick settings first controller event` late: the app or overlay is dropping events, not the HID link.
- Rechecks finish quickly but the first helper event is late: `checkHIDStatus` alone does not reconnect; trace what the monitor loop does afterwards in stock `background.js`.

**2. No charging symbol.** `battBolt` is an SVG element, and `.hidden = false` does nothing on SVG (only HTML elements have that property). Now uses `toggleAttribute`. The bar also turns green while plugged in and fills fully at 100%.

**3. OneXConsole opens behind the current app** (OneX button hold, or the quick-settings tile). Two faults in `__gxForceFg`: it gave up when `isFocused()` was true, but Electron answers that with `GetActiveWindow()`, which is per thread and can be true while another app is in front; and it tapped Shift (FSE only), while Windows documents Alt as the key that allows `SetForegroundWindow`. It now always makes its 3 attempts and holds Alt during each. Log lines start with `focus:`. No `focus:` lines on opening means that path does not go through `GameMgrAppWindow.show()`'s patched line.
