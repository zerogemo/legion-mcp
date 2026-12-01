#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 1 ]]; then
  echo "Usage: $0 /path/to/legion-guard-source-checkout" >&2
  exit 2
fi

RELEASE_DIR="$(cd "$(dirname "$0")" && pwd)"
BASE="$(cd "$1" && pwd)"
PATCH_FILE="$RELEASE_DIR/PATCH_FROM_0.2.7.diff"
MANIFEST="$RELEASE_DIR/RELEASE-MANIFEST.json"
TARGET="$BASE/src/legion_guard/proxy.py"

[[ -f "$PATCH_FILE" ]] || { echo "Patch file missing: $PATCH_FILE" >&2; exit 1; }
[[ -f "$MANIFEST" ]] || { echo "Release manifest missing: $MANIFEST" >&2; exit 1; }
[[ -f "$TARGET" ]] || { echo "Target file missing: $TARGET" >&2; exit 1; }

read -r BASELINE_SHA256 EXPECTED_SHA256 < <(
  python3 - "$MANIFEST" <<'PY'
import json
import sys
from pathlib import Path
manifest = json.loads(Path(sys.argv[1]).read_text())
patch = manifest["patch"]
print(patch["baseline_sha256"], patch["target_sha256"])
PY
)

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