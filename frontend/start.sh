#!/bin/sh
set -eu

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
ROOT_DIR="$(CDPATH= cd -- "$SCRIPT_DIR/.." && pwd)"

if command -v nginx >/dev/null 2>&1 && [ -d /usr/share/nginx/html ]; then
  echo "[MisainaHUB Frontend] Starting Nginx static server on port 80..."
  exec nginx -g "daemon off;"
fi

cd "$ROOT_DIR"

if [ "${DEV_MODE:-false}" = "true" ]; then
  echo "[MisainaHUB Frontend] Starting Vite dev server on port ${PORT:-5173}..."
  exec npx vite --host 0.0.0.0 --port "${PORT:-5173}"
fi

echo "[MisainaHUB Frontend] Building production bundle..."
npm run build
echo "[MisainaHUB Frontend] Starting Vite preview on port ${PORT:-4173}..."
exec npx vite preview --host 0.0.0.0 --port "${PORT:-4173}"
