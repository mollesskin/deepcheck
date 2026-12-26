
from datetime import datetime, timezone
from io import BytesIO
from time import perf_counter
import traceback

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image, UnidentifiedImageError
from detectors import analyze, load_all
from explain import build_explanation
from collections import defaultdict, deque
from pathlib import Path
from fastapi import Request
from fastapi.staticfiles import StaticFiles
import time


app = FastAPI(
    title="DeepCheck Backend",
    description="Backend API for AI-generated image detection",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

MAX_FILE_SIZE = 10 * 1024 * 1024
ALLOWED_FORMATS = {"JPEG", "PNG"}

MODEL_NAME = "median of 3 detectors: CommunityForensics, SigLIP, SwinV2"

# Verdict thresholds on the ensemble AI probability. In between the answer is "uncertain".
# These are starting values: tune them on your own evaluation set.
AI_THRESHOLD = 0.65
REAL_THRESHOLD = 0.35


CHECK_LIMIT = 40    # image checks allowed per client in one minute
_check_log = defaultdict(deque)


def limit_checks(request: Request):
    """Protects the server from too many checks at once."""
    now = time.monotonic()
    if len(_check_log) > 5000:
        _check_log.clear()
    log = _check_log[request.client.host if request.client else "unknown"]
    while log and now - log[0] > 60:
        log.popleft()
    if len(log) >= CHECK_LIMIT:
        raise HTTPException(status_code=429, detail={"code": "rate_limited"})
    log.append(now)


@app.on_event("startup")
def warm_up():
    """Load all models once at startup so the first request is not slow."""
    load_all()


@app.get("/api")
def home():
    return {
        "message": "DeepCheck Backend is running",
        "model": MODEL_NAME,
    }


@app.get("/health")
def health():
    return {
        "status": "ok",
        "service": "deepcheck-backend",
    }


@app.post("/predict")
def predict(request: Request, image: UploadFile = File(...)):
    """Sync on purpose: the models run in a worker thread and do not block the site."""
    limit_checks(request)
    start = perf_counter()

    if not image.filename:
        raise HTTPException(
            status_code=400,
            detail="Filename is missing",
        )

    content_type = (image.content_type or "").lower()

    if content_type not in {"image/jpeg", "image/png"}:
        raise HTTPException(
            status_code=415,
            detail="Only JPG and PNG images are supported",
        )

    data = image.file.read(MAX_FILE_SIZE + 1)

    if not data:
        raise HTTPException(
            status_code=400,
            detail="Image is empty",
        )

    if len(data) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=413,
            detail="Image must be 10 MB or smaller",
        )

    try:
        with Image.open(BytesIO(data)) as source:
            image_format = source.format

            if image_format not in ALLOWED_FORMATS:
                raise HTTPException(
                    status_code=415,
                    detail="Only JPG and PNG images are supported",
                )

            source.verify()

        with Image.open(BytesIO(data)) as source:
            quant_tables = getattr(source, "quantization", None)
            img = source.convert("RGB")

    except HTTPException:
        raise
    except (
        UnidentifiedImageError,
        OSError,
        ValueError,
    ):
        raise HTTPException(
            status_code=400,
            detail="The uploaded file is not a valid image",
        )

    try:
        fake_prob, per_model = analyze(img)
        if fake_prob >= AI_THRESHOLD:
            prediction = "ai"
        elif fake_prob <= REAL_THRESHOLD:
            prediction = "real"
        else:
            prediction = "uncertain"
        confidence = round(max(fake_prob, 1 - fake_prob) * 100, 2)
        explanation = build_explanation(
            per_model, img.width, img.height, image_format,
            quant_tables, AI_THRESHOLD, REAL_THRESHOLD,
        )

    except HTTPException:
        raise
    except Exception:
        traceback.print_exc()

        raise HTTPException(
            status_code=500,
            detail=(
                "Model inference failed. Check the backend terminal "
                "for details and verify that the model can be downloaded."
            ),
        )

    elapsed_ms = round(
        (perf_counter() - start) * 1000,
        2,
    )

    return {
        "filename": image.filename,
        "status": "completed",
        "format": image_format,
        "prediction": prediction,
        "confidence": confidence,
        "ai_probability": round(fake_prob, 4),
        "models": per_model,
        "explanation": explanation,
        "model_version": MODEL_NAME,
        "processing_time_ms": elapsed_ms,
        "checked_at": datetime.now(timezone.utc).isoformat(),
        "message": (
            "Image analysis completed. "
            "The prediction is an estimate, not proof of authenticity."
        ),
    }


# The website itself. Mounted last, so the API routes above win.
FRONTEND = Path(__file__).resolve().parent.parent / "frontend"
if FRONTEND.is_dir():
    app.mount("/", StaticFiles(directory=FRONTEND, html=True), name="site")
