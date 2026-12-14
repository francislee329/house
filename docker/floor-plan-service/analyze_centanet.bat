@echo off
chcp 65001 >nul
echo ============================================
echo   嘉匯 中原戶型圖分析
echo ============================================
echo.

where ollama >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Ollama not found!
    pause
    exit /b 1
)

curl -s http://localhost:11434/api/tags >nul 2>&1
if %errorlevel% neq 0 (
    echo Starting Ollama...
    start "" ollama serve
    timeout /t 5 >nul
)

echo Running analysis (5-15 min)...
echo.
uv run --with Pillow --with httpx "%~dp0analyze_centanet.py"

echo.
echo ============================================
echo   Done! Check centanet_report.json
echo ============================================
pause
