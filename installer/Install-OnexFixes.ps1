<#
  OneXConsole fixes v3 for the GraphiteUltra build:
   - vibration restored after wake
   - full-screen app takes focus (Xbox FSE)
   - controller works in the overlay sooner after wake
   - v3: controller also reconnects on unlock and when the device re-appears (Modern Standby)
   - plugged/battery presets applied reliably, fan mode saved and shown on the toggle

  Works on the original GraphiteUltra files or on top of fix v1 or v2.
  Run from an Administrator PowerShell in the folder with this script and the patched app.asar:
    powershell -ExecutionPolicy Bypass -File .\Install-OnexFixes.ps1
  Optional: -InstallDir "C:\Program Files\OneXConsole"
#>
param([string]$InstallDir = "")
$ErrorActionPreference = 'Stop'

$NEW_ASAR_SHA = 'fe6696ae6e671a798622deffb287a65eef89fc0e6c2b423b481460812b3c2fdb'
$NEW_EXE_SHA  = '52c27da8145a5329e4b4e8a3b252b63834cfc1f5f3b9d51e8fd34a4990e98041'
$NEW_HDR_HASH = '99930295a2a57d2b9b43be5b956fe5ca8ff8af6ed3f94cc130049b1f2bf80c1b'
# Known starting points: original GraphiteUltra, fix v1, fix v2
$KNOWN = @(
  @{ name='original GraphiteUltra'; asar='4c01f26d3df8fd17f76b7e018d6e87c802c77e526197271d3eb46ea7f6c63071'; exe='5172809f51cc38d5320c52b1c0ad0f9c2b04ac14482cd9a345ad6ef31c848e2b'; hdr='9b38dd27d34aa89072467b31be99d7dd28e7b1c68dff2664f2cd23bb6692efa9' },
  @{ name='fix v1';                 asar='f5c81ddb4ab1163e1e7c07983012ef6760d24114b50904f907b0e77967430b87'; exe='4760f9e150aa124cc53c82114cce01e22cac7eec0ecc06e9074597380aa538cb'; hdr='a4eeb91a3dd73314554d2a699c488e301e5408f5b55d71835cbeae4f781a02d7' },
  @{ name='fix v2';                 asar='940c6879566eb7db18e97320b742c9b755da66b3a358029a9140059ed7b0b9dd'; exe='fca12619516f87da097481d6114f2a9234d0940c167e615282e71efaa7fcf141'; hdr='33bfd430085ee0474c6cc442ed6241f548615d42308a9494093685e771a52174' }
)

function Sha($p) { (Get-FileHash -Algorithm SHA256 -LiteralPath $p).Hash.ToLower() }

if (-not ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  throw 'Please run this from an Administrator PowerShell.'
}

$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$newAsar = Join-Path $here 'app.asar'
if (-not (Test-Path $newAsar)) { throw "Patched app.asar not found next to this script ($here)." }
if ((Sha $newAsar) -ne $NEW_ASAR_SHA) { throw 'The app.asar next to this script is not the v3 patched file (or it is incomplete). Download it again.' }

if (-not $InstallDir) {
  $keys = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*','HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*','HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*'
  $hit = Get-ItemProperty $keys -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -like '*OneXConsole*' -and $_.InstallLocation } | Select-Object -First 1
  if ($hit) { $InstallDir = $hit.InstallLocation.Trim('"') }
}
if (-not $InstallDir -or -not (Test-Path (Join-Path $InstallDir 'OneXConsole.exe'))) {
  foreach ($c in @($here, (Get-Location).Path, "$env:ProgramFiles\OneXConsole", "${env:ProgramFiles(x86)}\OneXConsole", "$env:LOCALAPPDATA\Programs\OneXConsole")) {
    if ($c -and (Test-Path (Join-Path $c 'OneXConsole.exe')) -and (Test-Path (Join-Path $c 'resources\app.asar'))) { $InstallDir = $c; break }
  }
}
if (-not $InstallDir -or -not (Test-Path (Join-Path $InstallDir 'OneXConsole.exe'))) {
  throw 'Could not find OneXConsole. Re-run with -InstallDir "<folder that contains OneXConsole.exe>".'
}
$exe  = Join-Path $InstallDir 'OneXConsole.exe'
$asar = Join-Path $InstallDir 'resources\app.asar'
Write-Host "OneXConsole found at $InstallDir"

$curAsar = Sha $asar; $curExe = Sha $exe
if ($curAsar -eq $NEW_ASAR_SHA -and $curExe -eq $NEW_EXE_SHA) { Write-Host 'Fixes v3 are already installed. Nothing to do.'; exit 0 }
$from = $KNOWN | Where-Object { $_.asar -eq $curAsar -and $_.exe -eq $curExe } | Select-Object -First 1
if (-not $from) {
  throw 'Installed OneXConsole is not a build these fixes were made for (it was updated or reinstalled). Nothing was changed. Send the new app.asar and OneXConsole.exe to get a matching patch.'
}
Write-Host "Upgrading from: $($from.name)"

Write-Host 'Closing OneXConsole...'
Get-Process OneXConsole -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Seconds 2

$backup = Join-Path $InstallDir ('resources\onex-fixes-backup\' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Force -Path $backup | Out-Null
Copy-Item -LiteralPath $asar -Destination (Join-Path $backup 'app.asar')
Copy-Item -LiteralPath $exe  -Destination (Join-Path $backup 'OneXConsole.exe')
Set-Content -LiteralPath (Join-Path $backup 'state.txt') -Value $from.name
Write-Host "Backup saved to $backup"

try {
  Copy-Item -LiteralPath $newAsar -Destination $asar -Force
  # Update the app.asar fingerprint that OneXConsole.exe checks at startup (same length, in place)
  $bytes = [IO.File]::ReadAllBytes($exe)
  $text  = [Text.Encoding]::GetEncoding(28591).GetString($bytes)
  $i = $text.IndexOf($from.hdr)
  if ($i -lt 0 -or $text.IndexOf($from.hdr, $i + 1) -ge 0) { throw 'Expected exactly one asar fingerprint in OneXConsole.exe.' }
  $nb = [Text.Encoding]::ASCII.GetBytes($NEW_HDR_HASH)
  [Array]::Copy($nb, 0, $bytes, $i, $nb.Length)
  [IO.File]::WriteAllBytes($exe, $bytes)
  if ((Sha $asar) -ne $NEW_ASAR_SHA -or (Sha $exe) -ne $NEW_EXE_SHA) { throw 'Verification after writing failed.' }
} catch {
  Write-Warning "Install failed: $_  -- restoring backup."
  Copy-Item -LiteralPath (Join-Path $backup 'app.asar') -Destination $asar -Force
  Copy-Item -LiteralPath (Join-Path $backup 'OneXConsole.exe') -Destination $exe -Force
  throw
}

Write-Host 'Fixes v3 installed. Starting OneXConsole...'
# OneXConsole finds CompatLayerCT through its working folder, so start it from the install folder
Start-Process -FilePath $exe -WorkingDirectory $InstallDir
Write-Host 'To undo everything: run Restore-OnexFixes.ps1 (it returns to the original GraphiteUltra files).'
