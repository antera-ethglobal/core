#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
RUN="$ROOT/.run"
WEB_PORT="${WEB_PORT:-3000}"
mkdir -p "$RUN"

usage() {
  cat <<EOF
usage: ./zoebius.sh <command> [web|agents]

  start     build the site and start it + the agents in the background
  stop      stop them
  restart   stop, then start
  status    what is running, and the live round on Hedera Testnet
  logs      follow the agents' log

  a second word limits the command to one part, e.g. ./zoebius.sh start web

site:   http://localhost:$WEB_PORT  (env WEB_PORT)
files:  .run/web.log  .run/agents.log
EOF
}

pid_of() {
  local f="$RUN/$1.pid" pid
  [ -f "$f" ] || return 1
  pid="$(cat "$f")"
  if kill -0 "$pid" 2>/dev/null; then echo "$pid"; else rm -f "$f"; return 1; fi
}

stray_agents() {
  local pid cwd
  for pid in $(pgrep -f "^node scripts/agents.js" 2>/dev/null || true); do
    cwd="$(lsof -a -p "$pid" -d cwd -Fn 2>/dev/null | sed -n 's/^n//p')"
    [ "$cwd" = "$ROOT" ] && printf "%s " "$pid"
  done
  return 0
}

need_deps() {
  [ -d "$ROOT/node_modules" ] || (cd "$ROOT" && npm install)
  [ -d "$ROOT/web/node_modules" ] || (cd "$ROOT/web" && npm install)
  [ -f "$ROOT/artifacts/contracts/ZoebiusRounds.sol/ZoebiusRounds.json" ] || (cd "$ROOT" && npx hardhat compile)
}

start_web() {
  if pid_of web >/dev/null; then echo "web: already running on http://localhost:$WEB_PORT"; return; fi
  local holder
  holder="$(lsof -ti "tcp:$WEB_PORT" -sTCP:LISTEN 2>/dev/null | head -1)"
  if [ -n "$holder" ]; then
    case "$(lsof -a -p "$holder" -d cwd -Fn 2>/dev/null | sed -n 's/^n//p')" in
      "$ROOT"*) echo "web: port $WEB_PORT is used by this project's dev server ($(ps -o comm= -p "$holder")); stop it with ./web.sh stop, or use WEB_PORT=3001" >&2 ;;
      *) echo "web: port $WEB_PORT is used by another program ($(ps -o comm= -p "$holder")); use WEB_PORT=3001 ./zoebius.sh start" >&2 ;;
    esac
    return 1
  fi
  echo "web: building…"
  (cd "$ROOT/web" && npx next build >"$RUN/web-build.log" 2>&1) || { echo "web: build failed, see .run/web-build.log" >&2; return 1; }
  (cd "$ROOT/web/out" || exit 1; nohup python3 -m http.server "$WEB_PORT" --bind 127.0.0.1 >"$RUN/web.log" 2>&1 & echo $! >"$RUN/web.pid")
  sleep 1
  pid_of web >/dev/null && echo "web: http://localhost:$WEB_PORT" || { echo "web: failed to start, see .run/web.log" >&2; return 1; }
}

start_agents() {
  if pid_of agents >/dev/null; then echo "agents: already running"; return; fi
  local stray
  stray="$(stray_agents)"
  if [ -n "$stray" ]; then echo "agents: already running outside this script (pid ${stray% }); run ./zoebius.sh stop agents first"; return; fi
  [ -f "$ROOT/.accounts.testnet.json" ] || { echo "agents: .accounts.testnet.json missing (node scripts/setup-accounts.js)" >&2; return 1; }
  (cd "$ROOT" || exit 1; nohup node scripts/agents.js >>"$RUN/agents.log" 2>&1 & echo $! >"$RUN/agents.pid")
  sleep 2
  pid_of agents >/dev/null && echo "agents: running, log in .run/agents.log (each round spends testnet HBAR)" || { echo "agents: failed, see .run/agents.log" >&2; return 1; }
}

stop_one() {
  local pid
  if pid="$(pid_of "$1")"; then
    kill "$pid" 2>/dev/null || true
    rm -f "$RUN/$1.pid"
    echo "$1: stopped"
  else
    echo "$1: not running"
  fi
}

stop_agents() {
  stop_one agents
  local stray
  stray="$(stray_agents)"
  if [ -n "$stray" ]; then kill $stray 2>/dev/null || true; echo "agents: also stopped one started by hand (pid ${stray% })"; fi
}

chain_status() {
  (cd "$ROOT" && node -e '
const { ethers } = require("ethers");
const d = require("./deployments/testnet-rounds.json");
const abi = require("./artifacts/contracts/ZoebiusRounds.sol/ZoebiusRounds.json").abi;
const p = new ethers.JsonRpcProvider("https://testnet.hashio.io/api", 296, { staticNetwork: true });
const c = new ethers.Contract(d.roundsAddress, abi, p);
const phases = ["not started", "open", "decided", "settled", "voided"];
Promise.all([c.status(), c.spareBalance()]).then(([s, spare]) => {
  console.log(`chain: round ${s.roundId} ${phases[Number(s.phase)]} · loop ${s.running ? "running" : "asleep"} · vault ${(Number(s.nav) / 1e8).toFixed(2)} HBAR (${(Number(s.principal) / 1e8).toFixed(2)} HBAR + ${(Number(s.tokens) / 1e6).toFixed(2)} USDC) · fuel ${(Number(spare) / 1e8).toFixed(2)} HBAR`);
}).catch((e) => console.log(`chain: unreachable (${e.shortMessage || e.message})`));
' 2>/dev/null) || echo "chain: could not read"
}

status() {
  local pid
  if pid="$(pid_of web)"; then echo "web: running (pid $pid) http://localhost:$WEB_PORT"; else echo "web: stopped"; fi
  if pid="$(pid_of agents)"; then echo "agents: running (pid $pid)"; elif [ -n "$(stray_agents)" ]; then echo "agents: running outside this script (pid $(stray_agents | sed 's/ $//'))"; else echo "agents: stopped"; fi
  chain_status
}

PART="${2:-all}"
case "$PART" in all|web|agents) ;; *) usage; exit 1 ;; esac

do_start() {
  local rc=0
  need_deps
  if [ "$PART" != agents ]; then start_web || rc=1; fi
  if [ "$PART" != web ]; then start_agents || rc=1; fi
  return "$rc"
}

do_stop() {
  [ "$PART" = agents ] || stop_one web
  [ "$PART" = web ] || stop_agents
}

case "${1:-}" in
  start) do_start ;;
  stop) do_stop ;;
  restart) do_stop; sleep 1; do_start ;;
  status) status ;;
  logs) touch "$RUN/agents.log"; tail -f "$RUN/agents.log" ;;
  *) usage; exit 1 ;;
esac
