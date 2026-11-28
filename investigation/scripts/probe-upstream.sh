#!/usr/bin/env bash
# Send one request to an SEC host with a chosen header variant, and save the
# response headers and body under investigation/sec/upstream/.
#
# fetch.sh always sends the declared User-Agent with gzip. This script covers
# the variants fetch.sh can't make: another User-Agent, no Accept-Encoding,
# and conditional requests (If-Modified-Since, If-None-Match).
#
# Usage:
#   investigation/scripts/probe-upstream.sh <url> <output-path> [options]
#
#   <output-path> is relative to investigation/sec/upstream/. The body is saved
#   there and the response headers next to it as <output-path>.headers.txt.
#   With --head only the headers file is written.
#
# Options:
#   --ua=declared       the contact in $SEC_USER_AGENT (default)
#   --ua=none           no User-Agent header at all
#   --ua=empty          a User-Agent header with an empty value
#   --ua=generic        a tool name with no contact
#   --ua=curl-default   curl's own User-Agent (curl/<version>)
#   --no-gzip           send no Accept-Encoding; the body is saved as received
#                       (default: ask for gzip/deflate and save the decoded body)
#   --head              HEAD instead of GET
#   --if-modified-since=<HTTP date>
#   --if-none-match=<entity tag, including its quotes>
#
# Every saved file gets one row in investigation/sec/upstream/probes.tsv, with
# the same columns as sources.tsv. The file name should say which variant was
# sent, because the manifest doesn't. Set-Cookie lines (SEC's short-lived
# bot-management cookies) are removed from saved headers.
set -euo pipefail

usage() {
  sed -n '2,/^set -euo/p' "$0" | sed '$d' | sed 's/^# \{0,1\}//' >&2
  exit 2
}
[[ $# -lt 2 ]] && usage

url="$1"
rel="$2"
shift 2

case "$url" in
  https://www.sec.gov/* | https://data.sec.gov/*) ;;
  *) echo "only https://www.sec.gov/ and https://data.sec.gov/ URLs are allowed" >&2; exit 2 ;;
esac

ua=declared
gzip=true
head_only=false
extra_headers=()
for opt in "$@"; do
  case "$opt" in
    --ua=declared | --ua=none | --ua=empty | --ua=generic | --ua=curl-default) ua="${opt#--ua=}" ;;
    --no-gzip) gzip=false ;;
    --head) head_only=true ;;
    --if-modified-since=*) extra_headers+=(-H "If-Modified-Since: ${opt#*=}") ;;
    --if-none-match=*) extra_headers+=(-H "If-None-Match: ${opt#*=}") ;;
    *) usage ;;
  esac
done
for h in ${extra_headers[@]+"${extra_headers[@]}"}; do
  [[ "$h" == *$'\n'* || "$h" == *$'\r'* ]] && { echo "header values must be one line" >&2; exit 2; }
done

ua_args=()
case "$ua" in
  declared)
    : "${SEC_USER_AGENT:?Set SEC_USER_AGENT to a declared contact (SEC requires one)}"
    ua_args=(--user-agent "$SEC_USER_AGENT") ;;
  none) ua_args=(-H "User-Agent:") ;;          # curl drops the header entirely
  empty) ua_args=(-H "User-Agent;") ;;         # curl sends "User-Agent:" with no value
  generic) ua_args=(--user-agent "edgar-api-challenge-research/0.1") ;;
  curl-default) ua_args=() ;;
esac

method_args=()
$head_only && method_args=(--head)
encoding_args=()
$gzip && encoding_args=(--compressed)

sec_dir="$(cd "$(dirname "$0")/.." && pwd)/sec"
up_dir="$sec_dir/upstream"
out="$up_dir/$rel"
hdr="$out.headers.txt"
manifest="$up_dir/probes.tsv"
mkdir -p "$(dirname "$out")"

body_target="$out"
$head_only && body_target=/dev/null

meta=$(curl --silent --show-error --location --max-time 120 \
  ${method_args[@]+"${method_args[@]}"} \
  ${encoding_args[@]+"${encoding_args[@]}"} \
  ${ua_args[@]+"${ua_args[@]}"} \
  ${extra_headers[@]+"${extra_headers[@]}"} \
  --dump-header "$hdr" \
  --output "$body_target" \
  --write-out '%{url_effective}\t%{http_code}\t%{content_type}' \
  "$url")
sed -i '' '/^[Ss]et-[Cc]ookie:/d' "$hdr"
fetched_at=$(date -u +%Y-%m-%dT%H:%M:%SZ)

files=("$hdr")
$head_only || { [[ -f "$out" ]] || : > "$out"; files+=("$out"); }

# One row per saved file; a repeated probe replaces its old rows.
lock="$manifest.lock"
got_lock=false
for _ in $(seq 1 100); do
  if mkdir "$lock" 2>/dev/null; then got_lock=true; break; fi
  sleep 0.1
done
$got_lock || { echo "could not lock $manifest (remove $lock if it is stale)" >&2; exit 1; }
trap 'rmdir "$lock" 2>/dev/null' EXIT
header=$'file\turl\tfinal_url\tstatus\tcontent_type\tbytes\tfetched_at_utc'
new_rows=""
skip=()
for f in "${files[@]}"; do
  frel="${f#"$sec_dir"/}"
  skip+=("$frel")
  bytes=$(wc -c < "$f" | tr -d ' ')
  new_rows+=$(printf '%s\t%s\t%s\t%s\t%s' "$frel" "$url" "$meta" "$bytes" "$fetched_at")$'\n'
done
{
  echo "$header"
  if [[ -f "$manifest" ]]; then
    # Paths never contain a tab, so the list of replaced files is tab-joined.
    tail -n +2 "$manifest" | awk -F'\t' -v drop="$(IFS=$'\t'; echo "${skip[*]}")" '
      BEGIN { n = split(drop, d, "\t"); for (i = 1; i <= n; i++) gone[d[i]] = 1 }
      !($1 in gone)'
  fi
  printf '%s' "$new_rows"
} > "$manifest.tmp"
mv "$manifest.tmp" "$manifest"
rmdir "$lock"
trap - EXIT

echo "$(cut -f2 <<<"$meta")  upstream/$rel  <-  $url  [ua=$ua gzip=$gzip head=$head_only]"
sleep 1.5 # another process may be fetching too; keep requests well apart
