#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 1 ]]; then
  echo "Usage: $0 /path/to/legion-guard-source-checkout" >&2
  exit 2
fi

BASE="$(cd "$1" && pwd)"
PATCH_FILE="$(cd "$(dirname "$0")" && pwd)/PATCH_FROM_0.2.7.diff"
TARGET="$BASE/src/legion_guard/proxy.py"
BASELINE_SHA256="c0ea449e8242dd2217a1c0f184cbad5009a404f121c61156e66b85b2e8ac0034"
EXPECTED_SHA256="8a27c3e5f9a3ea1304672e35214a6749838945330ffd9ad15ee30040bf98ad8c"

[[ -f "$PATCH_FILE" ]] || { echo "Patch file missing: $PATCH_FILE" >&2; exit 1; }
[[ -f "$TARGET" ]] || { echo "Target file missing: $TARGET" >&2; exit 1; }

CURRENT="$(sha256sum "$TARGET" | awk '{print $1}')"
if [[ "$CURRENT" == "$EXPECTED_SHA256" ]]; then
  echo "Guard 0.2.8 proxy patch already applied: $CURRENT"
  exit 0
fi
if [[ "$CURRENT" != "$BASELINE_SHA256" ]]; then
  echo "Refusing patch: expected 0.2.7 baseline $BASELINE_SHA256, found $CURRENT" >&2
  exit 1
fi

patch -d "$BASE" -p1 --dry-run < "$PATCH_FILE"
patch -d "$BASE" -p1 < "$PATCH_FILE"

ACTUAL="$(sha256sum "$TARGET" | awk '{print $1}')"
[[ "$ACTUAL" == "$EXPECTED_SHA256" ]] || {
  echo "Post-patch hash mismatch: $ACTUAL" >&2
  exit 1
}
echo "Guard 0.2.8 patch application: PASS ($ACTUAL)"

[executed on device: LEGION-MACHINE (50cce0a9-d956-4cdf-a60f-8da0306d1ac9)]