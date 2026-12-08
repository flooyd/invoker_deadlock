# Builds the downloads players get: the work is scripts/release.mjs (Windows
# and Linux), which writes dist\InvokerDeadlock-<version>-windows.zip and
# dist\InvokerDeadlock-<version>-linux.tar.gz.
#
#   .\scripts\release.ps1              both
#   .\scripts\release.ps1 windows      one of them
$ErrorActionPreference = 'Stop'
node (Join-Path $PSScriptRoot 'release.mjs') @args
if ($LASTEXITCODE -ne 0) { throw "scripts/release.mjs failed (exit code $LASTEXITCODE)" }
