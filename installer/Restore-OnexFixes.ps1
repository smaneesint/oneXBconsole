<#
  Undo the OneXConsole fixes: puts back the original GraphiteUltra app.asar and OneXConsole.exe
  (the oldest backup made by Install-OnexFixes.ps1).
  Run from an Administrator PowerShell:  powershell -ExecutionPolicy Bypass -File .\Restore-OnexFixes.ps1
  Optional: -InstallDir "<folder that contains OneXConsole.exe>"
#>
param([string]$InstallDir = "")
$ErrorActionPreference = 'Stop'
if (-not $InstallDir) {
  $keys = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*','HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*','HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*'
  $hit = Get-ItemProperty $keys -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -like '*OneXConsole*' -and $_.InstallLocation } | Select-Object -First 1
  if ($hit) { $InstallDir = $hit.InstallLocation.Trim('"') }
}
if (-not $InstallDir -or -not (Test-Path (Join-Path $InstallDir 'OneXConsole.exe'))) {
  $here = Split-Path -Parent $MyInvocation.MyCommand.Path
  foreach ($c in @($here, (Get-Location).Path, "$env:ProgramFiles\OneXConsole", "${env:ProgramFiles(x86)}\OneXConsole", "$env:LOCALAPPDATA\Programs\OneXConsole")) {
    if ($c -and (Test-Path (Join-Path $c 'OneXConsole.exe'))) { $InstallDir = $c; break }
  }
}
if (-not $InstallDir) { throw 'Could not find OneXConsole. Re-run with -InstallDir "<folder that contains OneXConsole.exe>".' }
$root = Join-Path $InstallDir 'resources\onex-fixes-backup'
$oldest = Get-ChildItem -LiteralPath $root -Directory -ErrorAction SilentlyContinue | Sort-Object Name | Select-Object -First 1
if (-not $oldest) { throw "No backup found under $root" }
Get-Process OneXConsole -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Seconds 2
Copy-Item -LiteralPath (Join-Path $oldest.FullName 'app.asar') -Destination (Join-Path $InstallDir 'resources\app.asar') -Force
Copy-Item -LiteralPath (Join-Path $oldest.FullName 'OneXConsole.exe') -Destination (Join-Path $InstallDir 'OneXConsole.exe') -Force
Write-Host "Restored from $($oldest.FullName). Starting OneXConsole..."
Start-Process -FilePath (Join-Path $InstallDir 'OneXConsole.exe') -WorkingDirectory $InstallDir
