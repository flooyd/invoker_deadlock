# Builds the release zip players download: dist\InvokerDeadlock-<version>.zip.
#
#   .\scripts\release.ps1
#
# It holds the mod's code, the build scripts, the Dota exporter (built
# self-contained, so players need no .NET) and release\ (setup.ps1, the .cmd
# launchers, README.txt). No Valve file goes in: players build those from
# their own Dota 2 (release\setup.ps1), and the check at the end refuses the
# zip if any model, texture, particle or sound slipped in.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
Set-Location $root

$version = (Get-Content mod.json -Raw | ConvertFrom-Json).version
$modlockExe = Join-Path $env:LOCALAPPDATA 'Programs\modlock\modlock.exe'
if ((& $modlockExe --version) -notmatch '(v\d+\.\d+\.\d+)') { throw 'could not read the modlock version' }
$modlockVersion = $Matches[1]

# The model folders build.ps1 prepares (tiny_01 before tiny_04, which borrows
# its tree), from this PC's build.
$tools = if ($env:MODLOCK_TOOLS_DIR) { $env:MODLOCK_TOOLS_DIR } else { Join-Path $HOME 'modlock-tools' }
$modelsDir = Join-Path $tools 'content\citadel_addons\invoker\models\heroes'
$models = @(Get-ChildItem $modelsDir -Directory | Where-Object { Test-Path (Join-Path $_.FullName '.prepared.json') } | ForEach-Object Name | Sort-Object)
# And the lane creeps (build.ps1 $otherFolders), which live outside models/heroes.
$creepsDir = Join-Path $tools 'content\citadel_addons\invoker\models\creeps\lane_creeps'
if (Test-Path $creepsDir) { $models += @(Get-ChildItem $creepsDir -Directory | Where-Object { Test-Path (Join-Path $_.FullName '.prepared.json') } | ForEach-Object Name | Sort-Object) }
# And Roshan, whose folder is models/creeps/roshan itself.
if (Test-Path (Join-Path $tools 'content\citadel_addons\invoker\models\creeps\roshan\.prepared.json')) { $models += 'roshan' }
$roster = [regex]::Match((Get-Content heroes\index.ts -Raw), 'heroes: readonly HeroDefinition\[\] = \[([^\]]+)\]').Groups[1].Value
$heroCount = @($roster -split ',' | Where-Object { $_.Trim() }).Count

$name = "InvokerDeadlock-$version"
$stage = Join-Path $root "dist\stage\$name"
if (Test-Path (Join-Path $root 'dist\stage')) { Remove-Item -Recurse -Force (Join-Path $root 'dist\stage') }
$modDir = Join-Path $stage 'mod'
New-Item -ItemType Directory -Force $modDir | Out-Null

Write-Host "==> exporter (self-contained)"
$exporterOut = Join-Path $root 'dist\exporter'
dotnet publish tools\dota-export\dota-export.csproj -c Release -r win-x64 --self-contained -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true -p:DebugType=none -o $exporterOut | Select-Object -Last 1
if ($LASTEXITCODE -ne 0) { throw 'dotnet publish failed' }
# publish leaves its intermediate build beside the dev exporter; it isn't needed.
Remove-Item -Recurse -Force -ErrorAction SilentlyContinue tools\dota-export\bin\Release

Write-Host "==> mod files"
foreach ($f in 'main.ts', 'mod.json', 'tsconfig.json') { Copy-Item $f $modDir }
foreach ($d in 'core', 'heroes', 'hud', 'mobs', 'world', 'test', 'scripts', 'content\layout') {
  $dest = Join-Path $modDir $d
  New-Item -ItemType Directory -Force (Split-Path -Parent $dest) | Out-Null
  Copy-Item -Recurse $d $dest
}
New-Item -ItemType Directory -Force (Join-Path $modDir 'assets'), (Join-Path $modDir 'release'), (Join-Path $modDir 'tools\dota-export\bin') | Out-Null
Copy-Item assets\build.ps1, assets\prepare_hero.py, assets\README.md (Join-Path $modDir 'assets')
Copy-Item release\setup.ps1 (Join-Path $modDir 'release')
Copy-Item (Join-Path $exporterOut 'dota-export.exe') (Join-Path $modDir 'tools\dota-export\bin')
Get-ChildItem $modDir -Recurse -Directory -Filter __pycache__ | Remove-Item -Recurse -Force
foreach ($f in 'Play.cmd', 'Host for friends.cmd', 'Join a friend.cmd', 'Remove from Deadlock.cmd', 'README.txt') {
  Copy-Item (Join-Path 'release' $f) $stage
}
[ordered]@{ version = $version; modlock = $modlockVersion; heroes = $heroCount; models = $models } |
  ConvertTo-Json | Set-Content (Join-Path $modDir 'release\release.json') -Encoding utf8

Write-Host "==> checking for Valve files"
# Code, scripts and text only (plus the exporter, which is ours).
$allowed = '.ts', '.tsx', '.mjs', '.ps1', '.py', '.json', '.md', '.txt', '.cmd', '.xml'
$bad = Get-ChildItem $stage -Recurse -File | Where-Object {
  $_.Name -ne 'dota-export.exe' -and $allowed -notcontains $_.Extension.ToLower()
}
if ($bad) {
  $bad | ForEach-Object { Write-Host "  not allowed: $($_.FullName.Substring($stage.Length + 1))" -ForegroundColor Red }
  throw 'the release holds files that are not code; nothing was zipped'
}
if (Test-Path (Join-Path $modDir 'content\images')) { throw 'content\images (Dota icons) must not ship' }

$zip = Join-Path $root "dist\$name.zip"
if (Test-Path $zip) { Remove-Item -Force $zip }
Compress-Archive -Path $stage -DestinationPath $zip -CompressionLevel Optimal
$files = (Get-ChildItem $stage -Recurse -File).Count
Write-Host ("==> {0} ({1:N0} MB, {2} files, {3} heroes from {4} model folders, modlock {5})" -f $zip, ((Get-Item $zip).Length / 1MB), $files, $heroCount, $models.Count, $modlockVersion) -ForegroundColor Green
