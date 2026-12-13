# Tilewall helper (private mode) for Windows:  irm https://SITE/helper.ps1 | iex
# Downloads the helper; it copies itself to %AppData%\tilewall (no admin), starts with Windows,
# and opens the setup page at http://127.0.0.1:47811. Remove: the "remove helper" button on that page.
$ErrorActionPreference = 'Stop'
$dl = 'https://github.com/vedanshmathur7/tilewall/releases/latest/download'   # release downloads
$exe = Join-Path $env:TEMP 'tilewall-helper.exe'
Write-Host 'Downloading the Tilewall helper ...'
Invoke-WebRequest "$dl/tilewall-helper-windows.exe" -OutFile $exe -UseBasicParsing
Start-Process $exe
Write-Host 'Done: the setup page opens in your browser.'
