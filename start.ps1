# MediFlow RCM - Startup Script
# Usage: .\start.ps1           (start both services)
#        .\start.ps1 -Backend  (backend only)
#        .\start.ps1 -Frontend (frontend only)
#        .\start.ps1 -Seed     (seed database then start)

param(
    [switch]$Backend,
    [switch]$Frontend,
    [switch]$Seed
)

$PYTHON = "C:/Users/Pradhun/AppData/Local/Microsoft/WindowsApps/python3.13.exe"
$ROOT   = $PSScriptRoot

function Start-Backend {
    Write-Host "[Backend] Starting FastAPI on http://localhost:8000 ..." -ForegroundColor Cyan
    Start-Process powershell -ArgumentList @(
        "-NoExit", "-Command",
        "Set-Location '$ROOT\backend'; & '$PYTHON' -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload"
    )
}

function Start-Frontend {
    Write-Host "[Frontend] Starting Vite on http://localhost:5173 ..." -ForegroundColor Green
    Start-Process powershell -ArgumentList @(
        "-NoExit", "-Command",
        "Set-Location '$ROOT\frontend'; npm run dev"
    )
}

function Invoke-Seed {
    Write-Host "[Seed] Running seed.py against Atlas ..." -ForegroundColor Yellow
    & $PYTHON "$ROOT\backend\seed.py"
    Write-Host "[Seed] Done." -ForegroundColor Yellow
}

# Determine what to run
$runBackend  = $Backend  -or (-not $Backend -and -not $Frontend)
$runFrontend = $Frontend -or (-not $Backend -and -not $Frontend)

if ($Seed) { Invoke-Seed }

if ($runBackend)  { Start-Backend }
Start-Sleep -Milliseconds 500
if ($runFrontend) { Start-Frontend }

Write-Host ""
Write-Host "  Backend  -> http://localhost:8000"        -ForegroundColor White
Write-Host "  Frontend -> http://localhost:5173"        -ForegroundColor White
Write-Host "  API Docs -> http://localhost:8000/docs"   -ForegroundColor White
Write-Host ""
