"""ClaimLens ML Inference Service (FastAPI + YOLOv8 CarDD)."""

from __future__ import annotations

import os
import time
from io import BytesIO
from typing import Any

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from PIL import Image, ImageDraw, ImageFont, UnidentifiedImageError

CARDD_CLASSES = [
    "dent",
    "scratch",
    "crack",
    "glass_shatter",
    "lamp_broken",
    "tire_flat",
]

SEVERITY_COLORS: dict[str, tuple[int, int, int]] = {
    "minor": (245, 158, 11),
    "moderate": (234, 88, 12),
    "severe": (220, 38, 38),
}

MODEL_PATH = os.getenv("MODEL_PATH", "weights/best.pt")
CONF_THRESHOLD = float(os.getenv("CONF_THRESHOLD", "0.25"))

app = FastAPI(title="ClaimLens ML Service", version="0.2.0")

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


def compute_severity(damage_class: str, bbox_area_ratio: float) -> str:
    """Estimate damage severity from CarDD damage class and normalized bbox area."""
    cls = damage_class.lower().strip()
    if cls in {"glass_shatter", "tire_flat"}:
        return "severe" if bbox_area_ratio >= 0.03 else "moderate"
    if cls == "lamp_broken":
        if bbox_area_ratio >= 0.04:
            return "severe"
        return "moderate" if bbox_area_ratio >= 0.01 else "minor"
    if cls == "crack":
        if bbox_area_ratio >= 0.06:
            return "severe"
        return "moderate" if bbox_area_ratio >= 0.015 else "minor"

    if bbox_area_ratio >= 0.08:
        return "severe"
    return "moderate" if bbox_area_ratio >= 0.02 else "minor"


def _load_font(size: int) -> ImageFont.ImageFont | ImageFont.FreeTypeFont:
    try:
        return ImageFont.load_default(size=size)
    except TypeError:
        return ImageFont.load_default()


async def _run_inference(file: UploadFile) -> tuple[Image.Image, int, list[dict[str, Any]]]:
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="File must be an image.")

    model = get_model()
    if model is None:
        raise HTTPException(
            status_code=503,
            detail="Trained CarDD YOLOv8 weights not found yet. Place weights at MODEL_PATH.",
        )

    image_bytes = await file.read()
    try:
        image = Image.open(BytesIO(image_bytes)).convert("RGB")
    except (UnidentifiedImageError, OSError) as exc:
        raise HTTPException(status_code=400, detail="Invalid or corrupted image file.") from exc

    img_area = max(float(image.width * image.height), 1.0)
    t0 = time.perf_counter()
    results = model.predict(source=image, conf=CONF_THRESHOLD, verbose=False)
    latency_ms = int((time.perf_counter() - t0) * 1000)

    detections: list[dict[str, Any]] = []
    for box in results[0].boxes:
        cls_id = int(box.cls[0])
        conf = float(box.conf[0])
        x1, y1, x2, y2 = [round(float(v), 2) for v in box.xyxy[0].tolist()]
        label = results[0].names.get(cls_id, str(cls_id))
        bbox_area = max(0.0, x2 - x1) * max(0.0, y2 - y1)
        severity = compute_severity(label, bbox_area / img_area)
        detections.append(
            {
                "damage_class": label,
                "confidence": round(conf, 4),
                "severity": severity,
                "bbox": {"x1": x1, "y1": y1, "x2": x2, "y2": y2},
            }
        )

    return image, latency_ms, detections


def _render_annotated_image(image: Image.Image, detections: list[dict[str, Any]]) -> bytes:
    canvas = image.copy()
    draw = ImageDraw.Draw(canvas)
    stroke_width = max(2, int(min(canvas.size) * 0.004))
    font = _load_font(max(14, int(min(canvas.size) * 0.025)))

    for det in detections:
        bbox = det["bbox"]
        x1, y1, x2, y2 = bbox["x1"], bbox["y1"], bbox["x2"], bbox["y2"]
        color = SEVERITY_COLORS.get(det["severity"], (234, 88, 12))
        draw.rectangle([x1, y1, x2, y2], outline=color, width=stroke_width)

        caption = f"{det['damage_class']} {det['confidence']:.0%} ({det['severity']})"
        text_box = draw.textbbox((0, 0), caption, font=font)
        text_w = text_box[2] - text_box[0]
        text_h = text_box[3] - text_box[1]
        pad = 4
        pill_y1 = max(0.0, y1 - text_h - pad * 2)
        pill_y2 = pill_y1 + text_h + pad * 2
        draw.rectangle([x1, pill_y1, x1 + text_w + pad * 2, pill_y2], fill=color)
        draw.text((x1 + pad, pill_y1 + pad), caption, fill=(255, 255, 255), font=font)

    output = BytesIO()
    canvas.save(output, format="JPEG", quality=90)
    return output.getvalue()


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
    image, latency_ms, detections = await _run_inference(file)
    return {
        "model_version": os.path.basename(MODEL_PATH),
        "inference_latency_ms": latency_ms,
        "image_width": image.width,
        "image_height": image.height,
        "detection_count": len(detections),
        "detections": detections,
    }


@app.post("/predict/annotated")
async def predict_annotated(file: UploadFile = File(...)) -> Response:
    image, latency_ms, detections = await _run_inference(file)
    jpeg_bytes = _render_annotated_image(image, detections)
    return Response(
        content=jpeg_bytes,
        media_type="image/jpeg",
        headers={
            "X-Detection-Count": str(len(detections)),
            "X-Inference-Latency-Ms": str(latency_ms),
            "X-Model-Version": os.path.basename(MODEL_PATH),
        },
    )
