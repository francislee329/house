@echo off
chcp 65001 >nul
echo ============================================
echo   Install Dependencies
echo ============================================
echo.

:: Check Python
where python >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Python not found!
    echo.
    echo Please install Python 3.10+:
    echo   https://www.python.org/downloads/
    echo.
    pause
    exit /b 1
)

echo Installing Python packages...
uv pip install fastapi uvicorn python-multipart Pillow httpx

echo.
echo Done! Now run start.bat
echo.
pause
