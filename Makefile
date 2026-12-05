PYTHON_API ?= $(if $(wildcard apps/api/.venv/bin/python),apps/api/.venv/bin/python,$(if $(wildcard .venv-api/bin/python),.venv-api/bin/python,python3))
EDGE_ENV_FILE := $(if $(wildcard infra/edge/.env),--env-file infra/edge/.env,)

up:
	docker compose up -d

down:
	docker compose down

build:
	docker compose build

prepare-data-dirs:
	mkdir -p data/postgres data/uploads data/attachments data/backups

logs:
	docker compose logs -f

ps:
	docker compose ps

edge-bootstrap:
	./infra/edge/scripts/bootstrap.sh

edge-up:
	docker compose $(EDGE_ENV_FILE) -f infra/edge/docker-compose.yml up -d

edge-down:
	docker compose $(EDGE_ENV_FILE) -f infra/edge/docker-compose.yml down

edge-logs:
	docker compose $(EDGE_ENV_FILE) -f infra/edge/docker-compose.yml logs -f

edge-ps:
	docker compose $(EDGE_ENV_FILE) -f infra/edge/docker-compose.yml ps

edge-cert-renew:
	docker compose $(EDGE_ENV_FILE) -f infra/edge/docker-compose.yml run --rm -e ONE_SHOT=1 cert-renewer

migrate:
	docker compose run --rm api alembic upgrade head

makemigration:
	docker compose run --rm api alembic revision --autogenerate -m "$(name)"

seed:
	docker compose run --rm api python -m app.seed

migrate-bind-mounts:
	./infra/scripts/migrate_named_volumes_to_bind_mounts.sh

test-api:
	cd apps/api && uv run --locked python -m pytest

test-web:
	npm test --workspace=meinlager-web

lint:
	cd apps/api && uv run --locked python -m compileall -q app
	npm run lint --workspace=meinlager-web

.PHONY: api-types check-api-types
api-types:
	PYTHON_API=$(PYTHON_API) bash infra/scripts/api_types.sh

check-api-types:
	PYTHON_API=$(PYTHON_API) bash infra/scripts/api_types.sh --check

ml-install:
	$(PYTHON_API) -m pip install -r apps/api/ml/requirements.txt

ml-annotate:
	$(PYTHON_API) apps/api/ml/scripts/annotate_yolo.py --dataset-root apps/api/ml/datasets/meinlager-items --split train

ml-count-csv:
	@if [ -z "$(IMAGE_DIR)" ]; then echo "Usage: make ml-count-csv IMAGE_DIR=/abs/path COUNT=22 [GLOB='IMG_*.jpg'] [OUT=apps/api/ml/config/count_dataset.local.csv]"; exit 1; fi
	@if [ -z "$(COUNT)" ]; then echo "Usage: make ml-count-csv IMAGE_DIR=/abs/path COUNT=22 [GLOB='IMG_*.jpg'] [OUT=apps/api/ml/config/count_dataset.local.csv]"; exit 1; fi
	$(PYTHON_API) apps/api/ml/scripts/build_constant_count_csv.py --image-dir $(IMAGE_DIR) --count $(COUNT) --glob "$(or $(GLOB),*)" --output "$(or $(OUT),apps/api/ml/config/count_dataset.local.csv)"

ml-count-train:
	@if [ -z "$(DATASET_CSV)" ]; then echo "Usage: make ml-count-train DATASET_CSV=apps/api/ml/config/count_dataset.local.csv [MODEL_OUT=apps/api/ml/models/count-regressor.pkl]"; exit 1; fi
	$(PYTHON_API) apps/api/ml/scripts/train_count_regressor.py --dataset-csv $(DATASET_CSV) --model-out "$(or $(MODEL_OUT),apps/api/ml/models/count-regressor.pkl)"

ml-count-benchmark:
	@if [ -z "$(DATASET_CSV)" ]; then echo "Usage: make ml-count-benchmark DATASET_CSV=... [MODEL=... ] [EXACT=22]"; exit 1; fi
	$(PYTHON_API) apps/api/ml/scripts/benchmark_count_models.py --dataset-csv $(DATASET_CSV) $(if $(MODEL),--model $(MODEL),) $(if $(EXACT),--require-exact-count $(EXACT),)

ml-count-retrain:
	@if [ -z "$(DATASET_CSV)" ]; then echo "Usage: make ml-count-retrain DATASET_CSV=... [ACTIVE_MODEL=apps/api/ml/models/count-regressor.user22.pkl] [GATE_EXACT_MIN=0.95]"; exit 1; fi
	$(PYTHON_API) apps/api/ml/scripts/retrain_count_regressor.py --dataset-csv $(DATASET_CSV) --active-model "$(or $(ACTIVE_MODEL),apps/api/ml/models/count-regressor.user22.pkl)" --gate-exact-min "$(or $(GATE_EXACT_MIN),0.95)" $(if $(MODEL_OUT),--model-out "$(MODEL_OUT)",) $(if $(REPORT_DIR),--report-dir "$(REPORT_DIR)",) $(if $(IMAGE_SIZE),--image-size "$(IMAGE_SIZE)",) $(if $(K),--k "$(K)",)

ml-count-tune:
	@if [ -z "$(DATASET_CSV)" ]; then echo "Usage: make ml-count-tune DATASET_CSV=... [IMAGE_SIZES='64,96,128,160,192'] [K_VALUES='1,2,3,4,5,7,9'] [TOP_K=5] [REPORT_JSON=apps/api/ml/reports/count-tune.json]"; exit 1; fi
	$(PYTHON_API) apps/api/ml/scripts/tune_count_regressor.py --dataset-csv $(DATASET_CSV) --top-k "$(or $(TOP_K),5)" $(if $(IMAGE_SIZES),--image-sizes "$(IMAGE_SIZES)",) $(if $(K_VALUES),--k-values "$(K_VALUES)",) $(if $(REPORT_JSON),--report-json "$(REPORT_JSON)",)

ml-train:
	$(PYTHON_API) apps/api/ml/scripts/train_yolo.py --data apps/api/ml/config/dataset.example.yaml

ml-eval:
	@if [ -z "$(WEIGHTS)" ]; then echo "Usage: make ml-eval WEIGHTS=apps/api/ml/runs/item-counter/weights/best.pt"; exit 1; fi
	$(PYTHON_API) apps/api/ml/scripts/evaluate_count.py --weights $(WEIGHTS) --data apps/api/ml/config/dataset.example.yaml --split test

ml-export:
	@if [ -z "$(WEIGHTS)" ]; then echo "Usage: make ml-export WEIGHTS=apps/api/ml/runs/item-counter/weights/best.pt"; exit 1; fi
	$(PYTHON_API) apps/api/ml/scripts/export_onnx.py --weights $(WEIGHTS)

ml-predict:
	@if [ -z "$(WEIGHTS)" ]; then echo "Usage: make ml-predict WEIGHTS=... IMAGE=/abs/path/image.png"; exit 1; fi
	@if [ -z "$(IMAGE)" ]; then echo "Usage: make ml-predict WEIGHTS=... IMAGE=/abs/path/image.png"; exit 1; fi
	$(PYTHON_API) apps/api/ml/scripts/predict_count.py --weights $(WEIGHTS) --image $(IMAGE)
