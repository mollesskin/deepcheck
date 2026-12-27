
from datetime import datetime, timezone
from io import BytesIO
from time import perf_counter
import traceback

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image, UnidentifiedImageError
from detectors import analyze, analyze_many, load_all
from explain import build_explanation
from pydantic import BaseModel
from site_scanner import ScanError, scan_site
from heatmap import build_heatmap
from talk_analyzer import MAX_CHARS, analyze_talk
from collections import defaultdict, deque
from pathlib import Path
from fastapi import Request
from fastapi.responses import Response
from fastapi.staticfiles import StaticFiles
from pydantic import Field
import re
import statistics
import time
import zipfile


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


CHECK_LIMIT = 40    # image and frame checks allowed per client in one minute
_check_log = defaultdict(deque)


def limit_checks(request: Request):
    """A live call sends 15 frames a minute, so this leaves room for normal use."""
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


# ---------------------------------------------------------------- website check

SCAN_LIMIT = 10          # scans allowed per client ...
SCAN_WINDOW = 10 * 60    # ... in this many seconds
_scan_log = defaultdict(deque)

SCAN_STATUS = {
    "invalid_url": 400, "blocked_address": 400, "blocked_port": 400,
    "dns_failed": 502, "fetch_failed": 502, "http_error": 502,
    "too_many_redirects": 502, "timeout": 504, "too_large": 413, "not_html": 415,
}


class ScanRequest(BaseModel):
    url: str


@app.post("/scan-url")
def scan_url(body: ScanRequest, request: Request):
    """Check the images of a web page. Sync on purpose: runs in a worker thread."""
    client = request.client.host if request.client else "unknown"
    now = time.monotonic()
    log = _scan_log[client]

    while log and now - log[0] > SCAN_WINDOW:
        log.popleft()

    if len(log) >= SCAN_LIMIT:
        raise HTTPException(status_code=429, detail={"code": "rate_limited"})

    log.append(now)

    try:
        started = perf_counter()
        result = scan_site(body.url)
    except ScanError as error:
        raise HTTPException(
            status_code=SCAN_STATUS.get(error.code, 400),
            detail={"code": error.code, "info": error.detail},
        )
    except Exception:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail={"code": "scan_failed"})

    result["processing_time_ms"] = round((perf_counter() - started) * 1000, 2)
    result["checked_at"] = datetime.now(timezone.utc).isoformat()
    result["message"] = "The result is an estimate, not proof."
    return result


# ---------------------------------------------------------- video and call frames

MAX_FRAMES = 12
MAX_FRAME_SIZE = 4 * 1024 * 1024


def verdict_of(probability):
    if probability >= AI_THRESHOLD:
        return "ai"
    if probability <= REAL_THRESHOLD:
        return "real"
    return "uncertain"


@app.post("/predict-frames")
def predict_frames(request: Request, frames: list[UploadFile] = File(...)):
    """Check frames of one video or call. The browser cuts the frames, so the video
    itself never leaves the user's device. Sync on purpose: runs in a worker thread."""
    limit_checks(request)
    started = perf_counter()

    if len(frames) > MAX_FRAMES:
        raise HTTPException(status_code=413, detail={"code": "too_many_frames"})

    images = []

    for frame in frames:
        data = frame.file.read(MAX_FRAME_SIZE + 1)
        if len(data) > MAX_FRAME_SIZE:
            raise HTTPException(status_code=413, detail={"code": "frame_too_large"})
        try:
            with Image.open(BytesIO(data)) as source:
                if source.format not in ALLOWED_FORMATS:
                    raise ValueError("format")
                if source.width * source.height > 12_000_000:
                    raise ValueError("size")
                images.append(source.convert("RGB"))
        except (UnidentifiedImageError, OSError, ValueError):
            raise HTTPException(status_code=400, detail={"code": "bad_frame"})

    try:
        checked = analyze_many(images)
    except Exception:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail={"code": "model_failed"})

    results = [{
        "ai_probability": round(probability, 4),
        "prediction": verdict_of(probability),
        "models": per_model,
    } for probability, per_model in checked]

    score = statistics.median(r["ai_probability"] for r in results)
    flagged = sum(r["prediction"] == "ai" for r in results)
    prediction = verdict_of(score)

    # A few suspicious frames in an otherwise clean video still deserve a second look.
    if prediction == "real" and flagged * 4 >= len(results) and len(results) >= 4:
        prediction = "uncertain"

    return {
        "prediction": prediction,
        "ai_probability": round(score, 4),
        "flagged": flagged,
        "total": len(results),
        "frames": results,
        "processing_time_ms": round((perf_counter() - started) * 1000, 2),
    }


@app.post("/heatmap")
def heatmap(request: Request, image: UploadFile = File(...)):
    """Show which parts of a picture push the answer towards "AI"."""
    limit_checks(request)
    started = perf_counter()
    data = image.file.read(MAX_FILE_SIZE + 1)
    if len(data) > MAX_FILE_SIZE:
        raise HTTPException(status_code=413, detail={"code": "frame_too_large"})
    try:
        with Image.open(BytesIO(data)) as source:
            if source.format not in ALLOWED_FORMATS:
                raise ValueError("format")
            picture = source.convert("RGB")
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError):
        raise HTTPException(status_code=400, detail={"code": "bad_frame"})

    try:
        probability, per_model = analyze(picture)
        prediction = verdict_of(probability)
        result = build_heatmap(picture, per_model, prediction)
    except Exception:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail={"code": "model_failed"})

    return {
        "prediction": prediction,
        "ai_probability": round(probability, 4),
        **result,
        "processing_time_ms": round((perf_counter() - started) * 1000, 2),
    }


# --------------------------------------------------------------- browser extension

EXTENSION = Path(__file__).resolve().parent.parent / "extension"


@app.get("/extension.zip")
def extension_zip(request: Request):
    """The Chrome extension as one archive. It is set up to talk to the site it was taken from."""
    if not EXTENSION.is_dir():
        raise HTTPException(status_code=404, detail="Not found")
    host = request.url.netloc
    local = request.url.hostname in {"127.0.0.1", "localhost"}
    scheme = "http" if local else "https"
    if not re.fullmatch(r"[A-Za-z0-9.-]+(:\d+)?", host):
        raise HTTPException(status_code=400, detail="Bad host")

    buffer = BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        for path in sorted(EXTENSION.rglob("*")):
            if path.is_file() and not path.name.startswith("."):
                data = path.read_bytes()
                if path.name == "common.js":
                    data = data.replace(b"http://127.0.0.1:8000", f"{scheme}://{host}".encode())
                if path.name == "manifest.json" and not local:
                    data = data.replace(b'"http://127.0.0.1/*"', f'"https://{request.url.hostname}/*", "http://127.0.0.1/*"'.encode())
                archive.writestr(str(Path("DeepCheck-extension") / path.relative_to(EXTENSION)), data)
    return Response(buffer.getvalue(), media_type="application/zip",
                    headers={"Content-Disposition": 'attachment; filename="DeepCheck-extension.zip"'})


# ------------------------------------------------------------------- conversations

class TalkRequest(BaseModel):
    text: str = Field(max_length=MAX_CHARS)


@app.post("/analyze-talk")
def analyze_talk_endpoint(body: TalkRequest):
    """Find pressure and fraud signs in a call transcript. Nothing is stored."""
    return analyze_talk(body.text)


# The website itself. Mounted last, so the API routes above win.
FRONTEND = Path(__file__).resolve().parent.parent / "frontend"
if FRONTEND.is_dir():
    app.mount("/", StaticFiles(directory=FRONTEND, html=True), name="site")
