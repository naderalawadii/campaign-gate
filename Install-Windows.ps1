# Campaign Gate by Nader Al-Awadi — guided Windows 10/11 installer (PowerShell 5.1+)
# No Git, admin rights, publisher accounts or customer-data uploads.
[CmdletBinding()]
param(
  [string]$InstallDir = (Join-Path $env:LOCALAPPDATA 'CampaignGate'),
  [string]$ArchivePath = '',
  [switch]$PrepareOnly,
  [switch]$ForceBundledNode
)
$ErrorActionPreference='Stop'
$ProgressPreference='SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
function Log($message) { Write-Host ('[Campaign Gate] ' + $message) -ForegroundColor Cyan }
function Require($valid,$message) { if (-not $valid) { throw $message } }
function Download($uri,$path) { Invoke-WebRequest -Uri $uri -UseBasicParsing -OutFile $path -ErrorAction Stop }
function FindNode {
  $exe = Join-Path $InstallDir '.runtime\node\node.exe'
  if (Test-Path -LiteralPath $exe) {
    $ver=& $exe --version 2>$null
    if ($LASTEXITCODE -eq 0 -and $ver -match '^v24\.') {
      return @{exe=$exe;npm=(Join-Path (Split-Path $exe -Parent) 'npm.cmd')}
    }
  }
  $a=Get-Command node.exe -ErrorAction SilentlyContinue
  $b=Get-Command npm.cmd -ErrorAction SilentlyContinue
  if ($a -and $b -and -not $ForceBundledNode) {
    $ver=& $a.Source --version 2>$null
    if ($LASTEXITCODE -eq 0 -and $ver -match '^v24\.') {return @{exe=$a.Source;npm=$b.Source}}
  }
  return $null
}
$temp=Join-Path ([IO.Path]::GetTempPath()) ('CampaignGate-' + [guid]::NewGuid().ToString('N'))
try {
  Require ($PSVersionTable.PSVersion.Major -ge 5) 'Windows PowerShell 5.1 or newer required.'
  $InstallDir=[IO.Path]::GetFullPath($InstallDir)
  New-Item -ItemType Directory -Path $temp -Force | Out-Null
  Log '1/4  Downloading / checking the app'
  if (-not (Test-Path -LiteralPath (Join-Path $InstallDir 'package.json'))) {
    if (Test-Path -LiteralPath $InstallDir) {
      Require (@(Get-ChildItem -LiteralPath $InstallDir -Force).Count -eq 0) ('Folder is not empty: ' + $InstallDir)
      Remove-Item -LiteralPath $InstallDir -Force
    }
    $zip=Join-Path $temp 'source.zip'
    if ($ArchivePath) {
      Require (Test-Path -LiteralPath $ArchivePath) ('Archive not found: ' + $ArchivePath)
      Copy-Item -LiteralPath $ArchivePath -Destination $zip
    } else {
      Download 'https://github.com/naderalawadii/campaign-gate/archive/refs/heads/main.zip' $zip
    }
    $folder=Join-Path $temp 'source'
    Expand-Archive -LiteralPath $zip -DestinationPath $folder
    $source=@(Get-ChildItem -LiteralPath $folder -Directory | Where-Object {
      (Test-Path -LiteralPath (Join-Path $_.FullName 'package.json')) -and
      (Test-Path -LiteralPath (Join-Path $_.FullName 'Start.cmd')) -and
      (Test-Path -LiteralPath (Join-Path $_.FullName 'src\server.js'))
    })
    Require ($source.Count -eq 1) 'Invalid source archive.'
    New-Item -ItemType Directory -Path (Split-Path $InstallDir -Parent) -Force | Out-Null
    Move-Item -LiteralPath $source[0].FullName -Destination $InstallDir
  }
  Require (Test-Path -LiteralPath (Join-Path $InstallDir 'Start.cmd')) 'Not a Campaign Gate folder.'
  Log ('Installation: ' + $InstallDir)
  Log '2/4  Checking Node.js 24'
  $node=FindNode
  if (-not $node) {
    Log 'Installing a private Node.js 24 runtime without admin privileges'
    $releases=Invoke-RestMethod -UseBasicParsing -Uri 'https://nodejs.org/dist/index.json'
    $release=@($releases | Where-Object {$_.version -match '^v24\.'} | Select-Object -First 1)
    Require ($release.Count -eq 1) 'Node.js 24 release not found.'
    $arch='x64'
    if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') {$arch='arm64'}
    $file='node-' + $release[0].version + '-win-' + $arch + '.zip'
    $uri='https://nodejs.org/dist/' + $release[0].version + '/'
    $zip=Join-Path $temp $file
    Download ($uri + $file) $zip
    $sums=(Invoke-WebRequest -Uri ($uri + 'SHASUMS256.txt') -UseBasicParsing).Content
    $line=@(($sums -split [char]10) | Where-Object {$_ -match ([regex]::Escape($file) + '\s*$')} | Select-Object -First 1)
    Require ($line.Count -eq 1) 'Unable to validate official Node.js checksum.'
    $expected=($line[0].Trim() -split '\s+')[0]
    $actual=(Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash
    Require ([string]::Equals($expected,$actual,[StringComparison]::OrdinalIgnoreCase)) 'Node.js checksum mismatch.'
    $unzip=Join-Path $temp 'node'
    Expand-Archive -LiteralPath $zip -DestinationPath $unzip
    $dist=@(Get-ChildItem -LiteralPath $unzip -Directory | Where-Object {Test-Path -LiteralPath (Join-Path $_.FullName 'npm.cmd')})
    Require ($dist.Count -eq 1) 'Invalid official Node.js ZIP.'
    $runtime=Join-Path $InstallDir '.runtime'
    New-Item -ItemType Directory -Path $runtime -Force | Out-Null
    $target=Join-Path $runtime 'node'
    Require (-not (Test-Path -LiteralPath $target)) 'An incompatible local Node runtime exists; see docs/WINDOWS.md.'
    Move-Item -LiteralPath $dist[0].FullName -Destination $target
    $node=FindNode
    Require ($null -ne $node) 'Node.js failed to start.'
  }
  $env:PATH=(Split-Path $node.exe -Parent) + ';' + $env:PATH
  Log ('Using Node.js ' + (& $node.exe --version))
  Log '3/4  Installing app dependencies'
  Push-Location $InstallDir
  try {
    if (-not (Test-Path -LiteralPath (Join-Path $InstallDir 'node_modules\pg\package.json'))) {
      & $node.npm ci --ignore-scripts
      Require ($LASTEXITCODE -eq 0) 'npm install failed.'
    } else {Log 'Existing dependencies found'}
    if (-not $PrepareOnly) {
      Log '4/4  Private owner setup'
      if (-not (Test-Path -LiteralPath (Join-Path $InstallDir '.env'))) {
        Log 'Choose language and database, then create your own owner password. QR is optional.'
        & $node.npm run setup
        Require ($LASTEXITCODE -eq 0) 'Setup was cancelled or failed. Existing files were preserved.'
      } else {Log 'Existing .env preserved (no credentials changed)'}
      Start-Process -FilePath (Join-Path $InstallDir 'Start.cmd') -WorkingDirectory $InstallDir
      $port=3000
      $line=@(Get-Content -LiteralPath (Join-Path $InstallDir '.env') | Where-Object {$_ -match '^PORT=\d+$'} | Select-Object -First 1)
      if($line.Count -gt 0) {$port=[int]$line[0].Substring(5)}
      $url='http://127.0.0.1:' + $port + '/#setup'
      for($i=0;$i -lt 30;$i++){
        Start-Sleep -Seconds 1
        try {
          $res=Invoke-WebRequest -UseBasicParsing -Uri ('http://127.0.0.1:' + $port + '/') -TimeoutSec 2
          if($res.StatusCode -eq 200){Start-Process $url;Log ('Ready: ' + $url);break}
        } catch {}
      }
      Log 'If the browser did not open, use the address shown in the server window.'
    } else {Log 'Preflight complete: configuration and server were not started'}
  } finally {Pop-Location}
} catch {
  Write-Host ('[Campaign Gate] Installation stopped: ' + $_.Exception.Message) -ForegroundColor Red
  Write-Host 'Help: https://github.com/naderalawadii/campaign-gate/blob/main/docs/WINDOWS.md'
  exit 1
} finally {
  if (Test-Path -LiteralPath $temp) {Remove-Item -LiteralPath $temp -Force -Recurse -ErrorAction SilentlyContinue}
}
