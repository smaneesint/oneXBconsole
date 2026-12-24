# oneXBconsole by The Geek Supply

Unofficial fixes and a redesigned quick-settings overlay for **OneXConsole** on OneXPlayer handhelds.

This is not affiliated with or endorsed by One-Netbook (OneXPlayer) or Microsoft.

## The new quick-settings overlay

<p>
  <img src="docs/overlay.png" width="300" alt="The redesigned quick-settings overlay: brightness and volume sliders, power limit, fan modes, vibration, and a grid of tiles">
  &nbsp;
  <img src="docs/overlay-controller.png" width="300" alt="The same overlay with the controller focus ring on the Gyroscope options button">
</p>

- A cleaner look in the style of the new Xbox full-screen experience: gradient tiles, white slider handles, a green accent for anything that is on.
- Brightness and volume, power limit (TDP), fan mode (Auto / Preset 1 / Preset 2) and vibration strength, all on one screen.
- Tiles for display, RGB lighting, performance overlay, Turbo, gyroscope, Fridge, game trainer, presets, battery care, HandyKit, the on-screen keyboard and the OneXConsole library. Tiles your device doesn't support are hidden.
- The AI assistant and Mem Reduct buttons are gone. GraphiteUltra is not needed: the patcher starts from stock OneXConsole.

**Controller:** D-pad or left stick to move (hold to repeat), A to select, B to close. On a slider, press A to select it (a square frame appears around the handle), then left and right change the value (otherwise they move the focus, for example to the › beside volume, which opens sound settings); A or up/down keep it, B puts the old value back. Sliders in the sub-screens work the same way. LB / RB change the power limit from anywhere. Y opens extra options: sound settings on volume, fan presets on the fan modes, "follow frame rate" on the power limit.

### The screens behind the tiles

<p>
  <img src="docs/sub-display.png" width="250" alt="Display screen: resolution list, HDR switch, vibrance, brightness and contrast sliders, paper eye protection">
  &nbsp;
  <img src="docs/sub-gyroscope.png" width="200" alt="Gyroscope screen: on/off switches, Acts as Mouse / Xbox / DS4, motion, active-when buttons and sensitivity">
  &nbsp;
  <img src="docs/sub-handykit.png" width="200" alt="HandyKit screen: a grid of tiles such as Show desktop, Close window, Controller power, Joy-Con, Download mode and Screen recording">
</p>

The screens that open from the tiles are redesigned too, in the same style: Display, RGB lighting (including per-zone and ROG Aura lighting), Performance overlay, Gyroscope, Fan presets, Sound, Turbo and CPU, Fridge, Game trainer, Presets, Battery care, Settings and HandyKit, plus the "this needs another app" prompts for RTSS, HWiNFO, HidHide, ViGEmBus and FxSound. They work fully with the controller (LB / RB switch tabs where a screen has them) and send OneXConsole exactly the same messages as the stock screens.

### On-screen keyboard

The controller keyboard is redesigned in the same style, with the same full PC layout and buttons: A press, B close, X Backspace, Y Space, RT Enter, hold LT for Shift, click a stick for Caps. Ctrl, Win and Alt stay on until tapped again, and Shift tapped on screen applies to the next letter. LB opens a clipboard history: A pastes the item into the app in front, Y pins it, X deletes it. It keeps the last 30 pieces of text you copied (plus pinned ones) in `gx-clipboard.json` in OneXConsole's app data folder and leaves out copies that password managers mark as private.

## Fixes included

- The controller works again right after waking from sleep or hibernation, including when the screen turned off again on the lock screen.
- Vibration strength is restored after waking.
- Power-limit presets are re-applied when you plug in or unplug the charger, even if a wake event was missed.
- Choosing fan Auto actually switches the fan curve off.
- OneXConsole comes to the front properly in full-screen mode.
- The controller keeps working on the on-screen keyboard in OneXConsole's mouse mode: it is paused while the keyboard is open and comes back when it closes.
- Known limitation: in the controller's own keyboard-and-mouse mode (hold the keyboard button), A, B, X and Y never reach the app, so the on-screen keyboard can't be used with the controller. Switch that mode off while typing.
- The badge beside "Power limit" says why the limit changed: which charger is plugged in (65 W, 100 W, 140 W or DC, shown only while plugged in), or "Low battery" / "Battery hot" when the battery is holding it down.
- Keys from the on-screen keyboard always arrive in the order they were pressed.

## Install

1. Make sure OneXConsole **0.10.4-fix3** is installed (the stock version, or with GraphiteUltra: the patcher finds the original files in GraphiteUltra's backup).
2. Download the latest release from the [Releases page](https://github.com/smaneesint/oneXBconsole/releases/latest) (the `.zip` file under **Assets**) and unzip it.
3. Double-click **`Install.bat`** in the unzipped folder and choose **Yes** when Windows asks for administrator rights.
   If Windows shows "Windows protected your PC" or a security warning (it does for files from the internet), choose **More info → Run anyway** or **Run**.

The installer checks your OneXConsole version, backs up the current files to `resources\onex-fixes-backup`, builds the patched app, checks every file in it, installs it and starts OneXConsole. The window stays open at the end so you can read the result; press any key to close it.

To go back to stock OneXConsole, double-click **`Restore.bat`**.

<details><summary>Running it from PowerShell instead</summary>

From an Administrator PowerShell in the unzipped folder:

```powershell
powershell -ExecutionPolicy Bypass -File .\installer\Install.ps1
```

```powershell
powershell -ExecutionPolicy Bypass -File .\installer\Restore.ps1
```

</details>

## Before you install

- Patching changes OneXConsole.exe, so it loses One-Netbook's digital signature, and it has to run with Windows' `uiAccess` setting off.
- Only the OneXConsole version listed above is supported. Any other version is refused, and nothing is changed.

## What's in this repo

Only our own work: patch definitions, our own overlay code and icons, and the scripts that apply them.
**No OneXConsole files are included.** The installer patches the copy of OneXConsole that is already installed on your device.

| Folder | Contents |
|---|---|
| `overlay/` | The new quick-settings screen (`qs.*`) the screens behind its tiles (`sub*`) and the on-screen keyboard (`kb.*`) |
| `patch/patches.json` | Every change made to OneXConsole's code, with the reason for each |
| `installer/` | Install and restore scripts (PowerShell only, nothing else to install) |
| `scripts/`, `patch/onex_fixes.py` | Tools for building and checking patches |
| `docs/` | Screenshots |
| `HANDOFF.md` | Technical notes: how the app works, each bug and its fix |

## Licence

Our code is MIT-licensed (see `LICENSE`). OneXConsole itself is One-Netbook's software and is not covered by this licence.
