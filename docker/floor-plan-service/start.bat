@echo off
chcp 65001 >nul
echo ============================================
echo   Floor Plan Analysis Service - Windows
echo ============================================
echo.

:: Check uv
where uv >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] uv not found!
    echo.
    echo Installing uv...
    powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"
    set PATH=%USERPROFILE%\.local\bin;%PATH%
)

:: Check Ollama
where ollama >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Ollama not found!
    echo.
    echo Please install Ollama first:
    echo   https://ollama.com/download/windows
    echo.
    pause
    exit /b 1
)

echo [1/3] Checking Ollama...
ollama --version

:: Start Ollama if not running
curl -s http://localhost:11434/api/tags >nul 2>&1
if %errorlevel% neq 0 (
    echo Starting Ollama server...
    start "" ollama serve
    timeout /t 5 >nul
)

:: Check LLaVA model
echo [2/3] Checking LLaVA model...
ollama list 2>nul | findstr /i "llava" >nul
if %errorlevel% neq 0 (
    echo LLaVA not found. Pulling llava:7b (may take a few minutes^)...
    ollama pull llava:7b
)

echo [3/3] Starting API server...
echo.
echo ============================================
echo   API running at http://localhost:8080
echo   Press Ctrl+C to stop
echo ============================================
echo.
uv run --with "fastapi[all]" --with uvicorn --with python-multipart --with Pillow --with httpx %~dp0server.py
pause
