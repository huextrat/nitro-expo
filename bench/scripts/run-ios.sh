#!/usr/bin/env bash
# Runs an already built benchmark app on an iOS simulator N times and keeps the result lines.
# Usage: bench/scripts/run-ios.sh <simulator-udid> <path/to/App.app> <bundle-id> <label> [runs=5]
# Writes bench/results/bench-ios-<label>-run<i>.txt (one line per measurement, plus nitro-expo's install time).
set -euo pipefail
udid=$1 app=$2 bundle=$3 label=$4 runs=${5:-5}
root=$(cd "$(dirname "$0")/../.." && pwd)
xcrun simctl install "$udid" "$app"
for run in $(seq 1 "$runs"); do
  capture=$(mktemp)
  xcrun simctl spawn "$udid" log stream --style compact --level info \
    --predicate 'subsystem == "nitro-expo" OR composedMessage CONTAINS "[bench]"' > "$capture" 2>&1 &
  stream=$!
  sleep 2
  xcrun simctl terminate "$udid" "$bundle" 2>/dev/null || true
  xcrun simctl launch "$udid" "$bundle" > /dev/null
  waited=0
  until grep -q '\[bench\] json' "$capture"; do
    sleep 2; waited=$((waited + 2))
    if [ "$waited" -gt 300 ]; then echo "run $run: no result after 300 s" >&2; break; fi
  done
  sleep 3 # the unified log can deliver the last lines late
  kill "$stream" 2>/dev/null || true
  {
    grep -oE 'AppContext installed in [0-9.]+ ms' "$capture" | head -1 || true
    grep -oE '\[bench\] [a-z-]+ +(firstAccess|noop|add|noopAsync|noopAsyncHop) +median.*' "$capture"
  } > "$root/bench/results/bench-ios-$label-run$run.txt"
  rm -f "$capture"
  echo "run $run: $(wc -l < "$root/bench/results/bench-ios-$label-run$run.txt") lines"
done
