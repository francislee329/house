@echo off
setlocal enabledelayedexpansion

REM ============================================
REM  HK Flat Value Finder - Windows Launcher
REM  Dashboard first, scraping last (skip if today)
REM ============================================

REM Create .venv if missing
if not exist ".venv\Scripts\python.exe" (
    echo Creating .venv...
    uv venv .venv --clear
)

uv sync --extra serve3d
echo ============================================
echo   HK Flat Value Finder - Starting All
echo ============================================

REM Kill any existing processes on port 8000, 3000, and 8001
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :8000 ^| findstr LISTENING') do taskkill /f /pid %%a >nul 2>&1
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :3000 ^| findstr LISTENING') do taskkill /f /pid %%a >nul 2>&1
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :8001 ^| findstr LISTENING') do taskkill /f /pid %%a >nul 2>&1

echo.
echo [1/4] Starting API server (port 8000, auto-reload)...
start "HKFlat-API" cmd /k "cd /d %~dp0 && uv run uvicorn src.api.main:app --host 0.0.0.0 --port 8000 --reload"

echo.
echo [2/4] Starting Frontend (port 3000)...
start "HKFlat-Frontend" cmd /k "cd /d %~dp0frontend && npm run dev"

echo.
echo [3/4] Starting Floor Plan 3D Server (port 8001)...
start "HKFlat-3D" cmd /k "cd /d %~dp0 && uv run python -m uvicorn src.api.floorplan3d_integration:app --host 127.0.0.1 --port 8001"

echo.
echo ============================================
echo   Dashboard started!
echo   API:           http://localhost:8000
echo   Frontend:      http://localhost:3000
echo   Floor Plan 3D: http://localhost:8001
echo ============================================
echo.
echo Press any key to open in browser...
pause >nul
start http://localhost:3000

REM Check if data was already scraped today
echo.
echo [4/4] Checking if data needs scraping...
uv run python -c "from pathlib import Path; from datetime import date; stamp=Path('data/.last_scrape'); today=date.today().isoformat(); exit(0 if stamp.exists() and stamp.read_text().strip()==today else 1)" 2>nul
if %errorlevel%==0 (
    echo   Data already scraped today - skipping.
) else (
    echo   Scraping data...
    uv run python -m src.scrapers.seed_data --update
    uv run python -c "from pathlib import Path; from datetime import date; Path('data/.last_scrape').write_text(date.today().isoformat())"
    echo   Done.
)
