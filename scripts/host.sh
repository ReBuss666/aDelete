#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PORT="${PORT:-8080}"

export SITE_ROOT="$ROOT_DIR"
export PORT

if ! command -v caddy >/dev/null 2>&1; then
  echo "Error: caddy is not installed" >&2
  exit 1
fi

if ! command -v cloudflared >/dev/null 2>&1; then
  echo "Error: cloudflared is not installed" >&2
  exit 1
fi

cleanup() {
  if [[ -n "${CADDY_PID:-}" ]] && kill -0 "$CADDY_PID" 2>/dev/null; then
    kill "$CADDY_PID" 2>/dev/null || true
    wait "$CADDY_PID" 2>/dev/null || true
  fi
}
trap cleanup EXIT INT TERM

echo "Starting Caddy on http://127.0.0.1:${PORT} (root: ${ROOT_DIR})..."
caddy run --config "${ROOT_DIR}/Caddyfile" --adapter caddyfile &
CADDY_PID=$!

# Wait briefly until Caddy is listening
for _ in {1..20}; do
  if ! kill -0 "$CADDY_PID" 2>/dev/null; then
    echo "Error: Caddy exited unexpectedly" >&2
    exit 1
  fi
  if bash -c "</dev/tcp/127.0.0.1/${PORT}" 2>/dev/null; then
    break
  fi
  sleep 0.1
done

echo "Starting Cloudflare Quick Tunnel..."
cloudflared tunnel --url "http://127.0.0.1:${PORT}"
