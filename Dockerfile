# Site and API in one container. Port 7860 is the one Hugging Face Spaces expects.
FROM python:3.12-slim

RUN useradd -m -u 1000 user
WORKDIR /app
ENV HF_HOME=/app/models PYTHONUNBUFFERED=1

COPY backend/requirements.txt .
RUN pip install --no-cache-dir torch torchvision --index-url https://download.pytorch.org/whl/cpu \
 && pip install --no-cache-dir -r requirements.txt

COPY backend backend
# Download the models while building, so the container starts without the network.
RUN cd backend && python -c "from detectors import load_all; load_all()" \
 && chown -R user /app

COPY frontend frontend
COPY extension extension
USER user
ENV HF_HUB_OFFLINE=1
WORKDIR /app/backend
EXPOSE 7860
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "7860", "--proxy-headers", "--forwarded-allow-ips", "*"]
