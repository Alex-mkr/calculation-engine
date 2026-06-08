#!/usr/bin/env bash
# run.sh — single entry point for the calculation-engine repo.
#
# This is a self-contained alternative to the Makefile — pick whichever you
# prefer; both delegate to docker-compose under the hood.
#
# Usage:
#   ./run.sh test    backend unit + integration (real postgres via dockertest)
#                    + frontend unit (if present) + Playwright E2E (if present)
#   ./run.sh dev     docker-compose dev stack with hot reload. Ctrl+C to stop.
#   ./run.sh prod    docker-compose prod stack, detached. Requires .env.
#   ./run.sh down    stop the dev stack
#   ./run.sh help    this message

set -euo pipefail
cd "$(dirname "$0")"

DEV_COMPOSE=(docker compose -f docker-compose.dev.yml)
PROD_COMPOSE=(docker compose -f docker-compose.prod.yml --env-file .env)

bold() { printf '\033[1m%s\033[0m\n' "$*"; }
err()  { printf >&2 '\033[31merror:\033[0m %s\n' "$*"; }

usage() {
    cat <<'USAGE'
run.sh — calculation-engine entry point

  ./run.sh test    backend unit + integration (dockertest) + frontend + e2e
  ./run.sh dev     docker-compose dev stack (hot reload). Ctrl+C to stop.
  ./run.sh prod    docker-compose prod stack, detached. Requires .env.
  ./run.sh down    stop dev stack
  ./run.sh help    this help text
USAGE
}

require_docker() {
    command -v docker >/dev/null 2>&1 || { err "docker is required"; exit 1; }
    docker info >/dev/null 2>&1        || { err "docker daemon is not running"; exit 1; }
}
require_go() {
    command -v go >/dev/null 2>&1 || { err "go is required (https://go.dev/dl/)"; exit 1; }
}

# Used by the e2e block as both an explicit call and a trap handler.
dev_down() { "${DEV_COMPOSE[@]}" down >/dev/null; }

cmd_test() {
    require_docker
    require_go

    bold "== backend unit"
    ( cd server && go vet ./... )
    ( cd server && go test -race -count=1 ./... )

    bold "== backend integration (real postgres via dockertest)"
    ( cd server && go test -race -count=1 -tags=integration ./test/integration/... )

    if [ -d client/node_modules ]; then
        bold "== frontend unit"
        # --if-present makes this a no-op until the 'test' npm script exists.
        ( cd client && npm run test --if-present )
    else
        bold "== frontend unit (skipped — run 'npm ci' in client/ to enable)"
    fi

    if compgen -G "client/playwright.config.*" >/dev/null; then
        bold "== e2e (playwright vs dev stack)"
        "${DEV_COMPOSE[@]}" up -d --build
        trap dev_down EXIT INT TERM
        ( cd client && npx playwright test )
        dev_down
        trap - EXIT INT TERM
    else
        bold "== e2e (skipped — no client/playwright.config.* yet)"
    fi

    bold "== all green"
}

cmd_dev() {
    require_docker
    cat <<EOF
== starting dev stack
  client:   http://localhost:3000
  server:   http://localhost:8080   (healthz, readyz)
  postgres: localhost:5432          (calc / calc / calculation_engine_dev)
  press Ctrl+C to stop
EOF
    "${DEV_COMPOSE[@]}" up --build
}

cmd_prod() {
    require_docker
    if [ ! -f .env ]; then
        err ".env is required for prod — copy .env.example to .env and edit it first"
        exit 1
    fi
    bold "== building and starting prod stack (detached)"
    "${PROD_COMPOSE[@]}" up --build -d
    bold "== running. tail logs with:"
    printf '   docker compose -f docker-compose.prod.yml --env-file .env logs -f\n'
}

cmd_down() {
    require_docker
    "${DEV_COMPOSE[@]}" down
}

case "${1:-help}" in
    test)            cmd_test ;;
    dev)             cmd_dev  ;;
    prod)            cmd_prod ;;
    down)            cmd_down ;;
    help|-h|--help)  usage    ;;
    *) err "unknown command: ${1:-}"; usage; exit 1 ;;
esac
