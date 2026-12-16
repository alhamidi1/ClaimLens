"""FastAPI integration and unit tests for ClaimLens ML Service."""

from __future__ import annotations

from io import BytesIO
from pathlib import Path

from fastapi.testclient import TestClient
from PIL import Image

from app.main import CARDD_CLASSES, app, compute_severity

ML_SERVICE_DIR = Path(__file__).resolve().parent.parent
TEST_IMAGES_DIR = ML_SERVICE_DIR / "datasets" / "cardd_yolo" / "images" / "test"
TEST_LABELS_DIR = ML_SERVICE_DIR / "datasets" / "cardd_yolo" / "labels" / "test"

client = TestClient(app)


def _pick_sample_test_image() -> Path:
    images = sorted(TEST_IMAGES_DIR.glob("*"))
    assert images, f"No CarDD test images found in {TEST_IMAGES_DIR}"
    for img_path in images:
        lbl_path = TEST_LABELS_DIR / f"{img_path.stem}.txt"
        if lbl_path.exists() and lbl_path.stat().st_size > 0:
            return img_path
    return images[0]


def test_severity_heuristic() -> None:
    assert compute_severity("glass_shatter", 0.01) == "moderate"
    assert compute_severity("glass_shatter", 0.05) == "severe"
    assert compute_severity("tire_flat", 0.02) == "moderate"
    assert compute_severity("tire_flat", 0.04) == "severe"
    assert compute_severity("lamp_broken", 0.005) == "minor"
    assert compute_severity("lamp_broken", 0.02) == "moderate"
    assert compute_severity("lamp_broken", 0.05) == "severe"
    assert compute_severity("dent", 0.01) == "minor"
    assert compute_severity("dent", 0.03) == "moderate"
    assert compute_severity("dent", 0.10) == "severe"


def test_health() -> None:
    resp = client.get("/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["model_loaded"] is True
    assert data["classes"] == CARDD_CLASSES


def test_predict_real_cardd_image() -> None:
    img_path = _pick_sample_test_image()
    with img_path.open("rb") as f:
        resp = client.post(
            "/predict",
            files={"file": (img_path.name, f, "image/jpeg")},
        )
    assert resp.status_code == 200
    payload = resp.json()
    assert payload["model_version"].endswith(".pt")
    assert isinstance(payload["inference_latency_ms"], int)
    assert payload["inference_latency_ms"] >= 0
    assert payload["detection_count"] >= 1
    assert payload["detection_count"] == len(payload["detections"])
    for det in payload["detections"]:
        assert det["damage_class"] in CARDD_CLASSES
        assert 0.0 < det["confidence"] <= 1.0
        assert det["severity"] in {"minor", "moderate", "severe"}
        bbox = det["bbox"]
        assert set(bbox.keys()) == {"x1", "y1", "x2", "y2"}
        assert bbox["x2"] >= bbox["x1"]
        assert bbox["y2"] >= bbox["y1"]


def test_predict_annotated_returns_jpeg() -> None:
    img_path = _pick_sample_test_image()
    orig = Image.open(img_path)
    with img_path.open("rb") as f:
        resp = client.post(
            "/predict/annotated",
            files={"file": (img_path.name, f, "image/jpeg")},
        )
    assert resp.status_code == 200
    assert resp.headers["content-type"].startswith("image/jpeg")
    annotated = Image.open(BytesIO(resp.content))
    assert annotated.format == "JPEG"
    assert annotated.size == orig.size


def test_predict_rejects_non_image() -> None:
    resp = client.post(
        "/predict",
        files={"file": ("notes.txt", b"not an image", "text/plain")},
    )
    assert resp.status_code == 400
