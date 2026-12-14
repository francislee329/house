@echo off
setlocal

REM Telegram OpenCode Bridge for Windows
REM Usage: start_telegram_bridge.bat

set SCRIPT_DIR=%~dp0

REM Kill existing process on port 4096
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :4096 ^| findstr LISTENING 2^>nul') do taskkill /f /pid %%a >nul 2>&1

REM Sync dependencies
call uv sync --quiet 2>nul

if "%1"=="--bg" (
    echo Starting Telegram bridge in background...
    start "TG-Bridge" /min cmd /c "cd /d %SCRIPT_DIR%.. && uv run python %SCRIPT_DIR%telegram_bridge.py >> data\telegram_bridge.log 2>&1"
    echo Bridge started. Log: data\telegram_bridge.log
    echo Stop: taskkill /fi "WINDOWTITLE eq TG-Bridge" /f
) else (
    echo ============================================
    echo   Telegram OpenCode Bridge
    echo   Bot: @kkGDVI863bot
    echo   Ctrl+C to stop
    echo ============================================
    cd /d "%SCRIPT_DIR%.."
    uv run python "%SCRIPT_DIR%telegram_bridge.py"
)
