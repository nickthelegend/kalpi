#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")/.."
mode=${1:-app}
case "$mode" in app|verify) ;; *) echo "Usage: $0 [app|verify]" >&2; exit 2 ;; esac
# Grokbot checkouts share one heavy-job slot. Standalone clones use a local lock.
locks="${KALPI_LOCK_DIR:-../../.locks}"
[[ -d "$locks" ]] || locks=.data/locks
mkdir -p "$locks"
lock="$locks/heavy"
while ! mkdir "$lock" 2>/dev/null; do
  owner=$(cat "$lock/pid" 2>/dev/null || :)
  if [[ "$owner" =~ ^[0-9]+$ ]] && ! kill -0 "$owner" 2>/dev/null; then
    [[ "$(cat "$lock/pid" 2>/dev/null)" != "$owner" ]] || rm -rf "$lock"
  else
    echo "Waiting for the shared heavy lock…"
    sleep 30
  fi
done
echo "$$" > "$lock/pid"
stack=0
preview=''
compose=(docker compose -p "kalpi$$" -f scripts/compose.yml)
cleanup() {
  [[ -z "$preview" ]] || kill "$preview" 2>/dev/null || :
  if [[ "$stack" == 1 ]]; then "${compose[@]}" down -v >/dev/null || echo "Check disposable Compose project kalpi$$" >&2; fi
  [[ "$(cat "$lock/pid" 2>/dev/null)" != "$$" ]] || rm -rf "$lock"
}
trap cleanup EXIT
trap 'exit 130' INT TERM
ready() { curl -fsS -m 2 "http://127.0.0.1:$1/status" >/dev/null 2>&1; }
wait_for() {
  for ((i=0;i<60;i++)); do "$@" && return 0; sleep 1; done
  echo "Timed out waiting for $*" >&2; return 1
}
rpc_ready() { curl -fsS -m 2 -H 'Content-Type: application/json' -d '{"jsonrpc":"2.0","method":"eth_chainId","params":[],"id":1}' http://127.0.0.1:8645 | grep -q '0x17ed0'; }
docker info >/dev/null
cop=$(docker ps --filter publish=8701 --format '{{.ID}}' | head -1)
if [[ -z "$cop" ]]; then
  docker image inspect fhish-relayer:local --format '{{.Id}}' >/dev/null
  stack=1
  "${compose[@]}" up -d --pull never devchain
  wait_for rpc_ready
  "${compose[@]}" run --rm --no-deps dealer
  "${compose[@]}" up -d --pull never coprocessor node0 node1 node2
  cop=$("${compose[@]}" ps -q coprocessor)
fi
for port in 8701 8710 8711 8712; do wait_for ready "$port"; done
mkdir -p .data
docker exec "$cop" cat /repo/deployments/local.json > .data/docker-deployment.json
export KALPI_RELAYER_READY=1
(cd packages/contracts && forge build)
if [[ "$mode" == verify ]]; then
  (cd packages/contracts && forge test)
  node packages/node/src/e2e.mjs
  node packages/node/src/e2e.mjs --winner-only
else
  node packages/node/src/serve.mjs
  pnpm --dir packages/app build
  (cd packages/app && exec node node_modules/vite/bin/vite.js preview --host 127.0.0.1) &
  preview=$!
  wait "$preview"
fi
