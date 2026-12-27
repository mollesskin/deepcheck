#!/usr/bin/env bash
# Installs what is missing, starts DeepCheck and opens it in the browser.
set -e
cd "$(dirname "$0")"

if [ ! -x venv/bin/python ]; then
  PY=""
  for p in python3.14 python3.13 python3.12 python3.11 python3.10 python3; do
    if command -v "$p" >/dev/null && "$p" -c "import sys; sys.exit(sys.version_info < (3, 10))" 2>/dev/null; then
      PY="$p"; break
    fi
  done
  if [ -z "$PY" ]; then
    echo "Python 3.10 or newer is needed. Install it from https://www.python.org/downloads/ and run this again."
    exit 1
  fi
  echo "Creating the Python environment (first start only)..."
  "$PY" -m venv venv
fi

if ! venv/bin/python -c "import fastapi, uvicorn, multipart, PIL, torch, torchvision, transformers" 2>/dev/null; then
  echo "Installing packages (first start only, this can take several minutes)..."
  venv/bin/python -m pip install --upgrade pip
  venv/bin/python -m pip install -r backend/requirements.txt
fi

# Take the first free port, starting from 8000.
PORT="$(venv/bin/python - "${PORT:-8000}" <<'PY'
import socket, sys
first = int(sys.argv[1])
for port in range(first, first + 20):
    with socket.socket() as probe:
        probe.settimeout(0.5)
        if probe.connect_ex(("127.0.0.1", port)) != 0:
            print(port)
            break
PY
)"
URL="http://127.0.0.1:$PORT"

# The full archive carries the models in the "models" folder, so nothing is downloaded.
if [ -d models/hub ]; then
  export HF_HOME="$PWD/models" HF_HUB_OFFLINE=1
  echo "Starting DeepCheck with the models from this folder."
else
  echo "Starting DeepCheck. The first start also downloads the models (about 1.2 GB)."
fi
echo "The site will open by itself: $URL   To stop it press Ctrl+C."

# Open the browser once the server answers.
if [ -z "$NO_BROWSER" ]; then
  (
    for _ in $(seq 1 1800); do
      if curl -sf -m 2 "$URL/health" >/dev/null 2>&1; then
        if command -v open >/dev/null; then open "$URL"; else xdg-open "$URL" >/dev/null 2>&1; fi
        break
      fi
      kill -0 $$ 2>/dev/null || break
      sleep 1
    done
  ) &
fi

cd backend
exec ../venv/bin/python -m uvicorn main:app --host 127.0.0.1 --port "$PORT"
