#!/usr/bin/env bash
# Fetch every older submissions page listed in `filings.files` of the saved
# submissions files, so each company's full filing history is on disk.
#
# Usage:
#   SEC_USER_AGENT="Your Name you@example.com" investigation/scripts/fetch-submission-pages.sh [CIK##########.json ...]
#
# With no arguments it does the six companies of the challenge. Pages are saved
# next to the main file in investigation/sec/api/submissions/ and recorded in
# sources.tsv by fetch.sh (which also keeps the request rate under SEC's limit).
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
cd "$here/../sec/api/submissions"

if [[ $# -gt 0 ]]; then
  mains=("$@")
else
  mains=(CIK0000320193.json CIK0001326801.json CIK0001652044.json
         CIK0001018724.json CIK0001065280.json CIK0000886982.json)
fi

for main in "${mains[@]}"; do
  for name in $(jq -r '.filings.files[].name' "$main"); do
    "$here/fetch.sh" "https://data.sec.gov/submissions/$name" "api/submissions/$name"
  done
done
