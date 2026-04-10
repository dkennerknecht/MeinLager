# Local ML Training Setup (Item Count)

This folder contains a complete local training pipeline for object counting with YOLO.

## Goal

- Train a local detector model for your inventory objects.
- Predict object count from one image.
- Evaluate count quality (MAE, exact match rate, mean bias).
- Export ONNX for later backend inference integration.

## Folder Structure

```text
apps/api/ml/
  config/
    dataset.example.yaml
    count_dataset.example.csv
  datasets/
    meinlager-items/
      images/{train,val,test}/
      labels/{train,val,test}/
  models/
  runs/
  scripts/
    annotate_yolo.py
    build_constant_count_csv.py
    train_count_regressor.py
    benchmark_count_models.py
    train_yolo.py
    evaluate_count.py
    export_onnx.py
    predict_count.py
  requirements.txt
```

## 1) Install ML Dependencies

From repository root:

```bash
make ml-install
```

Or manually:

```bash
.venv-api/bin/python -m pip install -r apps/api/ml/requirements.txt
```

## Count-ML (no boxes)

If you only have `image + count`, use the count-regressor flow:

1. Build CSV from a folder (same count for all images):

```bash
make ml-count-csv IMAGE_DIR=/absolute/path/to/images COUNT=22 GLOB="IMG_84*.HEIC.jpg" OUT=apps/api/ml/config/count_dataset.local.csv
```

For exact numeric ranges:

```bash
.venv-api/bin/python apps/api/ml/scripts/build_constant_count_csv.py \
  --image-dir /absolute/path/to/images \
  --count 22 \
  --id-start 8464 \
  --id-end 8483 \
  --name-template "IMG_{id}.HEIC.jpg" \
  --output apps/api/ml/config/count_dataset.local.csv
```

2. Train count model:

```bash
make ml-count-train DATASET_CSV=apps/api/ml/config/count_dataset.local.csv MODEL_OUT=apps/api/ml/models/count-regressor.pkl
```

3. Compare OpenCV vs Count-ML:

```bash
make ml-count-benchmark DATASET_CSV=apps/api/ml/config/count_dataset.local.csv MODEL=apps/api/ml/models/count-regressor.pkl
```

Optional strict check (`all predictions must be 22`):

```bash
make ml-count-benchmark DATASET_CSV=apps/api/ml/config/count_dataset.local.csv MODEL=apps/api/ml/models/count-regressor.pkl EXACT=22
```

4. Retrain + Gate + Promote active model:

```bash
make ml-count-retrain DATASET_CSV=apps/api/ml/config/count_dataset.local.csv ACTIVE_MODEL=apps/api/ml/models/count-regressor.user22.pkl GATE_EXACT_MIN=0.95
```

This creates:

- candidate model artifact
- benchmark report under `apps/api/ml/reports/`
- active model update only if `exact_match_rate_test >= GATE_EXACT_MIN`

5. Auto-tune `image_size` + `k` before retrain:

```bash
make ml-count-tune DATASET_CSV=apps/api/ml/config/count_dataset.local.csv REPORT_JSON=apps/api/ml/reports/count-tune.json
```

The command prints best settings and a ready-to-run retrain command.

## 2) Prepare Dataset

Place images and labels in:

- `apps/api/ml/datasets/meinlager-items/images/train`
- `apps/api/ml/datasets/meinlager-items/images/val`
- `apps/api/ml/datasets/meinlager-items/images/test`
- `apps/api/ml/datasets/meinlager-items/labels/train`
- `apps/api/ml/datasets/meinlager-items/labels/val`
- `apps/api/ml/datasets/meinlager-items/labels/test`

Label format is standard YOLO txt:

```text
<class_id> <x_center> <y_center> <width> <height>
```

For this use case start with one class:

- `0 = item`

## 3) Create YOLO Labels (GUI)

If you do not have labels yet, use the annotator:

```bash
make ml-annotate
```

Controls:

- Left mouse drag: draw bounding box
- Right mouse or `u`: undo last box
- `d`: clear all boxes
- `n` or Enter: save and next image
- `p`: save and previous image
- `q` or Esc: save and quit

All saved labels are YOLO `.txt` files in `labels/<split>/...`.

## 4) Train

```bash
make ml-train
```

Manual example:

```bash
.venv-api/bin/python apps/api/ml/scripts/train_yolo.py \
  --data apps/api/ml/config/dataset.example.yaml \
  --model yolov8n.pt \
  --epochs 150 \
  --imgsz 1024 \
  --batch 16 \
  --device cpu
```

## 5) Evaluate Count Quality

```bash
make ml-eval WEIGHTS=apps/api/ml/runs/item-counter/weights/best.pt
```

This prints:

- MAE (mean absolute error)
- Exact match rate (count exactly correct)
- Mean bias (systematic over/under-counting)

Optional JSON report:

```bash
.venv-api/bin/python apps/api/ml/scripts/evaluate_count.py \
  --weights apps/api/ml/runs/item-counter/weights/best.pt \
  --report-json apps/api/ml/runs/item-counter/count-report.json
```

## 6) Predict Single Image Count

```bash
make ml-predict WEIGHTS=apps/api/ml/runs/item-counter/weights/best.pt IMAGE=/absolute/path/to/image.png
```

## 7) Export ONNX

```bash
make ml-export WEIGHTS=apps/api/ml/runs/item-counter/weights/best.pt
```

## Notes

- Keep train/val/test split stable for comparability.
- For robust counting, include overlap, shadow, and angle variation.
- Track failed examples and add them back into the next training cycle.
