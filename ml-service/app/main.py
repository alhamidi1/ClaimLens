"""ClaimLens ML Inference Service (FastAPI + YOLOv8 CarDD)."""

from __future__ import annotations

import os
import time
from typing import Any

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

CARDD_CLASSES = [
    "dent",
    "scratch",
    "crack",
    "glass_shatter",
    "lamp_broken",
    "tire_flat",
]

MODEL_PATH = os.getenv("MODEL_PATH", "weights/best.pt")
CONF_THRESHOLD = float(os.getenv("CONF_THRESHOLD", "0.25"))

app = FastAPI(title="ClaimLens ML Service", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("ALLOWED_ORIGINS", "*").split(","),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

_model: Any = None


def get_model() -> Any:
    """Lazy-load YOLOv8 weights if available."""
    global _model
    if _model is None and os.path.exists(MODEL_PATH):
        from ultralytics import YOLO  # type: ignore

        _model = YOLO(MODEL_PATH)
    return _model


@app.get("/health")
def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "model_loaded": os.path.exists(MODEL_PATH),
        "model_path": MODEL_PATH,
        "classes": CARDD_CLASSES,
    }


@app.post("/predict")
async def predict(file: UploadFile = File(...)) -> dict[str, Any]:
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="File must be an image.")

    model = get_model()
    if model is None:
        raise HTTPException(
            status_code=503,
            detail="Trained CarDD YOLOv8 weights not found yet. Place weights at MODEL_PATH.",
        )

    from io import BytesIO
    from PIL import Image

    image_bytes = await file.read()
    image = Image.open(BytesIO(image_bytes)).convert("RGB")

    t0 = time.perf_counter()
    results = model.predict(source=image, conf=CONF_THRESHOLD, verbose=False)
    latency_ms = int((time.perf_counter() - t0) * 1000)

    detections = []
    for box in results[0].boxes:
        cls_id = int(box.cls[0])
        conf = float(box.conf[0])
        x1, y1, x2, y2 = [round(float(v), 2) for v in box.xyxy[0].tolist()]
        label = results[0].names.get(cls_id, str(cls_id))
        detections.append(
            {
                "damage_class": label,
                "confidence": round(conf, 4),
                "bbox": {"x1": x1, "y1": y1, "x2": x2, "y2": y2},
            }
        )

    return {
        "model_version": os.path.basename(MODEL_PATH),
        "inference_latency_ms": latency_ms,
        "detection_count": len(detections),
        "detections": detections,
    }
