# Play: copies the compiled models into Deadlock, then starts the game with a
# local server running the mod. Saving a .ts file reloads it.
#
#   .\play.ps1             play
#   .\play.ps1 -Server     server only; join from Deadlock's console: connect 127.0.0.1:27067
#   .\play.ps1 -Unmount    take the models out of Deadlock again (do this before normal matches)
param([switch]$Server, [switch]$Unmount)
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $MyInvocation.MyCommand.Path)
$modlock = Join-Path $env:LOCALAPPDATA 'Programs\modlock\modlock.exe'

if ($Unmount) {
  node scripts\mount.mjs unmount
  exit $LASTEXITCODE
}

# Copy the compiled models in on every start (26 MB, a second or two), so
# heroes built with assets\build.ps1 -NoMount while the game was open land too.
node scripts\mount.mjs mount
if ($LASTEXITCODE -ne 0) { throw 'mount failed: is Deadlock still open? (or run .\assets\build.ps1 first)' }

if ($Server) { & $modlock dev --no-game } else { & $modlock dev }
