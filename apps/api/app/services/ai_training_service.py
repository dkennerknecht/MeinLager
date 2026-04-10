from __future__ import annotations

import hashlib
import json
import os
import pickle
import shutil
import threading
from collections import defaultdict
from datetime import UTC, datetime
from pathlib import Path
from uuid import uuid4

import cv2
import numpy as np
from fastapi import UploadFile
from sqlalchemy import select
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import SessionLocal
from app.core.errors import api_error
from app.models.ai_training import AiTrainingRun, AiTrainingRunStatus, AiTrainingSample
from app.models.user import User
from app.services.audit_service import AuditService
from app.services.file_service import ALLOWED_IMAGE_TYPES, FileService


class AiTrainingService:
    default_image_sizes = [64, 96, 128, 160, 192]
    default_k_values = [1, 2, 3, 4, 5, 7, 9]

    def __init__(self, db: Session) -> None:
        self.db = db
        self.audit_service = AuditService(db)

    def list_samples(self) -> list[AiTrainingSample]:
        return list(self.db.scalars(select(AiTrainingSample).order_by(AiTrainingSample.created_at.desc())).all())

    def upload_samples(self, count: int, files: list[UploadFile], actor_user: User | None) -> list[AiTrainingSample]:
        if count < 0:
            raise api_error(400, "AI_TRAINING_COUNT_INVALID", "Count must be >= 0.")
        if not files:
            raise api_error(400, "AI_TRAINING_FILES_REQUIRED", "At least one image file is required.")

        storage = FileService(db=self.db).storage
        created: list[AiTrainingSample] = []
        for upload in files:
            content = upload.file.read()
            mime = upload.content_type or "application/octet-stream"
            if mime not in ALLOWED_IMAGE_TYPES:
                raise api_error(400, "AI_VALIDATION_FAILED", "Unsupported image MIME type.")
            if len(content) > settings.max_upload_size_mb * 1024 * 1024:
                raise api_error(413, "FILE_TOO_LARGE", "Uploaded file exceeds configured size limit.")

            _, relative_path = storage.save_bytes("ai-training", upload.filename or "training-image.bin", content)
            sample = AiTrainingSample(
                count=count,
                image_path=relative_path,
                original_name=upload.filename,
                mime_type=mime,
                file_size_bytes=len(content),
                created_by_user_id=actor_user.id if actor_user else None,
            )
            self.db.add(sample)
            created.append(sample)

        self.db.commit()
        for sample in created:
            self.db.refresh(sample)
            self.audit_service.log_event(
                entity_type="ai_training_sample",
                entity_id=sample.id,
                action="AI_TRAINING_SAMPLE_ADDED",
                actor_user_id=sample.created_by_user_id,
                title="Training-Bild hinzugefügt",
                description=f"Count {sample.count} für {sample.original_name or 'Bild'} gespeichert.",
            )
        self.db.commit()
        return created

    def list_runs(self) -> list[AiTrainingRun]:
        return list(self.db.scalars(select(AiTrainingRun).order_by(AiTrainingRun.created_at.desc())).all())

    def get_run(self, run_id: str) -> AiTrainingRun:
        run = self.db.get(AiTrainingRun, run_id)
        if not run:
            raise api_error(404, "AI_TRAINING_RUN_NOT_FOUND", "Training run not found.")
        return run

    def start_run(
        self,
        actor_user: User | None,
        gate_exact_min: float = 0.95,
        image_sizes: list[int] | None = None,
        k_values: list[int] | None = None,
    ) -> AiTrainingRun:
        if gate_exact_min < 0 or gate_exact_min > 1:
            raise api_error(400, "AI_TRAINING_GATE_INVALID", "gate_exact_min must be between 0 and 1.")

        image_sizes = self._sanitize_values(image_sizes, self.default_image_sizes, "image_sizes")
        k_values = self._sanitize_values(k_values, self.default_k_values, "k_values")
        self._assert_no_running_run()

        run = AiTrainingRun(
            status=AiTrainingRunStatus.RUNNING,
            started_at=datetime.now(UTC),
            gate_exact_min=float(gate_exact_min),
            summary_json={
                "stage": "QUEUED",
                "image_sizes": image_sizes,
                "k_values": k_values,
            },
            created_by_user_id=actor_user.id if actor_user else None,
        )
        self.db.add(run)
        self.db.commit()
        self.db.refresh(run)

        self.audit_service.log_event(
            entity_type="ai_training_run",
            entity_id=run.id,
            action="AI_TRAINING_STARTED",
            actor_user_id=run.created_by_user_id,
            title="ML-Training gestartet",
            description="Count-ML Training wurde gestartet.",
            meta={"gate_exact_min": gate_exact_min, "image_sizes": image_sizes, "k_values": k_values},
        )
        self.db.commit()

        if not self._run_workers_async():
            self._execute_run(run.id, image_sizes=image_sizes, k_values=k_values)
            self.db.refresh(run)
            return run

        thread = threading.Thread(target=self._run_thread, args=(run.id, image_sizes, k_values), daemon=True)
        thread.start()
        return run

    @classmethod
    def _run_thread(cls, run_id: str, image_sizes: list[int], k_values: list[int]) -> None:
        db = SessionLocal()
        service = cls(db)
        try:
            service._execute_run(run_id, image_sizes=image_sizes, k_values=k_values)
        finally:
            db.close()

    def _execute_run(self, run_id: str, image_sizes: list[int], k_values: list[int]) -> None:
        run = self.db.get(AiTrainingRun, run_id)
        if not run:
            return

        try:
            samples = list(self.db.scalars(select(AiTrainingSample).order_by(AiTrainingSample.created_at.asc(), AiTrainingSample.id.asc())).all())
            if len(samples) < 4:
                raise RuntimeError("At least 4 training images are required.")

            self._update_stage(run, "PREPARING_DATASET", {"sample_count": len(samples)})
            train_indices, test_indices, split_stats = self._build_split(samples)
            if not train_indices or not test_indices:
                raise RuntimeError("Train/test split failed. Add more images per count class.")

            y_all = np.array([sample.count for sample in samples], dtype=np.int32)
            path_all = [self._resolve_sample_path(sample) for sample in samples]

            self._update_stage(run, "EVALUATING_CONFIGS", {"config_count": len(image_sizes) * len(k_values)})
            feature_cache: dict[int, np.ndarray] = {}
            config_results: list[dict] = []

            for image_size in image_sizes:
                features = np.stack([self._extract_features(path, image_size=image_size) for path in path_all], axis=0)
                feature_cache[image_size] = features
                x_train = features[train_indices]
                y_train = y_all[train_indices]
                x_test = features[test_indices]
                y_test = y_all[test_indices]

                for k in k_values:
                    y_pred_raw = self._knn_predict(x_train, y_train, x_test, k)
                    metrics = self._summarize(y_test, y_pred_raw)
                    config_results.append(
                        {
                            "image_size": int(image_size),
                            "k": int(k),
                            "metrics_test": metrics,
                        }
                    )

            config_results.sort(key=lambda entry: (-entry["metrics_test"]["exact_match_rate"], entry["metrics_test"]["mae"]))
            best = config_results[0]

            self._update_stage(run, "TRAINING_BEST_MODEL", {"best": best})
            best_image_size = int(best["image_size"])
            best_k = int(best["k"])
            features = feature_cache[best_image_size]
            x_train = features[train_indices]
            y_train = y_all[train_indices]
            x_test = features[test_indices]
            y_test = y_all[test_indices]
            y_train_pred = self._knn_predict(x_train, y_train, x_train, best_k)
            y_test_pred = self._knn_predict(x_train, y_train, x_test, best_k)
            train_metrics = self._summarize(y_train, y_train_pred)
            test_metrics = self._summarize(y_test, y_test_pred)

            trained_at = datetime.now(UTC).isoformat()
            descriptor = "|".join([run.id, trained_at, str(best_image_size), str(best_k), str(len(samples))])
            model_version = f"count-ml-{hashlib.sha256(descriptor.encode('utf-8')).hexdigest()[:12]}"

            active_model_path = self._resolve_path(settings.count_ml_model_path)
            active_model_path.parent.mkdir(parents=True, exist_ok=True)
            candidate_model_path = active_model_path.with_name(f"{active_model_path.stem}.candidate-{run.id}{active_model_path.suffix}")

            artifact = {
                "model_type": "count_regressor_knn",
                "image_size": best_image_size,
                "k": best_k,
                "x_train": x_train.astype(np.float32),
                "y_train": y_train.astype(np.int32),
                "dataset_source": "ai_training_samples",
                "sample_count": len(samples),
                "unique_counts": sorted({int(value) for value in y_all}),
                "paths": [str(path) for path in path_all],
                "trained_at": trained_at,
                "model_version": model_version,
                "metrics": {
                    "train": train_metrics,
                    "test": test_metrics,
                },
                "split_stats": split_stats,
            }
            with candidate_model_path.open("wb") as file:
                pickle.dump(artifact, file)

            reports_dir = self._resolve_path(settings.count_ml_reports_dir)
            reports_dir.mkdir(parents=True, exist_ok=True)
            report_path = reports_dir / f"count-train-run-{run.id}.json"
            gate_passed = float(test_metrics["exact_match_rate"]) >= float(run.gate_exact_min)

            promoted = False
            if gate_passed:
                tmp_path = Path(str(active_model_path) + f".tmp.{uuid4().hex}")
                shutil.copy2(candidate_model_path, tmp_path)
                os.replace(tmp_path, active_model_path)
                promoted = True

            report = {
                "run_id": run.id,
                "trained_at": trained_at,
                "model_version": model_version,
                "gate": {
                    "threshold": float(run.gate_exact_min),
                    "actual": float(test_metrics["exact_match_rate"]),
                    "passed": gate_passed,
                },
                "split_stats": split_stats,
                "best": best,
                "metrics": {
                    "train": train_metrics,
                    "test": test_metrics,
                },
                "top_configs": config_results[:10],
                "promoted": promoted,
                "candidate_model_path": str(candidate_model_path),
                "active_model_path": str(active_model_path),
            }
            report_path.write_text(json.dumps(report, indent=2), encoding="utf-8")

            run.status = AiTrainingRunStatus.SUCCESS
            run.completed_at = datetime.now(UTC)
            run.gate_passed = gate_passed
            run.promoted = promoted
            run.active_model_path = str(active_model_path)
            run.candidate_model_path = str(candidate_model_path)
            run.report_path = str(report_path)
            run.summary_json = {
                "stage": "COMPLETED",
                "model_version": model_version,
                "trained_at": trained_at,
                "best": best,
                "metrics": {
                    "train": train_metrics,
                    "test": test_metrics,
                },
                "top_configs": config_results[:5],
                "split_stats": split_stats,
            }
            run.error_message = None
            self.audit_service.log_event(
                entity_type="ai_training_run",
                entity_id=run.id,
                action="AI_TRAINING_COMPLETED",
                actor_user_id=run.created_by_user_id,
                title="ML-Training abgeschlossen",
                description="Count-ML Training wurde abgeschlossen.",
                meta={"gate_passed": gate_passed, "promoted": promoted, "model_version": model_version},
            )
            self.db.commit()
        except Exception as error:  # noqa: BLE001
            run.status = AiTrainingRunStatus.FAILED
            run.completed_at = datetime.now(UTC)
            run.error_message = str(error)
            run.summary_json = {**(run.summary_json or {}), "stage": "FAILED"}
            self.audit_service.log_event(
                entity_type="ai_training_run",
                entity_id=run.id,
                action="AI_TRAINING_FAILED",
                actor_user_id=run.created_by_user_id,
                title="ML-Training fehlgeschlagen",
                description="Count-ML Training konnte nicht abgeschlossen werden.",
                meta={"error": str(error)},
            )
            self.db.commit()

    def _build_split(self, samples: list[AiTrainingSample]) -> tuple[list[int], list[int], dict]:
        grouped: dict[int, list[tuple[int, AiTrainingSample]]] = defaultdict(list)
        for index, sample in enumerate(samples):
            grouped[sample.count].append((index, sample))

        train_indices: list[int] = []
        test_indices: list[int] = []
        split_stats: dict[int, dict[str, int]] = {}
        for count, rows in sorted(grouped.items()):
            rows.sort(key=lambda entry: (entry[1].created_at, entry[1].id))
            train_for_count = 0
            test_for_count = 0
            if len(rows) == 1:
                train_indices.append(rows[0][0])
                train_for_count = 1
            else:
                for local_index, (global_index, _sample) in enumerate(rows):
                    if local_index % 5 == 0:
                        test_indices.append(global_index)
                        test_for_count += 1
                    else:
                        train_indices.append(global_index)
                        train_for_count += 1
            split_stats[count] = {"train": train_for_count, "test": test_for_count}

        if not test_indices and train_indices:
            moved = train_indices.pop()
            test_indices.append(moved)
            moved_count = samples[moved].count
            split_stats[moved_count]["train"] -= 1
            split_stats[moved_count]["test"] += 1

        return train_indices, test_indices, split_stats

    def _update_stage(self, run: AiTrainingRun, stage: str, extra: dict | None = None) -> None:
        summary = run.summary_json or {}
        summary["stage"] = stage
        if extra:
            summary.update(extra)
        run.summary_json = summary
        self.db.commit()

    @staticmethod
    def _sanitize_values(values: list[int] | None, fallback: list[int], label: str) -> list[int]:
        next_values = fallback if not values else [int(value) for value in values]
        next_values = sorted({value for value in next_values if value > 0})
        if not next_values:
            raise api_error(400, "AI_TRAINING_CONFIG_INVALID", f"{label} must contain positive integers.")
        return next_values

    @staticmethod
    def _knn_predict(x_train: np.ndarray, y_train: np.ndarray, x_eval: np.ndarray, k: int) -> np.ndarray:
        k = max(1, min(k, len(x_train)))
        predictions: list[float] = []
        for vector in x_eval:
            distances = np.sum((x_train - vector) ** 2, axis=1)
            nearest = np.argpartition(distances, k - 1)[:k]
            predictions.append(float(np.mean(y_train[nearest])))
        return np.array(predictions, dtype=np.float32)

    @staticmethod
    def _summarize(expected: np.ndarray, predicted_raw: np.ndarray) -> dict:
        rounded = np.array([max(0, int(round(float(value)))) for value in predicted_raw], dtype=np.int32)
        mae = float(np.mean(np.abs(rounded - expected)))
        exact = float(np.mean(rounded == expected))
        return {
            "samples": int(len(expected)),
            "mae": round(mae, 4),
            "exact_match_rate": round(exact, 4),
            "min": int(rounded.min()) if len(rounded) else None,
            "max": int(rounded.max()) if len(rounded) else None,
        }

    @staticmethod
    def _extract_features(image_path: Path, image_size: int) -> np.ndarray:
        image = cv2.imread(str(image_path), cv2.IMREAD_GRAYSCALE)
        if image is None:
            raise RuntimeError(f"Unable to decode image: {image_path}")

        resized = cv2.resize(image, (image_size, image_size), interpolation=cv2.INTER_AREA)
        resized_float = resized.astype(np.float32) / 255.0
        flat = resized_float.flatten()
        edges = cv2.Canny(resized, threshold1=60, threshold2=160)
        lap_var = float(cv2.Laplacian(resized, cv2.CV_64F).var())
        extras = np.array(
            [
                float(resized_float.mean()),
                float(resized_float.std()),
                float(np.percentile(resized_float, 10)),
                float(np.percentile(resized_float, 50)),
                float(np.percentile(resized_float, 90)),
                float(np.count_nonzero(edges) / edges.size),
                lap_var,
            ],
            dtype=np.float32,
        )
        return np.concatenate([flat, extras], dtype=np.float32)

    @staticmethod
    def _resolve_path(path_value: str) -> Path:
        path = Path(path_value).expanduser()
        if path.is_absolute():
            return path.resolve()
        return (Path.cwd() / path).resolve()

    def _run_workers_async(self) -> bool:
        backend_name = ""
        try:
            bind = self.db.get_bind()
            if bind is not None and bind.dialect and bind.dialect.name:
                backend_name = bind.dialect.name
        except Exception:  # noqa: BLE001
            backend_name = ""
        if not backend_name:
            backend_name = make_url(settings.database_url).get_backend_name()
        return backend_name == "postgresql"

    @staticmethod
    def serialize_sample(sample: AiTrainingSample) -> dict:
        return {
            "id": str(sample.id),
            "count": sample.count,
            "image_path": sample.image_path,
            "original_name": sample.original_name,
            "mime_type": sample.mime_type,
            "file_size_bytes": sample.file_size_bytes,
            "created_by_user_id": str(sample.created_by_user_id) if sample.created_by_user_id else None,
            "created_at": sample.created_at,
        }

    @staticmethod
    def serialize_run(run: AiTrainingRun) -> dict:
        return {
            "id": str(run.id),
            "status": str(run.status),
            "started_at": run.started_at,
            "completed_at": run.completed_at,
            "gate_exact_min": run.gate_exact_min,
            "gate_passed": run.gate_passed,
            "promoted": bool(run.promoted),
            "active_model_path": run.active_model_path,
            "candidate_model_path": run.candidate_model_path,
            "report_path": run.report_path,
            "summary_json": run.summary_json,
            "error_message": run.error_message,
            "created_by_user_id": str(run.created_by_user_id) if run.created_by_user_id else None,
            "created_at": run.created_at,
        }

    def _assert_no_running_run(self) -> None:
        running = self.db.scalar(
            select(AiTrainingRun.id).where(AiTrainingRun.status.in_([AiTrainingRunStatus.PENDING, AiTrainingRunStatus.RUNNING])).limit(1)
        )
        if running:
            raise api_error(409, "AI_TRAINING_ALREADY_RUNNING", "Another training run is already running.")

    @staticmethod
    def _resolve_sample_path(sample: AiTrainingSample) -> Path:
        path = Path(settings.upload_dir) / sample.image_path
        return path.resolve()
