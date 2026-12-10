#!/usr/bin/env bash
# Uso, variáveis e portas: docs/testing.md#subir-e-derrubar.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

API_PORT="${SGB_E2E_API_PORT:-3334}"
DB_PORT="${SGB_E2E_DB_PORT:-5434}"
SMTP_PORT="${SGB_E2E_SMTP_PORT:-1025}"
MAILPIT_PORT="${SGB_E2E_MAILPIT_PORT:-8025}"
WEB_PORT="${SGB_E2E_WEB_PORT:-4173}"
PROJECT="${SGB_E2E_PROJECT:-sgb-e2e}"

# Estado por projeto: duas cópias do ambiente (SGB_E2E_PROJECT diferentes) a
# partir do mesmo diretório não derrubam a API uma da outra.
STATE_DIR="$ROOT_DIR/.e2e/$PROJECT"
PID_FILE="$STATE_DIR/api.pid"
LOG_FILE="$STATE_DIR/api.log"
STARTUP_TIMEOUT_SECONDS=60

# As portas acima vencem o que estiver nos arquivos: o Node não sobrescreve com
# --env-file uma variável que já está no ambiente.
export SGB_E2E_DB_PORT="$DB_PORT" SGB_E2E_SMTP_PORT="$SMTP_PORT" SGB_E2E_MAILPIT_PORT="$MAILPIT_PORT"
export PORT="$API_PORT"
export DATABASE_URL="postgres://postgres:postgres@localhost:$DB_PORT/sgb_e2e"
export EMAIL_HOST=localhost
export EMAIL_PORT="$SMTP_PORT"
export CORS_ALLOWED_ORIGIN="http://localhost:$WEB_PORT"
export NODE_ENV=test

ENV_FILES=(--env-file=.env.e2e.example --env-file-if-exists=.env.e2e)

compose() {
  docker compose -p "$PROJECT" --profile e2e "$@"
}

fail() {
  echo "e2e: $*" >&2
  exit 1
}

port_in_use() {
  node -e '
    const socket = require("net").connect(Number(process.argv[1]), "127.0.0.1")
    socket.on("connect", () => process.exit(0))
    socket.on("error", () => process.exit(1))
  ' "$1"
}

api_pid() {
  [[ -f "$PID_FILE" ]] || return 1
  local pid
  pid="$(cat "$PID_FILE")"
  kill -0 "$pid" 2>/dev/null || return 1
  echo "$pid"
}

service_running() {
  compose ps --status running --services 2>/dev/null | grep -x "$1" >/dev/null
}

assert_port_free() {
  local port="$1" name="$2" variable="$3"
  if port_in_use "$port"; then
    fail "a porta $port ($name) já está em uso por outro processo. Libere-a ou troque com $variable=<porta> (e SGB_E2E_PROJECT=<nome> para não reaproveitar os containers de outra cópia)."
  fi
}

# O build só roda se o dist/ faltar ou estiver mais velho que o código: outra
# cópia do ambiente pode estar rodando a partir do mesmo dist/.
dist_is_stale() {
  [[ -f dist/main.js ]] || return 0
  [[ -n "$(find src package.json package-lock.json tsconfig.json tsconfig.build.json nest-cli.json -newer dist/main.js -print -quit)" ]]
}

stop_api() {
  local pid
  if pid="$(api_pid)"; then
    kill "$pid"
    for _ in $(seq 1 20); do
      kill -0 "$pid" 2>/dev/null || break
      sleep 0.5
    done
    kill -0 "$pid" 2>/dev/null && kill -9 "$pid"
    echo "e2e: API parada (pid $pid)."
  fi
  rm -f "$PID_FILE"
}

print_urls() {
  echo "API:     http://localhost:$API_PORT"
  echo "Mailpit: http://localhost:$MAILPIT_PORT"
  echo "Banco:   $DATABASE_URL"
  echo "Log da API: $LOG_FILE"
}

up() {
  command -v docker >/dev/null || fail "docker não encontrado."
  [[ -d node_modules ]] || npm ci

  stop_api

  assert_port_free "$API_PORT" "API" SGB_E2E_API_PORT
  service_running db-e2e || assert_port_free "$DB_PORT" "Postgres do e2e" SGB_E2E_DB_PORT
  if ! service_running mailpit; then
    assert_port_free "$SMTP_PORT" "SMTP do Mailpit" SGB_E2E_SMTP_PORT
    assert_port_free "$MAILPIT_PORT" "painel do Mailpit" SGB_E2E_MAILPIT_PORT
  fi

  compose up -d --wait db-e2e mailpit

  if dist_is_stale; then
    npm run build
  else
    echo "e2e: dist/ em dia com o código, sem build."
  fi

  node "${ENV_FILES[@]}" ./node_modules/typeorm/cli.js migration:run --d dist/config/ormconfig.js
  node "${ENV_FILES[@]}" dist/common/database/seeds/e2e.seed.js

  mkdir -p "$STATE_DIR"
  nohup node "${ENV_FILES[@]}" dist/main >"$LOG_FILE" 2>&1 &
  echo $! >"$PID_FILE"

  for _ in $(seq 1 "$STARTUP_TIMEOUT_SECONDS"); do
    api_pid >/dev/null || { tail -n 30 "$LOG_FILE" >&2; fail "a API parou ao subir (log acima)."; }
    if port_in_use "$API_PORT"; then
      echo
      echo "e2e: ambiente de pé."
      print_urls
      return 0
    fi
    sleep 1
  done

  tail -n 30 "$LOG_FILE" >&2
  stop_api
  fail "a API não respondeu na porta $API_PORT em ${STARTUP_TIMEOUT_SECONDS}s (log acima)."
}

status() {
  local pid
  if pid="$(api_pid)"; then
    echo "API: rodando (pid $pid) em http://localhost:$API_PORT"
  else
    echo "API: parada"
  fi
  compose ps
}

down() {
  stop_api
  compose down
}

case "${1:-}" in
  up) up ;;
  status) status ;;
  down) down ;;
  *) fail "uso: scripts/e2e-env.sh up|status|down" ;;
esac
