#!/bin/sh
set -eu

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
ROOT_DIR="$(CDPATH= cd -- "$SCRIPT_DIR/.." && pwd)"
cd "$ROOT_DIR"

SERVICE="${1:-${SERVICE_NAME:-gateway}}"
export NODE_ENV="${NODE_ENV:-production}"

case "$SERVICE" in
  gateway|api-gateway)
    export PORT="${PORT:-3000}"
    echo "[MisainaHUB Backend] Starting API Gateway on port $PORT..."
    exec npx tsx backend/gateway/server.ts
    ;;
  fullstack)
    export PORT="${PORT:-3000}"
    echo "[MisainaHUB] Starting Fullstack Gateway + Static Frontend on port $PORT..."
    exec npx tsx server.ts
    ;;
  auth-service|hr-payroll-service|sales-crm-service|inventory-service|finance-projects-service|bigdata-analytics-service|docs-signature-service|entraide-service)
    export STANDALONE_SERVICE="true"
    echo "[MisainaHUB Backend] Starting microservice $SERVICE on port ${PORT:-auto}..."
    exec npx tsx "backend/services/${SERVICE}/index.ts"
    ;;
  *)
    echo "Unknown SERVICE_NAME: $SERVICE" >&2
    echo "Valid values: gateway | fullstack | auth-service | hr-payroll-service | sales-crm-service | inventory-service | finance-projects-service | bigdata-analytics-service | docs-signature-service | entraide-service" >&2
    exit 1
    ;;
esac
