#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
WEB="$ROOT/web"
WEB_PORT="${WEB_PORT:-3000}"
SERVICE_PORT="${SERVICE_PORT:-4040}"
export SERVICE_PORT
export NEXT_PUBLIC_SERVICE_URL="${NEXT_PUBLIC_SERVICE_URL:-http://127.0.0.1:$SERVICE_PORT}"

usage() {
  cat <<EOF
usage: ./web.sh <command>

  dev       web in dev mode            http://localhost:$WEB_PORT
  serve     build, then serve static   http://localhost:$WEB_PORT
  build     static build into web/out
  service   worker service only        http://127.0.0.1:$SERVICE_PORT
  all       service in background + web dev, ctrl-c stops both
  stop      stop anything on $WEB_PORT and $SERVICE_PORT

env: WEB_PORT, SERVICE_PORT
EOF
}

need_deps() {
  [ -d "$WEB/node_modules" ] || (cd "$WEB" && npm install)
  [ -d "$ROOT/node_modules" ] || (cd "$ROOT" && npm install)
}

port_free() {
  local pids
  pids="$(lsof -ti "tcp:$1" -sTCP:LISTEN 2>/dev/null || true)"
  [ -z "$pids" ] && return 0
  echo "port $1 busy ($(ps -o comm= -p $pids | xargs basename | sort -u | tr '\n' ' ')), restarting"
  kill $pids 2>/dev/null || true
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    lsof -ti "tcp:$1" -sTCP:LISTEN >/dev/null 2>&1 || return 0
    sleep 0.3
  done
  kill -9 $(lsof -ti "tcp:$1" -sTCP:LISTEN 2>/dev/null) 2>/dev/null || true
  sleep 0.3
}

run_dev() {
  port_free "$WEB_PORT"
  cd "$WEB" && npx next dev -p "$WEB_PORT"
}

run_build() {
  cd "$WEB" && npx next build
}

run_serve() {
  run_build
  port_free "$WEB_PORT"
  echo "serving $WEB/out on http://localhost:$WEB_PORT"
  cd "$WEB/out" && python3 -m http.server "$WEB_PORT" --bind 127.0.0.1
}

run_service() {
  port_free "$SERVICE_PORT"
  cd "$ROOT" && node src/service/server.js
}

run_all() {
  port_free "$SERVICE_PORT"
  port_free "$WEB_PORT"
  (cd "$ROOT" && node src/service/server.js) &
  SERVICE_PID=$!
  trap 'kill "$SERVICE_PID" 2>/dev/null || true' EXIT INT TERM
  run_dev
}

run_stop() {
  for p in "$WEB_PORT" "$SERVICE_PORT"; do
    pids="$(lsof -ti "tcp:$p" || true)"
    if [ -n "$pids" ]; then
      kill $pids 2>/dev/null; echo "stopped port $p"
    else
      echo "nothing on port $p"
    fi
  done
}

case "${1:-}" in
  dev) need_deps; run_dev ;;
  build) need_deps; run_build ;;
  serve) need_deps; run_serve ;;
  service) need_deps; run_service ;;
  all) need_deps; run_all ;;
  stop) run_stop ;;
  *) usage; exit 1 ;;
esac
