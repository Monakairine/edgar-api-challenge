#!/usr/bin/env bash
# Fetch one SEC URL and save the raw response body for the investigation.
#
# Usage:
#   SEC_USER_AGENT="Your Name you@example.com" investigation/scripts/fetch.sh <url> <output-path> [--head | --range=START-END]
#
#   <output-path> is relative to investigation/sec/.
#   --head sends a HEAD request and saves only the response headers, to check
#   that a large document exists without downloading it.
#   --range=START-END downloads only those bytes of a large file (HTTP Range).
#
# SEC rejects automated requests (HTTP 403) unless the User-Agent names a
# contact, and asks clients to stay under 10 requests per second.
# Each fetch is recorded in investigation/sec/sources.tsv, so every saved file
# maps back to the URL it came from.
set -euo pipefail

usage() {
  echo "usage: SEC_USER_AGENT=\"Name email\" $0 <url> <output-path> [--head | --range=START-END]" >&2
  exit 2
}
[[ $# -lt 2 || $# -gt 3 ]] && usage
: "${SEC_USER_AGENT:?Set SEC_USER_AGENT to \"Your Name you@example.com\" (SEC requires a contact)}"

url="$1"
rel="$2"
method_args=()
head_only=false
case "${3:-}" in
  "") ;;
  --head) method_args=(--head); head_only=true ;;
  --range=*) method_args=(--range "${3#--range=}") ;;
  *) usage ;;
esac
sec_dir="$(cd "$(dirname "$0")/.." && pwd)/sec"
out="$sec_dir/$rel"
manifest="$sec_dir/sources.tsv"

mkdir -p "$(dirname "$out")"

meta=$(curl --silent --show-error --location --compressed ${method_args[@]+"${method_args[@]}"} \
  --user-agent "$SEC_USER_AGENT" \
  --output "$out" \
  --write-out '%{url_effective}\t%{http_code}\t%{content_type}' \
  "$url")
if $head_only; then
  # Saved headers are otherwise raw, minus SEC's short-lived bot-management
  # cookies, which carry no information for the investigation.
  sed -i '' '/^[Ss]et-[Cc]ookie:/d' "$out"
fi
bytes=$(wc -c < "$out" | tr -d ' ')
fetched_at=$(date -u +%Y-%m-%dT%H:%M:%SZ)

# Keep one manifest row per saved file (a re-fetch replaces the old row).
# A directory lock serialises manifest updates when several fetches run at once.
lock="$manifest.lock"
got_lock=false
for _ in $(seq 1 100); do
  if mkdir "$lock" 2>/dev/null; then got_lock=true; break; fi
  sleep 0.1
done
$got_lock || { echo "could not lock $manifest (remove $lock if it is stale)" >&2; exit 1; }
trap 'rmdir "$lock" 2>/dev/null' EXIT
header=$'file\turl\tfinal_url\tstatus\tcontent_type\tbytes\tfetched_at_utc'
{
  echo "$header"
  if [[ -f "$manifest" ]]; then
    tail -n +2 "$manifest" | awk -F'\t' -v f="$rel" '$1 != f'
  fi
  printf '%s\t%s\t%s\t%s\t%s\n' "$rel" "$url" "$meta" "$bytes" "$fetched_at"
} > "$manifest.tmp"
mv "$manifest.tmp" "$manifest"
rmdir "$lock"
trap - EXIT

echo "$(cut -f2 <<<"$meta")  $rel  <-  $url"
sleep 0.2 # stay well under SEC's 10 requests/second limit
