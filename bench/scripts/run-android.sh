#!/usr/bin/env bash
# Runs an already built benchmark APK on an Android device/emulator N times and keeps the result lines.
# Usage: bench/scripts/run-android.sh <adb-serial> <path/to/app.apk> <package> <label> [runs=5]
# Writes bench/results/bench-android-<label>-run<i>.txt (one line per measurement, plus nitro-expo's install time).
set -euo pipefail
serial=$1 apk=$2 package=$3 label=$4 runs=${5:-5}
root=$(cd "$(dirname "$0")/../.." && pwd)
adb="${ANDROID_HOME:-$HOME/Library/Android/sdk}/platform-tools/adb"
"$adb" -s "$serial" install -r "$apk" > /dev/null
component=$("$adb" -s "$serial" shell cmd package resolve-activity --brief -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -p "$package" | tail -1)
for run in $(seq 1 "$runs"); do
  "$adb" -s "$serial" shell am force-stop "$package"
  "$adb" -s "$serial" logcat -c
  "$adb" -s "$serial" shell am start -n "$component" > /dev/null
  waited=0
  until "$adb" -s "$serial" logcat -d | grep -q '\[bench\] json'; do
    sleep 2; waited=$((waited + 2))
    if [ "$waited" -gt 300 ]; then echo "run $run: no result after 300 s" >&2; break; fi
  done
  capture=$("$adb" -s "$serial" logcat -d)
  {
    echo "$capture" | grep -oE "attached to NitroUI's runtime in [0-9.]+ ms" | head -1 || true
    echo "$capture" | grep -oE '\[bench\] [a-z-]+ +(firstAccess|noop|add|noopAsync|noopAsyncHop) +median.*' || true
  } > "$root/bench/results/bench-android-$label-run$run.txt"
  echo "run $run: $(wc -l < "$root/bench/results/bench-android-$label-run$run.txt") lines"
done
"$adb" -s "$serial" shell am force-stop "$package"
