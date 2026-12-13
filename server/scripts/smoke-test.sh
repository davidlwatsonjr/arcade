#!/usr/bin/env bash
set -euo pipefail
BASE="${1:?Usage: scripts/smoke-test.sh https://SERVICE_URL [FIREBASE_ID_TOKEN]}"
TOKEN="${2:-}"
echo 'Public health:'
curl --fail-with-body --show-error --silent --max-time 12 "$BASE/healthz"
printf '\nUnauthenticated save access must return 401: '
CODE=$(curl --silent --output /dev/null --write-out '%{http_code}' --max-time 12 "$BASE/v1/saves")
if [[ "$CODE" != 401 ]]; then echo "FAIL: $CODE"; exit 1; fi
echo OK
if [[ -n "$TOKEN" ]]; then
  echo 'Authenticated list:'
  curl --fail-with-body --show-error --silent --max-time 12 "$BASE/v1/saves" -H "Authorization: Bearer $TOKEN"
  printf '\n'
fi
