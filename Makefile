# Calculation Engine — top-level commands.
# Conventions: every target is idempotent; CI runs `make test`.

SHELL := /bin/bash

DEV_COMPOSE  := docker compose -f docker-compose.dev.yml
PROD_COMPOSE := docker compose -f docker-compose.prod.yml --env-file .env

POSTGRES_USER     ?= calc
POSTGRES_PASSWORD ?= calc
POSTGRES_DB       ?= calculation_engine_dev
DB_URL_DEV        := postgres://$(POSTGRES_USER):$(POSTGRES_PASSWORD)@localhost:5432/$(POSTGRES_DB)?sslmode=disable

.PHONY: help
help:
	@awk 'BEGIN {FS = ":.*##"; printf "\nUsage:\n  make \033[36m<target>\033[0m\n\nTargets:\n"} \
	  /^[a-zA-Z_-]+:.*?##/ { printf "  \033[36m%-22s\033[0m %s\n", $$1, $$2 }' $(MAKEFILE_LIST)

# ─── Lifecycle ──────────────────────────────────────────────────────────────
.PHONY: dev
dev: ## Start the dev stack (client + server + postgres, hot reload)
	$(DEV_COMPOSE) up --build

.PHONY: dev-detached
dev-detached: ## Start the dev stack detached
	$(DEV_COMPOSE) up -d --build

.PHONY: down
down: ## Stop the dev stack
	$(DEV_COMPOSE) down

.PHONY: nuke
nuke: ## Stop dev stack and remove volumes (DESTRUCTIVE — drops local dev DB)
	$(DEV_COMPOSE) down -v

.PHONY: prod
prod: ## Build and start the production-like stack (detached, uses .env)
	$(PROD_COMPOSE) up --build -d

.PHONY: prod-down
prod-down: ## Stop the production-like stack
	$(PROD_COMPOSE) down

# ─── Database / migrations ──────────────────────────────────────────────────
.PHONY: migrate-up
migrate-up: ## Apply migrations to the dev DB
	docker run --rm --network host -v $(PWD)/server/migrations:/migrations migrate/migrate:v4.17.1 \
	  -path=/migrations -database "$(DB_URL_DEV)" up

.PHONY: migrate-down
migrate-down: ## Roll back the most recent migration on the dev DB
	docker run --rm --network host -v $(PWD)/server/migrations:/migrations migrate/migrate:v4.17.1 \
	  -path=/migrations -database "$(DB_URL_DEV)" down 1

.PHONY: migrate-new
migrate-new: ## Create a new migration pair: make migrate-new name=add_foo
	@test -n "$(name)" || (echo "usage: make migrate-new name=<short_snake_name>" && exit 1)
	docker run --rm -v $(PWD)/server/migrations:/migrations migrate/migrate:v4.17.1 \
	  create -ext sql -dir /migrations -seq $(name)

.PHONY: sqlc
sqlc: ## Regenerate Go code from server/internal/db/queries/*.sql
	docker run --rm -v $(PWD)/server:/src -w /src sqlc/sqlc:latest generate

.PHONY: psql
psql: ## Open psql against the dev DB
	docker exec -it calc-postgres-dev psql -U $(POSTGRES_USER) -d $(POSTGRES_DB)

# ─── Tests ──────────────────────────────────────────────────────────────────
.PHONY: test
test: test-backend test-backend-int test-frontend test-e2e ## Run the full test suite (merge gate)

.PHONY: test-backend
test-backend: ## Backend unit tests
	cd server && go test -race -count=1 ./...

.PHONY: test-backend-int
test-backend-int: ## Backend integration tests against a real Postgres (dockertest)
	cd server && go test -race -count=1 -tags=integration ./test/integration/...

.PHONY: test-frontend
test-frontend: ## Frontend unit/component tests (Vitest)
	cd client && npm run test --if-present

.PHONY: test-e2e
test-e2e: ## Playwright E2E against the dev stack
	$(DEV_COMPOSE) up -d --build
	cd client && npx playwright test
	$(DEV_COMPOSE) down

# ─── Quality ────────────────────────────────────────────────────────────────
.PHONY: lint
lint: lint-backend lint-frontend ## Lint everything

.PHONY: lint-backend
lint-backend:
	cd server && go vet ./...
	@if command -v golangci-lint >/dev/null 2>&1; then \
	  cd server && golangci-lint run ./...; \
	else \
	  echo "golangci-lint not installed locally; skip"; \
	fi

.PHONY: lint-frontend
lint-frontend:
	cd client && npm run lint
	cd client && npx tsc --noEmit

.PHONY: fmt
fmt: ## Format Go and frontend code
	cd server && gofmt -w .
	cd client && npx prettier --write . --log-level warn || true

# ─── Setup ──────────────────────────────────────────────────────────────────
.PHONY: env
env: ## Copy .env.example to .env if .env is missing
	@test -f .env || (cp .env.example .env && echo "created .env (edit as needed)")

.PHONY: tidy
tidy: ## go mod tidy
	cd server && go mod tidy
