"""Train and benchmark YOLOv8n (baseline) vs YOLOv8s (candidate) on CarDD."""

from __future__ import annotations

import argparse
import json
import os
import shutil
import time
from pathlib import Path
from typing import Any

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import torch
from PIL import Image, ImageDraw, ImageFont
from ultralytics import YOLO

CARDD_CLASSES = [
    "dent",
    "scratch",
    "crack",
    "glass_shatter",
    "lamp_broken",
    "tire_flat",
]

ML_SERVICE_DIR = Path(__file__).resolve().parent.parent
DATA_YAML = ML_SERVICE_DIR / "datasets" / "cardd_yolo" / "data.yaml"
TEST_IMAGES_DIR = ML_SERVICE_DIR / "datasets" / "cardd_yolo" / "images" / "test"
RUNS_DIR = ML_SERVICE_DIR / "runs" / "detect"
WEIGHTS_DIR = ML_SERVICE_DIR / "weights"
EVAL_DIR = ML_SERVICE_DIR / "evaluation"
EVIDENCE_DIR = Path(
    "/Users/abdullah/.gemini/antigravity/brain/2a292aef-5006-467c-94d4-b360454ac5a2/evidence"
)


def select_device() -> str:
    if torch.backends.mps.is_available():
        return "mps"
    return "cpu"


def run_sanity_check(preferred_device: str, batch: int, imgsz: int) -> tuple[str, float]:
    """Run a 1-epoch sanity check on yolov8n.pt; fall back to CPU on MPS error."""
    sanity_project = RUNS_DIR / "sanity"
    for device in ([preferred_device, "cpu"] if preferred_device == "mps" else [preferred_device]):
        try:
            print(f"\n[sanity] Running 1-epoch timing check on device='{device}' (batch={batch})...")
            model = YOLO("yolov8n.pt")
            t0 = time.perf_counter()
            model.train(
                data=str(DATA_YAML),
                epochs=1,
                imgsz=imgsz,
                batch=batch,
                device=device,
                workers=2,
                seed=42,
                project=str(sanity_project),
                name=f"check_{device}",
                exist_ok=True,
                plots=False,
                verbose=True,
            )
            elapsed = time.perf_counter() - t0
            print(f"[sanity] 1-epoch yolov8n completed in {elapsed:.1f}s on '{device}'")
            return device, elapsed
        except Exception as exc:
            print(f"[sanity] Failed on device='{device}': {exc}")
            if device == "cpu":
                raise
            print("[sanity] Falling back to CPU...")
    raise RuntimeError("Could not complete sanity check on MPS or CPU.")


def choose_epoch_budget(sanity_seconds: float, max_minutes: float = 12.0) -> int:
    """Budget 5-15 epochs per model within ~10-15 minutes total."""
    # YOLOv8s typically takes ~1.6-2.0x YOLOv8n per epoch.
    est_total_per_epoch = sanity_seconds * 2.8
    affordable = int((max_minutes * 60.0) / max(est_total_per_epoch, 1.0))
    epochs = max(5, min(15, affordable))
    print(
        f"[budget] sanity_1ep={sanity_seconds:.1f}s -> budgeted {epochs} epochs/model "
        f"(est. ~{(epochs * est_total_per_epoch) / 60.0:.1f} min total)"
    )
    return epochs


def measure_latency_ms(
    model: YOLO, image_paths: list[Path], imgsz: int, device: str, warmup: int = 5, limit: int = 50
) -> float:
    sample = image_paths[:limit]
    for path in sample[: min(warmup, len(sample))]:
        model.predict(source=str(path), imgsz=imgsz, device=device, verbose=False)

    if device == "mps":
        torch.mps.synchronize()
    t0 = time.perf_counter()
    for path in sample:
        model.predict(source=str(path), imgsz=imgsz, device=device, verbose=False)
    if device == "mps":
        torch.mps.synchronize()
    elapsed_ms = (time.perf_counter() - t0) * 1000.0
    return round(elapsed_ms / max(len(sample), 1), 2)


def train_and_evaluate_model(
    tag: str,
    pretrained_weights: str,
    epochs: int,
    batch: int,
    imgsz: int,
    device: str,
    test_images: list[Path],
) -> tuple[dict[str, Any], Path, Path, Path]:
    print(f"\n=== Training {tag} ({pretrained_weights}) for {epochs} epochs on {device} ===")
    model = YOLO(pretrained_weights)
    t_train_start = time.perf_counter()
    model.train(
        data=str(DATA_YAML),
        epochs=epochs,
        imgsz=imgsz,
        batch=batch,
        device=device,
        workers=2,
        seed=42,
        patience=10,
        project=str(RUNS_DIR),
        name=tag,
        exist_ok=True,
        plots=True,
    )
    train_seconds = round(time.perf_counter() - t_train_start, 1)

    train_dir = RUNS_DIR / tag
    best_pt = train_dir / "weights" / "best.pt"
    if not best_pt.exists():
        raise FileNotFoundError(f"Expected trained weights at {best_pt}")

    print(f"\n=== Evaluating {tag} on held-out CarDD test split ===")
    best_model = YOLO(str(best_pt))
    eval_name = f"{tag}_test_eval"
    val_metrics = best_model.val(
        data=str(DATA_YAML),
        split="test",
        imgsz=imgsz,
        batch=batch,
        device=device,
        project=str(RUNS_DIR),
        name=eval_name,
        exist_ok=True,
        plots=True,
    )
    eval_dir = RUNS_DIR / eval_name

    precision = float(val_metrics.box.mp)
    recall = float(val_metrics.box.mr)
    f1 = (2.0 * precision * recall / (precision + recall)) if (precision + recall) > 0 else 0.0
    map50 = float(val_metrics.box.map50)
    map50_95 = float(val_metrics.box.map)

    per_class_ap50: dict[str, float] = {}
    ap50_arr = val_metrics.box.ap50
    ap_class_index = getattr(val_metrics.box, "ap_class_index", list(range(len(ap50_arr))))
    for idx_pos, cls_idx in enumerate(ap_class_index):
        cls_name = CARDD_CLASSES[int(cls_idx)] if int(cls_idx) < len(CARDD_CLASSES) else str(cls_idx)
        per_class_ap50[cls_name] = round(float(ap50_arr[idx_pos]), 4)

    weight_size_mb = round(best_pt.stat().st_size / (1024.0 * 1024.0), 2)
    latency_ms = measure_latency_ms(best_model, test_images, imgsz=imgsz, device=device)

    metrics = {
        "model_tag": tag,
        "base_weights": pretrained_weights,
        "epochs": epochs,
        "imgsz": imgsz,
        "device": device,
        "train_time_seconds": train_seconds,
        "mAP50": round(map50, 4),
        "mAP50_95": round(map50_95, 4),
        "precision": round(precision, 4),
        "recall": round(recall, 4),
        "f1": round(f1, 4),
        "per_class_ap50": per_class_ap50,
        "weight_size_mb": weight_size_mb,
        "avg_inference_latency_ms": latency_ms,
        "best_weights_path": str(best_pt),
    }
    print(f"[{tag}] Test metrics: {json.dumps(metrics, indent=2)}")
    return metrics, best_pt, train_dir, eval_dir


def plot_model_comparison(
    baseline: dict[str, Any], candidate: dict[str, Any], out_path: Path
) -> None:
    plt.style.use("seaborn-v0_8-whitegrid")
    fig, (ax_acc, ax_lat) = plt.subplots(
        1, 2, figsize=(13, 5.2), gridspec_kw={"width_ratios": [3.2, 1.2]}
    )

    metric_keys = ["mAP50", "mAP50_95", "precision", "recall", "f1"]
    metric_labels = ["mAP@0.5", "mAP@0.5:0.95", "Precision", "Recall", "F1"]
    base_vals = [baseline[k] for k in metric_keys]
    cand_vals = [candidate[k] for k in metric_keys]

    x = np.arange(len(metric_labels))
    width = 0.35
    bars1 = ax_acc.bar(x - width / 2, base_vals, width, label="YOLOv8n (Baseline)", color="#64748B")
    bars2 = ax_acc.bar(x + width / 2, cand_vals, width, label="YOLOv8s (Candidate)", color="#2563EB")

    ax_acc.set_ylim(0, 1.08)
    ax_acc.set_xticks(x)
    ax_acc.set_xticklabels(metric_labels, fontsize=10, fontweight="bold")
    ax_acc.set_ylabel("Score", fontsize=11, fontweight="bold")
    ax_acc.set_title("CarDD Test Set Detection Performance", fontsize=12, fontweight="bold", pad=12)
    ax_acc.legend(loc="upper right", frameon=True)

    for bar in list(bars1) + list(bars2):
        h = bar.get_height()
        ax_acc.annotate(
            f"{h:.3f}",
            xy=(bar.get_x() + bar.get_width() / 2, h),
            xytext=(0, 3),
            textcoords="offset points",
            ha="center",
            va="bottom",
            fontsize=8.5,
        )

    lat_labels = ["YOLOv8n\n(Baseline)", "YOLOv8s\n(Candidate)"]
    lat_vals = [baseline["avg_inference_latency_ms"], candidate["avg_inference_latency_ms"]]
    lat_bars = ax_lat.bar(lat_labels, lat_vals, width=0.5, color=["#64748B", "#2563EB"])
    ax_lat.set_ylim(0, max(lat_vals) * 1.28 if max(lat_vals) > 0 else 10)
    ax_lat.set_ylabel("Latency (ms / image)", fontsize=11, fontweight="bold")
    ax_lat.set_title("Inference Latency", fontsize=12, fontweight="bold", pad=12)
    for bar, sz in zip(
        lat_bars, [baseline["weight_size_mb"], candidate["weight_size_mb"]]
    ):
        h = bar.get_height()
        ax_lat.annotate(
            f"{h:.1f} ms\n({sz:.1f} MB)",
            xy=(bar.get_x() + bar.get_width() / 2, h),
            xytext=(0, 4),
            textcoords="offset points",
            ha="center",
            va="bottom",
            fontsize=8.5,
        )

    fig.suptitle(
        "ClaimLens CarDD Benchmark: YOLOv8n vs YOLOv8s",
        fontsize=14,
        fontweight="bold",
        y=0.98,
    )
    plt.tight_layout(rect=[0, 0, 1, 0.94])
    fig.savefig(out_path, dpi=180)
    plt.close(fig)


def generate_sample_predictions(
    best_weights: Path, test_images: list[Path], out_path: Path, device: str
) -> None:
    model = YOLO(str(best_weights))
    # Pick 4 test images that yield confident detections across diverse classes if possible.
    chosen: list[tuple[Path, Any, int]] = []
    seen_classes: set[str] = set()

    for img_path in test_images[:80]:
        res = model.predict(source=str(img_path), conf=0.25, imgsz=640, device=device, verbose=False)[0]
        if len(res.boxes) == 0:
            continue
        classes_here = {res.names[int(b.cls[0])] for b in res.boxes}
        new_classes = classes_here - seen_classes
        if new_classes or len(chosen) < 4:
            if new_classes:
                chosen.append((img_path, res, len(res.boxes)))
                seen_classes.update(classes_here)
            elif len(chosen) < 4:
                chosen.append((img_path, res, len(res.boxes)))
        if len(chosen) >= 4 and len(seen_classes) >= 4:
            break

    if len(chosen) < 4:
        for img_path in test_images[:12]:
            if all(p != img_path for p, _, _ in chosen):
                res = model.predict(
                    source=str(img_path), conf=0.25, imgsz=640, device=device, verbose=False
                )[0]
                chosen.append((img_path, res, len(res.boxes)))
            if len(chosen) >= 4:
                break

    fig, axes = plt.subplots(2, 2, figsize=(12, 9))
    palette = {
        "dent": (37, 99, 235),
        "scratch": (245, 158, 11),
        "crack": (234, 88, 12),
        "glass_shatter": (220, 38, 38),
        "lamp_broken": (147, 51, 234),
        "tire_flat": (16, 185, 129),
    }

    try:
        font = ImageFont.load_default(size=18)
    except TypeError:
        font = ImageFont.load_default()

    for ax, (img_path, res, _) in zip(axes.flat, chosen[:4]):
        img = Image.open(img_path).convert("RGB")
        draw = ImageDraw.Draw(img)
        stroke = max(3, int(min(img.size) * 0.005))
        for box in res.boxes:
            cls_name = res.names[int(box.cls[0])]
            conf = float(box.conf[0])
            x1, y1, x2, y2 = [float(v) for v in box.xyxy[0].tolist()]
            color = palette.get(cls_name, (220, 38, 38))
            draw.rectangle([x1, y1, x2, y2], outline=color, width=stroke)
            text = f"{cls_name} {conf:.2f}"
            tb = draw.textbbox((0, 0), text, font=font)
            tw, th = tb[2] - tb[0], tb[3] - tb[1]
            ty = max(0.0, y1 - th - 6)
            draw.rectangle([x1, ty, x1 + tw + 8, ty + th + 6], fill=color)
            draw.text((x1 + 4, ty + 3), text, fill=(255, 255, 255), font=font)

        ax.imshow(img)
        ax.set_title(f"{img_path.name} ({len(res.boxes)} detections)", fontsize=10, fontweight="bold")
        ax.axis("off")

    fig.suptitle(
        "ClaimLens CarDD Held-Out Test Predictions (Winning Model)",
        fontsize=13,
        fontweight="bold",
    )
    plt.tight_layout(rect=[0, 0, 1, 0.96])
    fig.savefig(out_path, dpi=180)
    plt.close(fig)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--epochs", type=int, default=0, help="Override epochs (0 = auto 5-15)")
    parser.add_argument("--batch", type=int, default=16)
    parser.add_argument("--imgsz", type=int, default=640)
    parser.add_argument("--sanity-only", action="store_true")
    parser.add_argument("--skip-sanity", action="store_true")
    parser.add_argument("--sanity-seconds", type=float, default=199.0)
    args = parser.parse_args()

    if not DATA_YAML.exists():
        raise FileNotFoundError(f"Missing {DATA_YAML}. Run prepare_cardd.py first.")

    test_images = sorted(TEST_IMAGES_DIR.glob("*"))
    if not test_images:
        raise RuntimeError(f"No test images in {TEST_IMAGES_DIR}")

    preferred = select_device()
    if args.skip_sanity:
        device = preferred
        sanity_sec = args.sanity_seconds
    else:
        device, sanity_sec = run_sanity_check(preferred, batch=args.batch, imgsz=args.imgsz)
        if args.sanity_only:
            print(f"Sanity check complete: device={device}, 1_epoch_seconds={sanity_sec:.1f}")
            return

    epochs = args.epochs if args.epochs > 0 else choose_epoch_budget(sanity_sec)

    baseline_metrics, base_pt, base_train_dir, base_eval_dir = train_and_evaluate_model(
        tag="yolov8n_cardd",
        pretrained_weights="yolov8n.pt",
        epochs=epochs,
        batch=args.batch,
        imgsz=args.imgsz,
        device=device,
        test_images=test_images,
    )

    candidate_metrics, cand_pt, cand_train_dir, cand_eval_dir = train_and_evaluate_model(
        tag="yolov8s_cardd",
        pretrained_weights="yolov8s.pt",
        epochs=epochs,
        batch=args.batch,
        imgsz=args.imgsz,
        device=device,
        test_images=test_images,
    )

    # Select winner primarily on mAP@0.5:0.95, tie-break on mAP@0.5.
    base_score = (baseline_metrics["mAP50_95"], baseline_metrics["mAP50"])
    cand_score = (candidate_metrics["mAP50_95"], candidate_metrics["mAP50"])
    if cand_score >= base_score:
        winner = candidate_metrics
        winner_pt = cand_pt
        winner_train_dir = cand_train_dir
        winner_eval_dir = cand_eval_dir
    else:
        winner = baseline_metrics
        winner_pt = base_pt
        winner_train_dir = base_train_dir
        winner_eval_dir = base_eval_dir

    WEIGHTS_DIR.mkdir(parents=True, exist_ok=True)
    EVAL_DIR.mkdir(parents=True, exist_ok=True)
    EVIDENCE_DIR.mkdir(parents=True, exist_ok=True)

    deployed_pt = WEIGHTS_DIR / "best.pt"
    shutil.copy2(winner_pt, deployed_pt)
    print(f"\nCopied winning weights ({winner['model_tag']}) -> {deployed_pt}")

    summary = {
        "dataset": "shawnmichael/CarDD",
        "classes": CARDD_CLASSES,
        "device": device,
        "epochs_per_model": epochs,
        "imgsz": args.imgsz,
        "sanity_1epoch_seconds": round(sanity_sec, 1),
        "winner": winner["model_tag"],
        "models": {
            "yolov8n": baseline_metrics,
            "yolov8s": candidate_metrics,
        },
    }
    (EVAL_DIR / "metrics_summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")

    plot_model_comparison(baseline_metrics, candidate_metrics, EVAL_DIR / "model_comparison.png")

    cm_src = winner_eval_dir / "confusion_matrix_normalized.png"
    if not cm_src.exists():
        raise FileNotFoundError(f"Expected {cm_src}")
    shutil.copy2(cm_src, EVAL_DIR / "confusion_matrix_normalized.png")

    res_src = winner_train_dir / "results.png"
    if not res_src.exists():
        raise FileNotFoundError(f"Expected {res_src}")
    shutil.copy2(res_src, EVAL_DIR / "results.png")

    generate_sample_predictions(
        deployed_pt, test_images, EVAL_DIR / "sample_predictions.png", device=device
    )

    for fname in [
        "model_comparison.png",
        "confusion_matrix_normalized.png",
        "sample_predictions.png",
    ]:
        shutil.copy2(EVAL_DIR / fname, EVIDENCE_DIR / fname)

    print(f"\nAll evaluation artifacts saved in {EVAL_DIR} and copied to {EVIDENCE_DIR}")


if __name__ == "__main__":
    main()
