param([switch]$Zip, [string]$Output = 'desktop/dist/windows-x64')
$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$python = Join-Path $PSScriptRoot '.venv/Scripts/python.exe'
if (-not (Test-Path -LiteralPath $python)) { throw 'Create the desktop virtual environment first.' }
Push-Location $project
try {
    & $python -m PyInstaller --noconfirm --distpath $Output --workpath desktop/build/pyinstaller desktop/Kinetic.spec
    if ($LASTEXITCODE) { throw "PyInstaller exited with $LASTEXITCODE." }
    if ($Zip) {
        & $python -m zipfile -c (Join-Path $Output 'Kinetic-Interface-Windows.zip') (Join-Path $Output 'Kinetic Interface')
        if ($LASTEXITCODE) { throw 'Unable to archive the portable build.' }
    }
} finally {
    Pop-Location
}


