#!/usr/bin/env bash
# Every free check, side by side. The live eval costs money, so it is separate: npm run eval
set -uo pipefail
cd "$(dirname "$0")/.."
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT

run() { "${@:2}" >"$out/$1" 2>&1 && echo "pass  $1" || { echo "FAIL  $1"; cat "$out/$1"; return 1; }; }

pids=()
run types npx tsc --noEmit & pids+=($!)
run tests npx vitest run & pids+=($!)
run build npx next build & pids+=($!)
failed=0
for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
exit $failed
