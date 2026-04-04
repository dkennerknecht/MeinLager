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
