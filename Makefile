PYTHON_API := $(if $(wildcard .venv-api/bin/python),.venv-api/bin/python,python3)

up:
	docker compose up -d

down:
	docker compose down

build:
	docker compose build

logs:
	docker compose logs -f

ps:
	docker compose ps

migrate:
	docker compose run --rm api alembic upgrade head

makemigration:
	docker compose run --rm api alembic revision --autogenerate -m "$(name)"

seed:
	docker compose run --rm api python -m app.seed

test-api:
	docker compose run --rm api pytest

test-web:
	docker compose run --rm web npm test

lint:
	docker compose run --rm api python -m compileall app && docker compose run --rm web npm run lint

ml-install:
	$(PYTHON_API) -m pip install -r apps/api/ml/requirements.txt

ml-annotate:
	$(PYTHON_API) apps/api/ml/scripts/annotate_yolo.py --dataset-root apps/api/ml/datasets/meinlager-items --split train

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
