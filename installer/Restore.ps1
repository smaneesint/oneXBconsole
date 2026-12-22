<#
  oneXBconsole by The Geek Supply: restore.
  Puts the stock OneXConsole files back (saved by Install.ps1 in resources\onex-fixes-backup\stock).
  Run from an Administrator PowerShell:
    powershell -ExecutionPolicy Bypass -File .\installer\Restore.ps1
#>
param([string]$InstallDir = "")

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
$Repo = Split-Path -Parent $PSScriptRoot
$Spec = Get-Content -Raw -Encoding UTF8 (Join-Path $Repo 'patch\patches.json') | ConvertFrom-Json
function Get-Sha([string]$Path) { (Get-FileHash -Algorithm SHA256 -LiteralPath $Path).Hash.ToLower() }

if (-not ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  throw 'Please run this from an Administrator PowerShell.'
}
if (-not $InstallDir) {
  foreach ($c in @("$env:ProgramFiles\OneXConsole", "${env:ProgramFiles(x86)}\OneXConsole", "$env:LOCALAPPDATA\Programs\OneXConsole")) {
    if ($c -and (Test-Path (Join-Path $c 'OneXConsole.exe'))) { $InstallDir = $c; break }
  }
}
if (-not $InstallDir) { throw 'Could not find OneXConsole. Re-run with -InstallDir "<folder that contains OneXConsole.exe>".' }

$stock = Join-Path $InstallDir 'resources\onex-fixes-backup\stock'
$a = Join-Path $stock 'app.asar'; $e = Join-Path $stock 'OneXConsole.exe'
if (-not (Test-Path $a) -or -not (Test-Path $e)) { throw "No stock backup found in $stock. Reinstall OneXConsole to get the original files back." }
if ((Get-Sha $a) -ne $Spec.stock.asar_sha256 -or (Get-Sha $e) -ne $Spec.stock.exe_sha256) { throw 'The stock backup does not match the expected files. Nothing was changed.' }

Write-Host 'oneXBconsole by The Geek Supply: restoring stock OneXConsole'
Write-Host 'Closing OneXConsole...'
# Also stop its hardware helper (CompatLayerCT); a leftover helper makes the restarted app fail to start.
$procs = 'OneXConsole', 'CompatLayerCT'
Get-Process -Name $procs -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
for ($i = 0; $i -lt 20 -and (Get-Process -Name $procs -ErrorAction SilentlyContinue); $i++) { Start-Sleep -Milliseconds 500 }
if (Get-Process -Name $procs -ErrorAction SilentlyContinue) { throw 'OneXConsole or its helper (CompatLayerCT) would not close. Restart the computer and run Restore.ps1 again. Nothing was changed.' }
Start-Sleep -Seconds 1
Copy-Item -LiteralPath $a -Destination (Join-Path $InstallDir 'resources\app.asar') -Force
Copy-Item -LiteralPath $e -Destination (Join-Path $InstallDir 'OneXConsole.exe') -Force
Write-Host 'Stock OneXConsole restored. Starting it...'
Start-OneXConsole $InstallDir
