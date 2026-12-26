#!/usr/bin/env bash
# Build the isolated static bundle with the official pinned implementation.
set -euo pipefail
site="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
upstream="${1:?Usage: bash prepare.sh /path/to/agentic-web}"
commit="$(tr -d '\r\n' < "$site/upstream.lock")"
actual="$(git -C "$upstream" rev-parse HEAD)"
[[ "$actual" == "$commit" ]] || { echo "Use pinned upstream $commit (found $actual)." >&2; exit 1; }
[[ -z "$(git -C "$upstream" status --porcelain --untracked-files=no)" ]] || { echo "Use an unmodified trusted upstream checkout." >&2; exit 1; }
skill="$upstream/skills/agentify-website"
[[ ! -e "$site/runtime" ]] || { echo "Runtime exists. Use a fresh project copy, or inspect/remove this generated runtime manually." >&2; exit 1; }
cp -R "$skill/runtime" "$site/runtime"
cp "$skill/templates/assistant.css" "$site/assistant.css"
cp "$upstream/LICENSE" "$site/runtime/LICENSE"
if [[ -f "$upstream/NOTICE" ]]; then cp "$upstream/NOTICE" "$site/runtime/NOTICE"; fi
node "$skill/scripts/build_network.mjs" "$site/legion_procurement_lab.hocon" --manifest "$site/agent-manifest.json"
node "$skill/scripts/build_network.mjs" "$site/legion_procurement_lab.hocon" --manifest "$site/agent-manifest.json" --check
node --test "$site/tests/domain.test.mjs"
