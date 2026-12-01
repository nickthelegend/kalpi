#!/usr/bin/env bash
# Serialize memory-intensive jobs across the Grokbot checkouts.
set -eu
root="$(cd "$(dirname "$0")/.." && pwd)"
locks="${SECRET_TALLY_LOCK_DIR:-$root/../../.locks}"
[[ -d "$locks" ]] || locks="$root/.data/locks"
mkdir -p "$locks"
lock="$locks/heavy"
while ! mkdir "$lock" 2>/dev/null; do
  owner=$(cat "$lock/pid" 2>/dev/null || :)
  if [[ "$owner" =~ ^[0-9]+$ ]] && ! kill -0 "$owner" 2>/dev/null && [[ "$(cat "$lock/pid" 2>/dev/null)" == "$owner" ]]; then
    rm -rf "$lock"
  else
    sleep 30
  fi
done
echo "$$" > "$lock/pid"
release() { [[ "$(cat "$lock/pid" 2>/dev/null)" != "$$" ]] || rm -rf "$lock"; }
trap release EXIT
trap 'exit 130' INT TERM
"$@"
