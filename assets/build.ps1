# Imports Dota heroes' models into Deadlock: export, prepare, compile, mount.
# The build itself is assets/build.mjs (Windows and Linux); this passes the
# PowerShell spellings through, for release/setup.ps1 and old habits.
#
#   .\assets\build.ps1 natures_prophet     export from Dota (first time), then build
#   .\assets\build.ps1 puck brewmaster     just these heroes
#   .\assets\build.ps1                     every hero already imported
#   .\assets\build.ps1 puck -Export        export again, replacing the exported files
#   .\assets\build.ps1 -NoMount            compile only (do this while Deadlock is open)
#   .\assets\build.ps1 -ForceMaterials     redo materials that already exist
#   .\assets\build.ps1 tiny_01 -NoScaffold models only: no heroes/<hero>
param(
  [Parameter(ValueFromRemainingArguments = $true)][string[]]$Heroes = @(),
  [switch]$NoMount, [switch]$ForceMaterials, [switch]$Export, [switch]$NoScaffold
)
$ErrorActionPreference = 'Stop'
$flags = @()
if ($NoMount) { $flags += '--no-mount' }
if ($ForceMaterials) { $flags += '--force-materials' }
if ($Export) { $flags += '--export' }
if ($NoScaffold) { $flags += '--no-scaffold' }
node (Join-Path $PSScriptRoot 'build.mjs') @Heroes @flags
if ($LASTEXITCODE -ne 0) { throw "assets/build.mjs failed (exit code $LASTEXITCODE)" }
