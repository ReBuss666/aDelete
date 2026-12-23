#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PORT_EXPLICIT="${PORT:+1}"
PORT="${PORT:-8080}"
CLOUDFLARED_PROTOCOL="${CLOUDFLARED_PROTOCOL:-http2}"

port_in_use() {
  bash -c "</dev/tcp/127.0.0.1/$1" 2>/dev/null
}

if ! command -v caddy >/dev/null 2>&1; then
  echo "Error: caddy is not installed" >&2
  exit 1
fi

if ! command -v cloudflared >/dev/null 2>&1; then
  echo "Error: cloudflared is not installed" >&2
  exit 1
fi

if port_in_use "$PORT"; then
  if [[ -n "$PORT_EXPLICIT" ]]; then
    echo "Error: port ${PORT} is already in use" >&2
    exit 1
  fi
  echo "Port ${PORT} is busy, searching for a free port..."
  FOUND_PORT=""
  for p in $(seq $((PORT + 1)) $((PORT + 20))); do
    if ! port_in_use "$p"; then
      FOUND_PORT="$p"
      break
    fi
  done
  if [[ -z "$FOUND_PORT" ]]; then
    echo "Error: no free port found in range ${PORT}-$((PORT + 20))" >&2
    exit 1
  fi
  PORT="$FOUND_PORT"
fi

export SITE_ROOT="$ROOT_DIR"
export PORT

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

# Wait until Caddy is listening and still alive
READY=0
for _ in {1..30}; do
  if ! kill -0 "$CADDY_PID" 2>/dev/null; then
    echo "Error: Caddy exited unexpectedly" >&2
    exit 1
  fi
  if port_in_use "$PORT"; then
    READY=1
    break
  fi
  sleep 0.1
done

if [[ "$READY" -ne 1 ]] || ! kill -0 "$CADDY_PID" 2>/dev/null; then
  echo "Error: Caddy did not start listening on 127.0.0.1:${PORT}" >&2
  exit 1
fi

echo "Starting Cloudflare Quick Tunnel (protocol: ${CLOUDFLARED_PROTOCOL})..."
cloudflared tunnel --no-autoupdate --protocol "${CLOUDFLARED_PROTOCOL}" --url "http://127.0.0.1:${PORT}"
