# Invoker in Deadlock: installs what the mod needs, builds the Dota heroes
# from this PC's own Dota 2 install, and starts Deadlock with the mod.
#
# The release ships only the mod's code and tools. Valve's models, effects,
# icons and voice lines are made here, from the player's own copy of Dota 2,
# and never leave this PC. The .cmd files next to the mod folder run this:
#
#   Play.cmd                     install (first time), then play
#   Host for friends.cmd         the same, and print a join code for friends
#   Join a friend.cmd            the same, then join a friend's join code
#   Remove from Deadlock.cmd     take the mod's files out of Deadlock again
#
# Everything it does is logged to mod\.setup\setup.log.
param(
  [ValidateSet('play', 'host', 'join', 'unmount', 'rebuild', 'build')][string]$Mode = 'play',
  [string]$Code = ''
)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$mod = Split-Path -Parent $PSScriptRoot
$state = Join-Path $mod '.setup'
New-Item -ItemType Directory -Force $state | Out-Null
$release = Get-Content (Join-Path $PSScriptRoot 'release.json') -Raw | ConvertFrom-Json

function Say([string]$text) { Write-Host ''; Write-Host "==> $text" -ForegroundColor Cyan }
function Note([string]$text) { Write-Host "    $text" }
function Stop-Setup([string]$text) {
  Write-Host ''
  Write-Host $text -ForegroundColor Yellow
  exit 2
}

# Native programs write progress to stderr; under 'Stop', Windows PowerShell
# would treat that as a failure, so they run under 'Continue' and are judged
# by their exit code.
function Invoke-Program([string]$what, [scriptblock]$run) {
  $old = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try { & $run } finally { $ErrorActionPreference = $old }
  if ($LASTEXITCODE -ne 0) { throw "$what failed (exit code $LASTEXITCODE)" }
}

# --- Steam: where Deadlock and Dota 2 are installed ---------------------------

function Find-SteamApp([string]$id) {
  $steam = (Get-ItemProperty 'HKCU:\Software\Valve\Steam' -ErrorAction SilentlyContinue).SteamPath
  if (-not $steam) { return $null }
  $libraries = @($steam)
  $vdf = Join-Path $steam 'steamapps\libraryfolders.vdf'
  if (Test-Path $vdf) {
    $libraries += [regex]::Matches((Get-Content $vdf -Raw), '"path"\s+"([^"]+)"') | ForEach-Object { $_.Groups[1].Value -replace '\\\\', '\' }
  }
  foreach ($library in ($libraries | Select-Object -Unique)) {
    $acf = Join-Path $library "steamapps\appmanifest_$id.acf"
    if (-not (Test-Path $acf)) { continue }
    $text = Get-Content $acf -Raw
    $dir = [regex]::Match($text, '"installdir"\s+"([^"]+)"').Groups[1].Value
    $flags = [int]([regex]::Match($text, '"StateFlags"\s+"(\d+)"').Groups[1].Value)
    return [pscustomobject]@{ Dir = (Join-Path $library "steamapps\common\$dir"); Installed = (($flags -band 4) -ne 0) }
  }
  return $null
}

function Find-Games {
  Say 'Looking for Deadlock and Dota 2 in Steam'
  $deadlock = Find-SteamApp '1422450'
  if (-not $deadlock -or -not (Test-Path (Join-Path $deadlock.Dir 'game\citadel\pak01_dir.vpk'))) {
    Start-Process 'steam://install/1422450'
    Stop-Setup 'Deadlock is not installed. Steam is opening its install page; run this again once it has downloaded.'
  }
  $dota = Find-SteamApp '570'
  $dotaVpk = if ($dota) { Join-Path $dota.Dir 'game\dota\pak01_dir.vpk' } else { '' }
  if (-not $dota -or -not $dota.Installed -or -not (Test-Path $dotaVpk)) {
    Start-Process 'steam://install/570'
    Stop-Setup ("Dota 2 is needed: the heroes' models, effects and voices are built from your own copy of it.`n" +
      "Steam is opening its install page (it's free, about 40 GB). Run this again once it has finished downloading.`n" +
      'You never have to play it, and you can uninstall it after the first setup.')
  }
  $env:DEADLOCK_DIR = $deadlock.Dir
  $env:DEADLOCK_VPK = Join-Path $deadlock.Dir 'game\citadel\pak01_dir.vpk'
  $env:DOTA_VPK = $dotaVpk
  Note "Deadlock: $($deadlock.Dir)"
  Note "Dota 2:   $($dota.Dir)"
}

function Assert-DeadlockClosed {
  if (Get-Process -Name 'deadlock' -ErrorAction SilentlyContinue) {
    Stop-Setup 'Deadlock is running. Close it, then run this again (the mod copies its files into Deadlock before it starts).'
  }
}

# --- The tools ----------------------------------------------------------------

$modlock = Join-Path $env:LOCALAPPDATA 'Programs\modlock\modlock.exe'

function Install-Modlock {
  $want = [version]($release.modlock.TrimStart('v'))
  $have = $null
  if (Test-Path $modlock) {
    $line = & $modlock --version
    if ($line -match 'v?(\d+\.\d+\.\d+)') { $have = [version]$Matches[1] }
  }
  if ($have -and $have -ge $want) { return }
  Say "Installing modlock $($release.modlock) (runs the mod's server)"
  $env:MODLOCK_VERSION = $release.modlock
  Invoke-RestMethod 'https://raw.githubusercontent.com/paralin/modlock/master/install.ps1' | Invoke-Expression
}

function Install-Tools {
  $tools = if ($env:MODLOCK_TOOLS_DIR) { $env:MODLOCK_TOOLS_DIR } else { Join-Path $HOME 'modlock-tools' }
  # The toolkit needs a plain path (ASCII, no % ! or quotes).
  if ($tools -notmatch '^[ -~]+$' -or $tools -match '[%!"]') { $tools = Join-Path $env:SystemDrive 'modlock-tools' }
  $env:MODLOCK_TOOLS_DIR = $tools
  $env:Path = "$env:USERPROFILE\.local\bin;$env:Path"
  if (-not (Test-Path (Join-Path $tools 'game\bin\win64\resourcecompiler.exe'))) {
    Say "Installing Modlock Tools into $tools (Deadlock's compiler)"
    Note 'This takes a while: about 3 GB, or 40 GB when Deadlock is on another drive.'
    Note 'It downloads a few of Deadlock''s files with your Steam account: when it shows a QR code,'
    Note 'scan it with the Steam app on your phone (Steam Guard > scan a QR code).'
    Invoke-RestMethod 'https://raw.githubusercontent.com/paralin/modlock-sdk/master/install.ps1' | Invoke-Expression
  }
  if (-not (Get-Command uv -ErrorAction SilentlyContinue)) {
    Invoke-RestMethod 'https://astral.sh/uv/install.ps1' | Invoke-Expression
  }
  $old = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  $python = & uv python find 3.14 2>$null
  if ($LASTEXITCODE -ne 0 -or -not $python) {
    & uv python install 3.14
    $python = & uv python find 3.14
  }
  $ErrorActionPreference = $old
  if (-not $python) { throw 'could not get Python 3.14 from uv' }
  $env:PYTHON = "$python".Trim()
  Note "Modlock Tools: $tools"
}

function Install-Node {
  $node = Get-Command node -ErrorAction SilentlyContinue
  if ($node) {
    $version = & node --version
    if ($version -match '^v(\d+)\.' -and [int]$Matches[1] -ge 22) { return }
  }
  $dir = Join-Path $state 'node'
  $exe = Get-ChildItem $dir -Filter node.exe -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
  if (-not $exe) {
    Say 'Downloading Node.js (runs the build scripts; kept inside the mod folder)'
    $index = Invoke-RestMethod 'https://nodejs.org/dist/index.json'
    $pick = $index | Where-Object { $_.lts -and $_.version -like 'v24.*' -and $_.files -contains 'win-x64-zip' } | Select-Object -First 1
    if (-not $pick) { throw 'no Node.js 24 download found at nodejs.org' }
    $name = "node-$($pick.version)-win-x64.zip"
    $zip = Join-Path $state $name
    Invoke-WebRequest "https://nodejs.org/dist/$($pick.version)/$name" -OutFile $zip -UseBasicParsing
    $sums = Invoke-RestMethod "https://nodejs.org/dist/$($pick.version)/SHASUMS256.txt"
    $line = ($sums -split "`n") | Where-Object { $_ -match "\s$([regex]::Escape($name))\s*$" } | Select-Object -First 1
    $want = ($line -split '\s+')[0]
    if (-not $want -or (Get-FileHash $zip -Algorithm SHA256).Hash -ne $want.ToUpper()) {
      Remove-Item $zip
      throw "the Node.js download did not match its checksum"
    }
    Expand-Archive $zip $dir
    Remove-Item $zip
    $exe = Get-ChildItem $dir -Filter node.exe -Recurse | Select-Object -First 1
  }
  $env:Path = "$($exe.DirectoryName);$env:Path"
}

# --- Building the heroes from Dota 2 ------------------------------------------

function Build-Heroes([bool]$force) {
  $stamp = Join-Path $state 'built.json'
  if (-not $force -and (Test-Path $stamp)) {
    $built = Get-Content $stamp -Raw | ConvertFrom-Json
    if ($built.version -eq $release.version -and $built.tools -eq $env:MODLOCK_TOOLS_DIR) { return }
  }
  Say "Building $($release.heroes) heroes from your Dota 2 files"
  Note 'The first time takes 20-40 minutes: it exports every model, effect, icon and voice line'
  Note 'from Dota 2 and compiles them for Deadlock. Later starts skip this.'
  Push-Location $mod
  try {
    # Splatting needs a variable: @(...) would pass the list as one argument.
    $models = @($release.models)
    & (Join-Path $mod 'assets\build.ps1') @models -NoScaffold -NoMount
    Invoke-Program 'the voice lines (scripts\voice.mjs)' { node scripts\voice.mjs }
    # After the voice lines: they build the sound manifest these are added to.
    Invoke-Program 'the spell sounds (scripts\dotasounds.mjs)' { node scripts\dotasounds.mjs }
    Say 'Building the mod'
    Invoke-Program 'modlock build' { & $modlock build $mod }
  } finally {
    Pop-Location
  }
  @{ version = $release.version; tools = $env:MODLOCK_TOOLS_DIR; at = (Get-Date).ToString('s') } | ConvertTo-Json | Set-Content $stamp -Encoding utf8
}

function Mount-Mod {
  Say 'Copying the heroes into Deadlock'
  Invoke-Program 'copying into Deadlock (scripts\mount.mjs)' { node (Join-Path $mod 'scripts\mount.mjs') mount }
}

# --- Main ---------------------------------------------------------------------

Start-Transcript -Path (Join-Path $state 'setup.log') -Append | Out-Null
try {
  Write-Host "Invoker in Deadlock $($release.version)" -ForegroundColor Green
  Find-Games
  Install-Node
  if ($Mode -eq 'unmount') {
    Assert-DeadlockClosed
    Invoke-Program 'removing from Deadlock' { node (Join-Path $mod 'scripts\mount.mjs') unmount }
    Say 'Removed. Deadlock is back to normal; Play.cmd puts the mod back.'
    exit 0
  }
  Assert-DeadlockClosed
  Install-Modlock
  Install-Tools
  Build-Heroes ($Mode -eq 'rebuild')
  if ($Mode -eq 'build') { exit 0 }
  Mount-Mod

  Push-Location $mod
  switch ($Mode) {
    'join' {
      if (-not $Code) { $Code = Read-Host 'Join code (from your friend''s window)' }
      Say 'Joining your friend: Deadlock starts once you are in'
      & $modlock join $Code
    }
    'host' {
      Say 'Starting Deadlock with the mod; send your friends the join code it prints'
      Note 'Keep this window open while you play. Type /help in the game chat for the commands.'
      & $modlock play --host
    }
    default {
      Say 'Starting Deadlock with the mod'
      Note 'Keep this window open while you play. Type /help in the game chat for the commands.'
      Note 'Before a normal Deadlock match, run "Remove from Deadlock.cmd".'
      & $modlock play
    }
  }
  Pop-Location
} catch {
  Write-Host ''
  Write-Host "Setup stopped: $($_.Exception.Message)" -ForegroundColor Red
  Write-Host "The full log is $(Join-Path $state 'setup.log'); send it to whoever gave you the mod." -ForegroundColor Red
  exit 1
} finally {
  Stop-Transcript | Out-Null
}
