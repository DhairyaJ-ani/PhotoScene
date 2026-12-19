"""PhotoScene ai-service — Depth-Anything V2 Small depth-estimation server.

Contract (matches backend/lib/aiservice.ts and backend DECISION-003 exactly):
  POST /infer
    request : multipart/form-data, image bytes in a "file" field
    response: 200 with the depth map as PNG binary (content-type: image/png);
              any other status or content-type is an inference failure for
              the backend (it flips the scene to "error").

Hard constraints (ARCHITECTURE.md, SRS NFR2-NFR4):
  * CPU only — the model never touches CUDA, under any circumstance.
  * Lazy-load — the model is loaded on the FIRST /infer request and cached
    in this process for its lifetime. Nothing loads at process startup.
  * Offline — the model comes from the local HF cache: local_files_only=True
    on every from_pretrained call, plus HF_HUB_OFFLINE=1 (set below before
    transformers is imported, and also passed on the command line when the
    server is started) so no network call is even possible.
"""

from __future__ import annotations

import io
import logging
import os
import threading
import time

# Must run before transformers/huggingface_hub import: makes every hub call
# fail fast instead of touching the network. Belt-and-braces with
# local_files_only=True at load time.
os.environ.setdefault("HF_HUB_OFFLINE", "1")

import numpy as np
import torch
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.responses import Response
from PIL import Image
from transformers import AutoImageProcessor, AutoModelForDepthEstimation

MODEL_ID = "depth-anything/Depth-Anything-V2-Small-hf"
DEVICE = "cpu"  # hard constraint — never "cuda", never auto-detect

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
log = logging.getLogger("ai-service")

app = FastAPI(title="PhotoScene ai-service")

# In-process model cache. Written once, under _load_lock, on the first
# request; read without the lock afterwards (fast path below).
_model = None
_processor = None
_device: str | None = None
_load_lock = threading.Lock()


def _ensure_model():
    """Lazy-load the model on first use; cache for the process lifetime."""
    global _model, _processor, _device
    if _model is not None:
        return _processor, _model, _device
    with _load_lock:
        if _model is not None:  # another thread won the init race
            return _processor, _model, _device
        t0 = time.perf_counter()
        log.info(
            "lazy model load start: %s from local cache (HF_HUB_OFFLINE=%s) onto %s",
            MODEL_ID, os.environ.get("HF_HUB_OFFLINE"), DEVICE,
        )
        processor = AutoImageProcessor.from_pretrained(MODEL_ID, local_files_only=True)
        model = AutoModelForDepthEstimation.from_pretrained(MODEL_ID, local_files_only=True)
        model.to(DEVICE)
        model.eval()
        device = str(next(model.parameters()).device)
        if device != DEVICE:
            raise RuntimeError(f"model landed on {device!r}, expected {DEVICE!r} (CPU-only)")
        _processor, _model, _device = processor, model, device
        log.info(
            "model loaded in %.2fs; device=%s; torch.cuda.is_available()=%s",
            time.perf_counter() - t0, device, torch.cuda.is_available(),
        )
        return processor, model, device


@app.post("/infer")
async def infer(file: UploadFile = File(...)) -> Response:
    """Depth-estimate one uploaded image; return the depth map as PNG."""
    if not (file.content_type or "").startswith("image/"):
        raise HTTPException(status_code=400, detail="file field must be an image/* upload")
    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="empty upload")
    try:
        image = Image.open(io.BytesIO(raw))
        image.load()
    except Exception:
        raise HTTPException(status_code=400, detail="could not decode image") from None
    image = image.convert("RGB")
    width, height = image.size

    processor, model, device = _ensure_model()  # first request pays the load

    t0 = time.perf_counter()
    try:
        with torch.inference_mode():
            inputs = processor(images=image, return_tensors="pt")
            predicted_depth = model(**inputs).predicted_depth
    except Exception as exc:
        log.exception("inference failed")
        raise HTTPException(status_code=500, detail=f"inference failed: {exc}") from None
    infer_s = time.perf_counter() - t0

    # predicted_depth: float tensor (1, h, w) at the processor's resolution.
    # Resize to the original image size, then per-image min-max normalize to
    # 0-255 so the backend can persist the bytes directly as depth.png.
    depth = predicted_depth.squeeze().cpu().numpy().astype("float32")
    depth_img = Image.fromarray(depth, mode="F").resize((width, height), Image.BILINEAR)
    arr = np.asarray(depth_img, dtype="float32")
    dmin, dmax = float(arr.min()), float(arr.max())
    if dmax > dmin:
        arr = (arr - dmin) * (255.0 / (dmax - dmin))
    else:
        arr = np.zeros_like(arr)

    png = io.BytesIO()
    Image.fromarray(arr.astype("uint8"), mode="L").save(png, format="PNG")
    body = png.getvalue()
    log.info(
        "infer ok: input %dx%d -> depth png %d bytes in %.2fs (device=%s)",
        width, height, len(body), infer_s, device,
    )
    return Response(
        content=body,
        media_type="image/png",
        headers={"X-Model-Device": device},  # observable CPU-only evidence
    )