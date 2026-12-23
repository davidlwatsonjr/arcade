#!/usr/bin/env bash
# Preserve the original candidate dist; build two additional immutable releases.
set -euo pipefail
source acceptance/env.sh
tmp="$(mktemp -d)"
mv dist "$tmp/initial"
cleanup(){
  rm -rf dist
  mv "$tmp/initial" dist
  rm -rf "$tmp"
}
trap cleanup EXIT
for name in next later; do
  # Test-only build identities; never push or publish these artifacts.
  GITHUB_SHA="$(node -e 'console.log(require("crypto").randomBytes(20).toString("hex"))')" npm run build
  npm run verify:offline
  mv dist "$tmp/$name"
done
RELEASE_INITIAL_DIR="$tmp/initial" RELEASE_NEXT_DIR="$tmp/next" RELEASE_LATER_DIR="$tmp/later" npm run test:release
