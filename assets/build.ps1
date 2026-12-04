# Imports Dota heroes' models into Deadlock: export, prepare, compile, mount.
#
#   .\assets\build.ps1 natures_prophet     export from Dota (first time), then build
#   .\assets\build.ps1 puck brewmaster     just these heroes
#   .\assets\build.ps1                     every hero already imported
#   .\assets\build.ps1 puck -Export        export again, replacing the exported files
#   .\assets\build.ps1 -NoMount            compile only (do this while Deadlock is open;
#                                          .\play.ps1 copies the models in at the next start)
#   .\assets\build.ps1 -ForceMaterials     redo materials that already exist
#
# Heroes go by Dota's model folder (furion, nevermore, zuus, ...); common names
# work too (natures_prophet, shadow_fiend, zeus), see $aliases. The export is
# tools/dota-export export-model, the same decompile as Source 2 Viewer's
# "Decompile & export" on models/heroes/<hero>/, read straight from Dota's pak.
# A hand export from Source 2 Viewer into the folder below works as well.
#   ~/modlock-tools/content/citadel_addons/invoker/models/heroes/<hero>/
#
# Steps per hero (assets/prepare_hero.py): classify the exported models, merge
# the body parts into <hero>_full.vmdl, strip the lean layers, convert the
# materials, write .prepared.json. Then compile what it lists with the Modlock
# Tools resourcecompiler, write core/models.gen.ts (scripts/catalog.mjs), and
# copy the addon into Deadlock/game/citadel/invoker_local (scripts/mount.mjs).
# Nothing here goes into git: Valve owns these assets.
param(
  # Every bare word is a hero (build.ps1 puck brewmaster), not only the first.
  [Parameter(ValueFromRemainingArguments = $true)][string[]]$Heroes = @(),
  # -NoScaffold builds models only: no heroes/<hero> (a variant like tiny_04).
  [switch]$NoMount, [switch]$ForceMaterials, [switch]$Export, [switch]$NoScaffold
)
$ErrorActionPreference = 'Stop'

# MODLOCK_TOOLS_DIR, PYTHON: where Modlock Tools and Python are, when not
# ~/modlock-tools and `python` (release/setup.ps1 sets them).
$sdk = if ($env:MODLOCK_TOOLS_DIR) { $env:MODLOCK_TOOLS_DIR } else { Join-Path $HOME 'modlock-tools' }
$python = if ($env:PYTHON) { $env:PYTHON } else { 'python' }
$addon = Join-Path $sdk 'content\citadel_addons\invoker'
$modelsDir = Join-Path $addon 'models\heroes'
$compiler = Join-Path $sdk 'game\bin\win64\resourcecompiler.exe'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$toolDir = Join-Path $here '..\tools\dota-export'
$exporter = Join-Path $toolDir 'bin\dota-export.exe'

# Names players use -> Dota's model folder. Folders not listed here are used as given;
# `tools\dota-export\bin\dota-export.exe list models/heroes/` shows them all.
$aliases = @{
  natures_prophet = 'furion'; prophet = 'furion'; np = 'furion'
  shadow_fiend = 'nevermore'; sf = 'nevermore'
  zeus = 'zuus'
  clockwerk = 'rattletrap'
  timbersaw = 'shredder'
  windranger = 'windrunner'
  outworld_destroyer = 'obsidian_destroyer'; outworld_devourer = 'obsidian_destroyer'
  lifestealer = 'life_stealer'
  magnus = 'magnataur'
  necrophos = 'necrolyte'
  io = 'wisp'
  underlord = 'abyssal_underlord'
  queen_of_pain = 'queenofpain'; qop = 'queenofpain'
  anti_mage = 'antimage'; am = 'antimage'
  vengeful_spirit = 'vengeful'
  treant = 'treant_protector'
  templar_assassin = 'lanaya'
  naga_siren = 'siren'
  bloodseeker = 'blood_seeker'
  witch_doctor = 'witchdoctor'
  shadow_shaman = 'shadowshaman'
  winter_wyvern = 'winterwyvern'
  nyx_assassin = 'nerubian_assassin'
  riki = 'rikimaru'
  drow_ranger = 'drow'
  gyrocopter = 'gyro'
  tiny = 'tiny_04'  # fully grown; its tree variant borrows tiny_01's tree (build tiny_01 -NoScaffold first)
}

# Dota model folders outside models/heroes/: units the mod puts in the world
# (the lane creeps), not heroes. Each exports to the same path in the addon,
# builds like a hero's folder, and is never scaffolded as a playable hero.
$otherFolders = [ordered]@{
  creep_2021_radiant = 'models/creeps/lane_creeps/creep_2021_radiant'
  creep_2021_dire = 'models/creeps/lane_creeps/creep_2021_dire'
  roshan = 'models/creeps/roshan'
}
function Get-DotaFolder([string]$name) { if ($otherFolders.Contains($name)) { $otherFolders[$name] } else { "models/heroes/$name" } }
function Get-LocalFolder([string]$name) { Join-Path $addon ((Get-DotaFolder $name).Replace('/', '\')) }

# 0. The exporter: built the first time, and again whenever its source changed.
#    A release ships it built, without its source.
$built = Get-Item $exporter -ErrorAction SilentlyContinue
$hasSource = Test-Path (Join-Path $toolDir 'dota-export.csproj')
if ($hasSource) { $source = Get-Item (Join-Path $toolDir 'Program.cs'), (Join-Path $toolDir 'dota-export.csproj') | Sort-Object LastWriteTime | Select-Object -Last 1 }
if (-not $built -or ($hasSource -and $built.LastWriteTime -lt $source.LastWriteTime)) {
  dotnet build -c Release -o (Join-Path $toolDir 'bin') (Join-Path $toolDir 'dota-export.csproj')
  if ($LASTEXITCODE -ne 0) { throw 'building tools/dota-export failed' }
}

if ($Heroes.Count -eq 0) {
  $Heroes = @(Get-ChildItem $modelsDir -Directory | ForEach-Object Name)
  $Heroes += @($otherFolders.Keys | Where-Object { Test-Path (Join-Path (Get-LocalFolder $_) '.prepared.json') })
}
$Heroes = $Heroes | ForEach-Object {
  $key = $_.ToLower() -replace "[ '\-]+", '_'
  if ($aliases.ContainsKey($key)) { $aliases[$key] } else { $key }
}
$failed = @()
foreach ($hero in $Heroes) {
  Write-Host "=== $hero" -ForegroundColor Cyan
  # 0b. Export from Dota's pak when the hero isn't here yet (or -Export asks again).
  $folder = Get-LocalFolder $hero
  $dotaFolder = Get-DotaFolder $hero
  if ($Export -or -not (Test-Path (Join-Path $folder '*.vmdl'))) {
    $exportArgs = @('export-model', $addon)
    if ($Export) { $exportArgs += '--force' }
    & $exporter @exportArgs "$dotaFolder/" | Where-Object { $_ -match '^(wrote|kept|MISSING)' }
    if ($LASTEXITCODE -ne 0) { throw "no Dota models under $dotaFolder/ (see: $exporter list models/heroes/)" }
  }
  # 1. Prepare: merge, strip, materials, manifest.
  $prepArgs = @((Join-Path $here 'prepare_hero.py'), (Split-Path $folder -Parent), $hero, '--content-root', $addon)
  if ($ForceMaterials) { $prepArgs += '--force-materials' }
  & $python -I @prepArgs
  if ($LASTEXITCODE -ne 0) { throw "prepare_hero.py failed on $hero" }

  # 2. Compile. The schema flag is required: the Modlock Tools compiler is
  #    built against a slightly different schema and aborts without it.
  $manifest = Get-Content (Join-Path $folder '.prepared.json') -Raw | ConvertFrom-Json
  foreach ($rel in $manifest.compile) {
    $file = Join-Path $addon $rel
    $log = & $compiler -danger_mode_ignore_schema_mismatches -game (Join-Path $sdk 'game\citadel') -i $file -nop4 -f 2>&1
    $code = $LASTEXITCODE
    $warnings = $log | Select-String 'RESOURCE COMPILE (WARNING|ERROR)|Material .* not found|missing' | ForEach-Object { $_.Line.Trim() } | Sort-Object -Unique
    if ($code -ne 0) {
      $failed += $rel
      Write-Host "  FAILED $rel" -ForegroundColor Red
      $log | Select-Object -Last 15 | ForEach-Object { Write-Host "    $_" }
    } else {
      Write-Host "  compiled $rel"
      $warnings | Select-Object -First 5 | ForEach-Object { Write-Host "    $_" -ForegroundColor Yellow }
    }
  }
}
if ($failed.Count) { throw "resourcecompiler failed on: $($failed -join ', ')" }

# 3. The catalogue the mod's code reads model paths and sequences from.
node (Join-Path $here '..\scripts\catalog.mjs')
if ($LASTEXITCODE -ne 0) { throw 'scripts/catalog.mjs failed' }

# 3b. Every hero model is playable: a hero without code under heroes/ gets
#     scaffolded from Dota's data (its real kit as placeholders, /hero <name>),
#     and the ability icons it names are compiled into the mod.
#     new-hero.mjs leaves existing heroes alone. A failure here only warns.
$ErrorActionPreference = 'Continue'
foreach ($hero in $Heroes) {
  if ($otherFolders.Contains($hero)) { continue }
  $manifest = Get-Content (Join-Path (Get-LocalFolder $hero) '.prepared.json') -Raw | ConvertFrom-Json
  if ($manifest.models.$hero.kind -ne 'hero') { continue }
  if ($NoScaffold) { continue }
  node (Join-Path $here '..\scripts\new-hero.mjs') $hero --from-dota
  if ($LASTEXITCODE -ne 0) { Write-Host "  could not scaffold heroes/$hero (see above); the model still built" -ForegroundColor Yellow }
}
node (Join-Path $here '..\scripts\icons.mjs')
# Each hero's Dota attack (melee or ranged, damage, pace, projectile), and the
# Dota particles the spells name (dotaFx paths under heroes/).
$heroOnly = @($Heroes | Where-Object { -not $otherFolders.Contains($_) })
if ($heroOnly.Count -gt 0) { node (Join-Path $here '..\scripts\attacks.mjs') @heroOnly }
if ($heroOnly.Count -gt 0 -and $LASTEXITCODE -ne 0) { Write-Host '  scripts/attacks.mjs failed; heroes keep their last attack data' -ForegroundColor Yellow }
node (Join-Path $here '..\scripts\particles.mjs') --code
if ($LASTEXITCODE -ne 0) { Write-Host '  scripts/particles.mjs failed; spells fall back to Deadlock effects' -ForegroundColor Yellow }
# And the Dota sounds the spells name (dotaSound).
node (Join-Path $here '..\scripts\dotasounds.mjs')
if ($LASTEXITCODE -ne 0) { Write-Host '  scripts/dotasounds.mjs failed; spells fall back to Deadlock sounds' -ForegroundColor Yellow }

# 4. Copy into the game and add the search path (idempotent).
if (-not $NoMount) {
  node (Join-Path $here '..\scripts\mount.mjs') mount
  if ($LASTEXITCODE -ne 0) { throw 'mount failed (is Deadlock open? files it has loaded are locked; use -NoMount, close it, then mount)' }
}
