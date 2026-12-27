@echo off
rem Installs what is missing and starts DeepCheck on http://127.0.0.1:8000
cd /d "%~dp0"
if exist venv\Scripts\python.exe goto packages
python -c "import sys; sys.exit(sys.version_info < (3, 10))" 2>nul
if errorlevel 1 (
  echo Python 3.10 or newer is needed. Install it from https://www.python.org/downloads/
  echo Tick "Add python.exe to PATH" in the installer, then run this file again.
  pause
  exit /b 1
)
echo Creating the Python environment, first start only...
python -m venv venv
:packages
venv\Scripts\python -c "import fastapi, uvicorn, multipart, PIL, torch, torchvision, transformers" 2>nul
if errorlevel 1 (
  echo Installing packages, first start only. This can take several minutes...
  venv\Scripts\python -m pip install -r backend\requirements.txt
)
if exist models\hub (
  set "HF_HOME=%~dp0models"
  set "HF_HUB_OFFLINE=1"
) else (
  echo The first start also downloads the models, about 1.2 GB.
)
echo When you see "startup complete", open http://127.0.0.1:8000
cd backend
..\venv\Scripts\python -m uvicorn main:app --host 127.0.0.1 --port 8000
pause
