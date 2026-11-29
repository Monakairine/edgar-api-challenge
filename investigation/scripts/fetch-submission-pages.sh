#!/usr/bin/env bash
# Fetch every older submissions page listed in `filings.files` of the main
# submissions files in a folder, so each company's full filing history is on disk.
#
# Usage:
#   SEC_USER_AGENT="Your Name you@example.com" investigation/scripts/fetch-submission-pages.sh <folder> [CIK##########.json ...]
#
# <folder> is relative to investigation/sec/ and must already hold the main
# files; fetch them first with fetch.sh. With no file names it does the six
# companies of the challenge. Pages are saved next to the main files and
# recorded in sources.tsv by fetch.sh, which also keeps the request rate under
# SEC's limit.
#
# api/submissions/ is the frozen snapshot that the tests read, and
# test/fixtures/sec/snapshot.sha256 checks it, so the script refuses to write
# there. Fetch into a new folder instead, such as api/refetch/.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
sec_root="$(cd "$here/../sec" && pwd -P)"

if [[ $# -lt 1 ]]; then
  echo "usage: $0 <folder under investigation/sec> [CIK##########.json ...]" >&2
  exit 2
fi
folder="${1%/}"
shift

if [[ ! -d "$sec_root/$folder" ]]; then
  echo "$folder doesn't exist under investigation/sec. Fetch the main files into it first, with fetch.sh." >&2
  exit 2
fi
if [[ "$(cd "$sec_root/$folder" && pwd -P)" == "$sec_root/api/submissions" ]]; then
  echo "$folder is the frozen snapshot that the tests read. Fetch into a new folder instead." >&2
  exit 2
fi

if [[ $# -gt 0 ]]; then
  mains=("$@")
else
  mains=(CIK0000320193.json CIK0001326801.json CIK0001652044.json
         CIK0001018724.json CIK0001065280.json CIK0000886982.json)
fi

for main in "${mains[@]}"; do
  for name in $(jq -r '.filings.files[].name' "$sec_root/$folder/$main"); do
    "$here/fetch.sh" "https://data.sec.gov/submissions/$name" "$folder/$name"
  done
done
