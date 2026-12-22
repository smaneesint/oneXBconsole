<#
  oneXBconsole by The Geek Supply: installer.

  Patches the OneXConsole that is installed on this device (no OneXConsole files are shipped with this repo):
   - fixes: controller and vibration after wake, presets on plug/unplug, fan Auto mode, full-screen focus
   - a redesigned, Xbox-style quick-settings overlay
   - starts from stock OneXConsole, so GraphiteUltra's changes are removed

  Run from an Administrator PowerShell, in the repo folder:
    powershell -ExecutionPolicy Bypass -File .\installer\Install.ps1
  Options:
    -InstallDir "C:\Program Files\OneXConsole"   where OneXConsole is installed (found automatically if left out)
    -BuildOnly -OutDir <folder>                   build the patched files into a folder without installing anything
#>
param([string]$InstallDir = "", [switch]$BuildOnly, [string]$OutDir = "")

# Start OneXConsole the way the Start menu does: handed to Explorer, so it runs as the signed-in user.
# Started straight from an Administrator PowerShell, its helper (CompatLayerCT) quits at once and the app shows "Start failured".
function Start-OneXConsole([string]$Dir) {
  $lnk = Join-Path $env:ProgramData 'Microsoft\Windows\Start Menu\Programs\OneXConsole.lnk'
  if (-not (Test-Path -LiteralPath $lnk)) {
    $lnk = Join-Path $env:TEMP 'OneXConsole-start.lnk'
    $s = (New-Object -ComObject WScript.Shell).CreateShortcut($lnk)
    $s.TargetPath = Join-Path $Dir 'OneXConsole.exe'; $s.WorkingDirectory = $Dir; $s.Save()
  }
  Start-Process -FilePath (Join-Path $env:WINDIR 'explorer.exe') -ArgumentList ('"' + $lnk + '"')
  Write-Host 'Windows may ask you to allow OneXConsole to make changes: choose Yes.'
}
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Web.Extensions

$Repo = Split-Path -Parent $PSScriptRoot
$Spec = Get-Content -Raw -Encoding UTF8 (Join-Path $Repo 'patch\patches.json') | ConvertFrom-Json
$STOCK_ASAR = $Spec.stock.asar_sha256
$STOCK_EXE  = $Spec.stock.exe_sha256
$STOCK_HDR  = $Spec.stock.asar_header_sha256

function Get-Sha([string]$Path) { (Get-FileHash -Algorithm SHA256 -LiteralPath $Path).Hash.ToLower() }
function Get-ShaBytes([byte[]]$B, [int]$Off = 0, [int]$Len = -1) {
  if ($Len -lt 0) { $Len = $B.Length - $Off }
  $h = [Security.Cryptography.SHA256]::Create()
  try { -join ($h.ComputeHash($B, $Off, $Len) | ForEach-Object { $_.ToString('x2') }) } finally { $h.Dispose() }
}
function New-Integrity([byte[]]$B) {
  $bs = 4194304; $blocks = [System.Collections.Generic.List[string]]::new()
  for ($i = 0; $i -lt [Math]::Max(1, $B.Length); $i += $bs) { $blocks.Add([string](Get-ShaBytes $B $i ([Math]::Min($bs, $B.Length - $i)))) }
  $d = [System.Collections.Generic.Dictionary[string,object]]::new()
  $d['algorithm'] = 'SHA256'; $d['hash'] = [string](Get-ShaBytes $B); $d['blockSize'] = [int]$bs; $d['blocks'] = $blocks.ToArray()
  return ,$d
}
function Get-Count([string]$Hay, [string]$Needle) { $c = 0; $i = 0; while (($i = $Hay.IndexOf($Needle, $i, [StringComparison]::Ordinal)) -ge 0) { $c++; $i += $Needle.Length }; $c }

function Read-AsarHeader([string]$Path) {
  $fs = [IO.File]::OpenRead($Path)
  try {
    $br = New-Object IO.BinaryReader($fs)
    [void]$br.ReadUInt32(); $hp = $br.ReadUInt32(); [void]$br.ReadUInt32(); $jl = $br.ReadUInt32()
    $json = [Text.Encoding]::UTF8.GetString($br.ReadBytes($jl))
    $ser = New-Object System.Web.Script.Serialization.JavaScriptSerializer; $ser.MaxJsonLength = [int]::MaxValue; $ser.RecursionLimit = 4096
    [pscustomobject]@{ Header = $ser.DeserializeObject($json); Base = [long](8 + $hp); Json = $json; Length = $fs.Length }
  } finally { $fs.Dispose() }
}
function Read-AsarFile([string]$Path, $Info, $Node) {
  $fs = [IO.File]::OpenRead($Path)
  try { [void]$fs.Seek($Info.Base + [long]$Node['offset'], 'Begin'); $b = New-Object byte[] ([int]$Node['size']); $n = 0; while ($n -lt $b.Length) { $n += $fs.Read($b, $n, $b.Length - $n) }; ,$b } finally { $fs.Dispose() }
}

# Builds the patched app.asar and OneXConsole.exe from stock copies. Returns the new header hash.
function Build-Patched([string]$StockAsar, [string]$StockExe, [string]$OutAsar, [string]$OutExe) {
  $info = Read-AsarHeader $StockAsar
  $files = $info.Header['files']
  $dataLen = $info.Length - $info.Base
  $append = New-Object System.Collections.ArrayList; $appendLen = [long]0

  # 1. patch text files
  foreach ($prop in $Spec.files.PSObject.Properties) {
    $node = $files[$prop.Name]
    $text = [Text.Encoding]::UTF8.GetString((Read-AsarFile $StockAsar $info $node))
    foreach ($p in $prop.Value) {
      $c = Get-Count $text $p.anchor
      if ($c -ne 1) { throw "Patch '$($p.id)' in $($prop.Name): found $c times, expected 1. This OneXConsole build is not supported." }
    }
    foreach ($p in $prop.Value) { $i = $text.IndexOf($p.anchor, [StringComparison]::Ordinal); $text = $text.Substring(0, $i) + $p.replace + $text.Substring($i + $p.anchor.Length) }
    $bytes = (New-Object Text.UTF8Encoding($false)).GetBytes($text)
    $node['offset'] = [string]($dataLen + $appendLen)
    $node['size'] = [int]$bytes.Length; $node['integrity'] = [System.Collections.Generic.Dictionary[string,object]](New-Integrity $bytes)
    [void]$append.Add($bytes); $appendLen += $bytes.Length
    Write-Host "  patched $($prop.Name) ($(@($prop.Value).Count) changes)"
  }

  # 2. add our own files
  foreach ($prop in $Spec.add.PSObject.Properties) {
    $bytes = [IO.File]::ReadAllBytes((Join-Path $Repo $prop.Value))
    $parts = $prop.Name.Split('/'); $dir = $files
    for ($k = 0; $k -lt $parts.Length - 1; $k++) {
      if (-not $dir.ContainsKey($parts[$k])) { $d = [System.Collections.Generic.Dictionary[string,object]]::new(); $d['files'] = ([System.Collections.Generic.Dictionary[string,object]]::new()); $dir[$parts[$k]] = $d }
      $dir = $dir[$parts[$k]]['files']
    }
    $node = [System.Collections.Generic.Dictionary[string,object]]::new()
    $node['size'] = [int]$bytes.Length
    $node['offset'] = [string]($dataLen + $appendLen)
    $node['integrity'] = [System.Collections.Generic.Dictionary[string,object]](New-Integrity $bytes)
    $dir[$parts[-1]] = $node
    [void]$append.Add($bytes); $appendLen += $bytes.Length
    Write-Host "  added $($prop.Name)"
  }

  # 3. write the new asar: header, the stock data unchanged, then our files
  $ser = New-Object System.Web.Script.Serialization.JavaScriptSerializer; $ser.MaxJsonLength = [int]::MaxValue; $ser.RecursionLimit = 4096
  $json = [Text.Encoding]::UTF8.GetBytes($ser.Serialize($info.Header))
  $pad = (4 - $json.Length % 4) % 4
  $payloadLen = 4 + $json.Length + $pad
  $out = [IO.File]::Create($OutAsar)
  try {
    $bw = New-Object IO.BinaryWriter($out)
    $bw.Write([uint32]4); $bw.Write([uint32](4 + $payloadLen)); $bw.Write([uint32]$payloadLen); $bw.Write([uint32]$json.Length)
    $bw.Write($json); if ($pad) { $bw.Write((New-Object byte[] $pad)) }
    $in = [IO.File]::OpenRead($StockAsar)
    try { [void]$in.Seek($info.Base, 'Begin'); $in.CopyTo($out) } finally { $in.Dispose() }
    foreach ($b in $append) { $bw.Write([byte[]]$b) }
    $bw.Flush()
  } finally { $out.Dispose() }
  $newHdr = Get-ShaBytes $json

  # 4. exe: new asar fingerprint, and uiAccess off (uiAccess needs a valid signature, which the changed exe can't have)
  $exe = [IO.File]::ReadAllBytes($StockExe)
  $latin = [Text.Encoding]::GetEncoding(28591)
  $txt = $latin.GetString($exe)
  if ((Get-Count $txt $STOCK_HDR) -ne 1) { throw 'Expected exactly one asar fingerprint in OneXConsole.exe.' }
  $i = $txt.IndexOf($STOCK_HDR, [StringComparison]::Ordinal); [Array]::Copy([Text.Encoding]::ASCII.GetBytes($newHdr), 0, $exe, $i, 64)
  $find = $Spec.exe.manifest_find; $rep = $Spec.exe.manifest_replace.PadRight($find.Length)
  if ((Get-Count $txt $find) -ne 1) { throw 'Expected exactly one uiAccess setting in OneXConsole.exe.' }
  $i = $txt.IndexOf($find, [StringComparison]::Ordinal); [Array]::Copy([Text.Encoding]::ASCII.GetBytes($rep), 0, $exe, $i, $rep.Length)

  # 5. exe: remove One-Netbook's signature, which the changes above have broken. OneXConsole's helper
  #    (CompatLayerCT) will not serve an app whose signature is broken; GraphiteUltra's exe is unsigned the same way.
  $pe = [BitConverter]::ToInt32($exe, 0x3C)
  if ([BitConverter]::ToUInt32($exe, $pe) -ne 0x4550 -or [BitConverter]::ToUInt16($exe, $pe + 24) -ne 0x20B) { throw 'OneXConsole.exe is not a 64-bit Windows program as expected.' }
  $secDir = $pe + 24 + 112 + 4 * 8          # data directory 4: the certificate (signature) table
  $certOff = [BitConverter]::ToUInt32($exe, $secDir); $certLen = [BitConverter]::ToUInt32($exe, $secDir + 4)
  $outLen = $exe.Length
  if ($certLen -gt 0) {
    if ([long]$certOff + $certLen -ne $exe.Length) { throw 'The signature is not at the end of OneXConsole.exe as expected.' }
    $outLen = [int]$certOff
    [Array]::Clear($exe, $secDir, 8)          # no signature table
    [Array]::Clear($exe, $pe + 24 + 64, 4)    # header checksum: 0 means "not set" (only drivers need one)
  }
  $fs = [IO.File]::Create($OutExe); try { $fs.Write($exe, 0, $outLen) } finally { $fs.Close() }
  return $newHdr
}

# Checks every packed file in an asar against its integrity hash, and the exe against the header.
function Test-Patched([string]$Asar, [string]$Exe, [string]$Hdr) {
  $info = Read-AsarHeader $Asar
  $raw = [IO.File]::ReadAllBytes($Asar); $bad = 0; $n = 0
  $stack = New-Object System.Collections.Stack; $stack.Push($info.Header)
  while ($stack.Count) {
    $d = $stack.Pop()
    foreach ($v in $d['files'].Values) {
      if ($v.ContainsKey('files')) { $stack.Push($v); continue }
      if ($v.ContainsKey('unpacked') -and $v['unpacked']) { continue }
      $n++; if ((Get-ShaBytes $raw ([int]($info.Base + [long]$v['offset'])) ([int]$v['size'])) -ne $v['integrity']['hash']) { $bad++ }
    }
  }
  $hdrOk = (Get-ShaBytes ([Text.Encoding]::UTF8.GetBytes($info.Json))) -eq $Hdr
  $latin = [Text.Encoding]::GetEncoding(28591); $exeOk = $latin.GetString([IO.File]::ReadAllBytes($Exe)).Contains($Hdr)
  $sig = (Get-AuthenticodeSignature -LiteralPath $Exe).Status
  $sigOk = ($sig -eq 'NotSigned')
  Write-Host "  checked $n files, $bad bad; header $(if($hdrOk){'ok'}else{'WRONG'}); exe fingerprint $(if($exeOk){'ok'}else{'WRONG'}); exe signature removed $(if($sigOk){'ok'}else{"WRONG ($sig)"})"
  return ($bad -eq 0 -and $hdrOk -and $exeOk -and $sigOk)
}

# ---------------- find OneXConsole and stock copies of its files ----------------
if (-not $BuildOnly -and -not ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  throw 'Please run this from an Administrator PowerShell.'
}
if (-not $InstallDir) {
  $keys = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*','HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*','HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*'
  $hit = Get-ItemProperty $keys -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -like '*OneXConsole*' -and $_.InstallLocation } | Select-Object -First 1
  if ($hit) { $InstallDir = $hit.InstallLocation.Trim('"') }
}
if (-not $InstallDir -or -not (Test-Path (Join-Path $InstallDir 'OneXConsole.exe'))) {
  foreach ($c in @("$env:ProgramFiles\OneXConsole", "${env:ProgramFiles(x86)}\OneXConsole", "$env:LOCALAPPDATA\Programs\OneXConsole")) {
    if ($c -and (Test-Path (Join-Path $c 'OneXConsole.exe'))) { $InstallDir = $c; break }
  }
}
if (-not $InstallDir -or -not (Test-Path (Join-Path $InstallDir 'OneXConsole.exe'))) { throw 'Could not find OneXConsole. Re-run with -InstallDir "<folder that contains OneXConsole.exe>".' }
$exePath = Join-Path $InstallDir 'OneXConsole.exe'; $asarPath = Join-Path $InstallDir 'resources\app.asar'
$backupRoot = Join-Path $InstallDir 'resources\onex-fixes-backup'
Write-Host 'oneXBconsole by The Geek Supply'
Write-Host "OneXConsole found at $InstallDir"

# Stock files may be installed, in our own backup, or in GraphiteUltra's backup.
$searchDirs = @((Join-Path $InstallDir 'resources'), $InstallDir, (Join-Path $backupRoot 'stock'))
foreach ($d in @((Get-ChildItem $backupRoot -Directory -ErrorAction SilentlyContinue) + (Get-ChildItem "$env:LOCALAPPDATA\OneXConsoleGraphitePlus\backup" -Directory -ErrorAction SilentlyContinue))) { if ($d) { $searchDirs += $d.FullName } }
$stockAsar = $null; $stockExe = $null
foreach ($d in $searchDirs) {
  $a = Join-Path $d 'app.asar'; $e = Join-Path $d 'OneXConsole.exe'
  if (-not $stockAsar -and (Test-Path $a) -and (Get-Sha $a) -eq $STOCK_ASAR) { $stockAsar = $a }
  if (-not $stockExe -and (Test-Path $e) -and (Get-Sha $e) -eq $STOCK_EXE) { $stockExe = $e }
}
if (-not $stockAsar -or -not $stockExe) {
  throw "Could not find the original OneXConsole $($Spec.version) files (installed or backed up). Reinstall OneXConsole $($Spec.version), then run this again. Nothing was changed."
}
Write-Host "Using stock files:`n  $stockAsar`n  $stockExe"

# ---------------- build ----------------
$work = if ($BuildOnly) { if (-not $OutDir) { throw 'Give -OutDir with -BuildOnly.' }; New-Item -ItemType Directory -Force $OutDir | Select-Object -ExpandProperty FullName } else { Join-Path $env:TEMP ('onex-patch-' + [guid]::NewGuid().ToString('N')) }
New-Item -ItemType Directory -Force $work | Out-Null
$newAsar = Join-Path $work 'app.asar'; $newExe = Join-Path $work 'OneXConsole.exe'
Write-Host 'Building patched files...'
$hdr = Build-Patched $stockAsar $stockExe $newAsar $newExe
if (-not (Test-Patched $newAsar $newExe $hdr)) { throw 'The patched files failed their check. Nothing was installed.' }
if ($BuildOnly) { Write-Host "Built into $work (app.asar $(Get-Sha $newAsar), exe $(Get-Sha $newExe))."; exit 0 }

# ---------------- install ----------------
if ((Get-Sha $asarPath) -eq (Get-Sha $newAsar) -and (Get-Sha $exePath) -eq (Get-Sha $newExe)) { Write-Host 'This version is already installed. Nothing to do.'; Remove-Item -Recurse -Force $work; exit 0 }

Write-Host 'Closing OneXConsole...'
# Also stop its hardware helper (CompatLayerCT). If an old helper is left behind, the restarted app sees it
# "already running", cannot connect to it and shows "Start failured".
$procs = 'OneXConsole', 'CompatLayerCT'
Get-Process -Name $procs -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
for ($i = 0; $i -lt 20 -and (Get-Process -Name $procs -ErrorAction SilentlyContinue); $i++) { Start-Sleep -Milliseconds 500 }
if (Get-Process -Name $procs -ErrorAction SilentlyContinue) { throw 'OneXConsole or its helper (CompatLayerCT) would not close. Restart the computer and run the installer again. Nothing was changed.' }
Start-Sleep -Seconds 1

$stockDir = Join-Path $backupRoot 'stock'
if (-not (Test-Path (Join-Path $stockDir 'app.asar'))) {
  New-Item -ItemType Directory -Force $stockDir | Out-Null
  Copy-Item -LiteralPath $stockAsar -Destination (Join-Path $stockDir 'app.asar'); Copy-Item -LiteralPath $stockExe -Destination (Join-Path $stockDir 'OneXConsole.exe')
  Write-Host "Saved stock files to $stockDir (used by Restore.ps1)"
}
$backup = Join-Path $backupRoot (Get-Date -Format 'yyyyMMdd-HHmmss')
New-Item -ItemType Directory -Force $backup | Out-Null
Copy-Item -LiteralPath $asarPath -Destination (Join-Path $backup 'app.asar'); Copy-Item -LiteralPath $exePath -Destination (Join-Path $backup 'OneXConsole.exe')
Write-Host "Backed up the current files to $backup"

try {
  Copy-Item -LiteralPath $newAsar -Destination $asarPath -Force
  Copy-Item -LiteralPath $newExe -Destination $exePath -Force
  if ((Get-Sha $asarPath) -ne (Get-Sha $newAsar) -or (Get-Sha $exePath) -ne (Get-Sha $newExe)) { throw 'Verification after writing failed.' }
} catch {
  Write-Warning "Install failed: $_  -- restoring the backup."
  Copy-Item -LiteralPath (Join-Path $backup 'app.asar') -Destination $asarPath -Force
  Copy-Item -LiteralPath (Join-Path $backup 'OneXConsole.exe') -Destination $exePath -Force
  throw
}
Remove-Item -Recurse -Force $work

Write-Host 'Installed. Starting OneXConsole...'
Start-OneXConsole $InstallDir
Write-Host 'To undo: double-click Restore.bat (puts the stock OneXConsole files back).'
