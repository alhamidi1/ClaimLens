"""Download CarDD from Hugging Face and convert COCO annotations to YOLOv8 format."""

from __future__ import annotations

import json
import shutil
from collections import Counter
from pathlib import Path

from huggingface_hub import snapshot_download

CARDD_CLASSES = [
    "dent",
    "scratch",
    "crack",
    "glass_shatter",
    "lamp_broken",
    "tire_flat",
]

SPLITS = {
    "train": "instances_train2017.json",
    "val": "instances_val2017.json",
    "test": "instances_test2017.json",
}

ML_SERVICE_DIR = Path(__file__).resolve().parent.parent
RAW_DIR = ML_SERVICE_DIR / "datasets" / "cardd_raw"
YOLO_DIR = ML_SERVICE_DIR / "datasets" / "cardd_yolo"


def normalize_category_name(name: str) -> str:
    return name.strip().lower().replace(" ", "_").replace("-", "_")


def find_annotation_file(raw_dir: Path, filename: str) -> Path:
    direct = raw_dir / "annotations" / filename
    if direct.exists():
        return direct
    matches = list(raw_dir.rglob(filename))
    if not matches:
        raise FileNotFoundError(f"Could not find {filename} under {raw_dir}")
    return matches[0]


def find_image_file(raw_dir: Path, split: str, file_name: str) -> Path:
    candidates = [
        raw_dir / "images" / split / file_name,
        raw_dir / "images" / f"{split}2017" / file_name,
        raw_dir / split / file_name,
        raw_dir / f"{split}2017" / file_name,
    ]
    for candidate in candidates:
        if candidate.exists():
            return candidate
    basename = Path(file_name).name
    for parent in [raw_dir / "images" / split, raw_dir / "images" / f"{split}2017"]:
        alt = parent / basename
        if alt.exists():
            return alt
    raise FileNotFoundError(f"Image '{file_name}' for split '{split}' not found under {raw_dir}")


def convert_split(raw_dir: Path, yolo_dir: Path, split: str, ann_filename: str) -> dict:
    ann_path = find_annotation_file(raw_dir, ann_filename)
    with ann_path.open("r", encoding="utf-8") as f:
        coco = json.load(f)

    categories = coco.get("categories", [])
    print(f"\n[{split}] Annotation file: {ann_path}")
    print(f"[{split}] Raw categories: {categories}")

    cat_id_to_yolo_idx: dict[int, int] = {}
    for cat in categories:
        norm = normalize_category_name(cat["name"])
        if norm not in CARDD_CLASSES:
            raise ValueError(f"Unexpected category '{cat['name']}' (normalized: '{norm}')")
        cat_id_to_yolo_idx[int(cat["id"])] = CARDD_CLASSES.index(norm)

    img_dir = yolo_dir / "images" / split
    lbl_dir = yolo_dir / "labels" / split
    img_dir.mkdir(parents=True, exist_ok=True)
    lbl_dir.mkdir(parents=True, exist_ok=True)

    anns_by_img: dict[int, list[dict]] = {}
    for ann in coco.get("annotations", []):
        if ann.get("iscrowd", 0) == 1:
            continue
        anns_by_img.setdefault(int(ann["image_id"]), []).append(ann)

    class_counts: Counter[str] = Counter()
    image_count = 0
    non_empty_labels = 0
    total_boxes = 0
    empty_images = 0

    for img_info in coco.get("images", []):
        img_id = int(img_info["id"])
        width = float(img_info["width"])
        height = float(img_info["height"])
        if width <= 0 or height <= 0:
            raise ValueError(f"Invalid image dimensions for id={img_id}: {width}x{height}")

        src_img = find_image_file(raw_dir, split, img_info["file_name"])
        if src_img.stat().st_size == 0:
            raise ValueError(f"Empty image file: {src_img}")

        dst_img = img_dir / src_img.name
        if not dst_img.exists() or dst_img.stat().st_size != src_img.stat().st_size:
            shutil.copy2(src_img, dst_img)

        lines: list[str] = []
        for ann in anns_by_img.get(img_id, []):
            cls_idx = cat_id_to_yolo_idx[int(ann["category_id"])]
            x, y, w, h = [float(v) for v in ann["bbox"]]
            if w <= 0 or h <= 0:
                continue

            x_center = min(max((x + w / 2.0) / width, 0.0), 1.0)
            y_center = min(max((y + h / 2.0) / height, 0.0), 1.0)
            w_norm = min(max(w / width, 0.0), 1.0)
            h_norm = min(max(h / height, 0.0), 1.0)
            if w_norm <= 0 or h_norm <= 0:
                continue

            lines.append(f"{cls_idx} {x_center:.6f} {y_center:.6f} {w_norm:.6f} {h_norm:.6f}")
            class_counts[CARDD_CLASSES[cls_idx]] += 1
            total_boxes += 1

        lbl_path = lbl_dir / f"{src_img.stem}.txt"
        lbl_path.write_text("\n".join(lines) + ("\n" if lines else ""), encoding="utf-8")
        if lines:
            non_empty_labels += 1
        else:
            empty_images += 1
        image_count += 1

    stats = {
        "images": image_count,
        "non_empty_label_files": non_empty_labels,
        "empty_label_files": empty_images,
        "total_boxes": total_boxes,
        "class_counts": dict(class_counts),
    }
    print(f"[{split}] Summary: {stats}")
    return stats


def write_data_yaml(yolo_dir: Path) -> Path:
    yaml_path = yolo_dir / "data.yaml"
    lines = [
        f"path: {yolo_dir.resolve()}",
        "train: images/train",
        "val: images/val",
        "test: images/test",
        "",
        f"nc: {len(CARDD_CLASSES)}",
        "names:",
    ]
    for idx, name in enumerate(CARDD_CLASSES):
        lines.append(f"  {idx}: {name}")
    yaml_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return yaml_path


def verify_yolo_dataset(yolo_dir: Path) -> None:
    for split in SPLITS:
        images = sorted((yolo_dir / "images" / split).glob("*"))
        labels = sorted((yolo_dir / "labels" / split).glob("*.txt"))
        if not images:
            raise RuntimeError(f"No images found in {yolo_dir / 'images' / split}")
        if len(images) != len(labels):
            raise RuntimeError(
                f"Mismatch in {split}: {len(images)} images vs {len(labels)} label files"
            )
        non_empty = sum(1 for p in labels if p.stat().st_size > 0)
        if non_empty == 0:
            raise RuntimeError(f"All label files in {split} are empty")
        for img in images:
            if img.stat().st_size == 0:
                raise RuntimeError(f"Zero-byte image found: {img}")
        print(f"[verify:{split}] {len(images)} images, {non_empty}/{len(labels)} non-empty labels OK")


def main() -> None:
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    YOLO_DIR.mkdir(parents=True, exist_ok=True)

    print(f"Downloading shawnmichael/CarDD into {RAW_DIR}...")
    snapshot_download(
        repo_id="shawnmichael/CarDD",
        repo_type="dataset",
        local_dir=str(RAW_DIR),
        allow_patterns=["annotations/*", "images/*"],
        max_workers=16,
    )

    all_stats = {}
    for split, ann_file in SPLITS.items():
        all_stats[split] = convert_split(RAW_DIR, YOLO_DIR, split, ann_file)

    yaml_path = write_data_yaml(YOLO_DIR)
    verify_yolo_dataset(YOLO_DIR)
    print(f"\nDataset ready! data.yaml written to: {yaml_path}")
    print(json.dumps(all_stats, indent=2))


if __name__ == "__main__":
    main()
