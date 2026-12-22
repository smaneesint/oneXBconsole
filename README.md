# OneXConsole patcher

Unofficial fixes and a redesigned quick-settings overlay for **OneXConsole** on OneXPlayer handhelds.

This is not affiliated with or endorsed by One-Netbook (OneXPlayer) or Microsoft.

## What's in this repo

Only our own work: patch definitions, our own overlay code and icons, and the scripts that apply them.
**No OneXConsole files are included.** The installer patches the copy of OneXConsole that is already installed on your device,
after checking it is the exact version the patches were made for, and backs up the originals first.

| Folder | Contents |
|---|---|
| `patch/` | Find-and-replace patch definitions for OneXConsole's code |
| `installer/` | Install and restore scripts |
| `scripts/` | Tools for building and checking patches |
| `HANDOFF.md` | Technical notes: how the app works, each bug and its fix |

## Before you install

- Patching changes OneXConsole.exe, so it loses One-Netbook's digital signature, and it has to run with Windows' `uiAccess` setting off.
- Only the OneXConsole version listed in the installer is supported. Any other version is refused, and nothing is changed.
- The restore script puts the original files back.

## Licence

Our code is MIT-licensed (see `LICENSE`). OneXConsole itself is One-Netbook's software and is not covered by this licence.
