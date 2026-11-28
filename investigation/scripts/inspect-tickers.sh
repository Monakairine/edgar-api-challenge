#!/usr/bin/env bash
# Print the facts about SEC's ticker files that the findings rely on.
# Reads only local files under investigation/sec/ (no network).
#
# Usage: investigation/scripts/inspect-tickers.sh
set -euo pipefail
cd "$(dirname "$0")/../sec/api"

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
# Normalise every file to lowercase "ticker<TAB>cik" lines.
jq -r '.[] | "\(.ticker|ascii_downcase)\t\(.cik_str)"' company_tickers.json | sort > "$tmp/json"
sort ticker.txt > "$tmp/txt"
jq -r '.data[] | "\(.[3]|ascii_downcase)\t\(.[0])"' company_tickers_mf.json | sort > "$tmp/mf"

echo "== Freshness (Last-Modified from HEAD requests)"
for h in company_tickers.headers.txt company_tickers_exchange.headers.txt company_tickers_mf.headers.txt ticker.headers.txt; do
  printf '  %-40s %s\n' "$h" "$(tr -d '\r' < "$h" | grep -i '^last-modified' | cut -d' ' -f2-)"
done

echo
echo "== Rows"
echo "  company_tickers.json:    $(wc -l < "$tmp/json" | tr -d ' ')"
echo "  ticker.txt:              $(wc -l < "$tmp/txt" | tr -d ' ')"
echo "  company_tickers_mf.json: $(wc -l < "$tmp/mf" | tr -d ' ')"

echo
echo "== company_tickers.json versus company_tickers_exchange.json"
jq -n --slurpfile a company_tickers.json --slurpfile b company_tickers_exchange.json -r '
  ($a[0] | to_entries | sort_by(.key|tonumber) | map(.value)) as $A |
  ($b[0].data) as $B |
  ($B | map({key: "\(.[0]) \(.[2])", value: .[1]}) | from_entries) as $nameB |
  "  rows: \($A|length) vs \($B|length)",
  "  same set of (cik, ticker) pairs: \(($A | map("\(.cik_str) \(.ticker)") | sort) == ($B | map("\(.[0]) \(.[2])") | sort))",
  "  pairs whose name differs (title vs name): \([$A[] | select(.title != $nameB["\(.cik_str) \(.ticker)"])] | length)",
  "  rows in the same position before the order diverges: \([range(0; $A|length) | select($A[.].ticker != $B[.][2])][0])",
  "  rows in a different position: \([range(0; $A|length) | select($A[.].ticker != $B[.][2])] | length)",
  "  tickers containing lowercase letters: \([$A[] | .ticker | select(test("[a-z]"))] | length)",
  "  exchange values: \($B | map(.[3]) | group_by(.) | map("\(.[0]) \(length)") | join(", "))",
  "  Alphabet positions in company_tickers.json: \($a[0] | to_entries | map(select(.value.cik_str == 1652044) | "\(.key)=\(.value.ticker)") | join(" "))"'

echo
echo "== Same ticker, more than one CIK, inside a single file"
for f in json txt mf; do echo "  $f: $(cut -f1 "$tmp/$f" | sort | uniq -d | wc -l | tr -d ' ')"; done

echo
echo "== ticker.txt (2022) versus company_tickers.json (2026)"
echo "  tickers only in ticker.txt:           $(comm -23 <(cut -f1 "$tmp/txt" | sort -u) <(cut -f1 "$tmp/json" | sort -u) | wc -l | tr -d ' ')"
echo "  tickers only in company_tickers.json: $(comm -13 <(cut -f1 "$tmp/txt" | sort -u) <(cut -f1 "$tmp/json" | sort -u) | wc -l | tr -d ' ')"
join -t$'\t' "$tmp/json" "$tmp/txt" | awk -F'\t' '$2 != $3' > "$tmp/conflicts"
echo "  tickers in both, mapped to different CIKs: $(wc -l < "$tmp/conflicts" | tr -d ' ')"
echo "  distinct (2022 CIK, 2026 CIK) pairs:       $(cut -f2,3 "$tmp/conflicts" | sort -u | wc -l | tr -d ' ')"
echo "  examples (ticker, 2026 CIK, 2022 CIK):"
head -3 "$tmp/conflicts" | sed 's/^/    /'

echo
echo "== Tickers in both the fund file and the company file"
comm -12 <(cut -f1 "$tmp/mf" | sort -u) <(cut -f1 "$tmp/json" | sort -u) | while read -r t; do
  echo "  $t: fund CIK $(awk -F'\t' -v t="$t" '$1==t{print $2}' "$tmp/mf" | sort -u | paste -sd, -), company CIK $(awk -F'\t' -v t="$t" '$1==t{print $2}' "$tmp/json")"
done

echo
echo "== The six companies and old tickers, in each file"
for t in aapl meta metam fb goog googl googm googn amzn nflx gs gs-pa gs-pc gs-pd gs-pj gs-pk gsce; do
  printf '  %-6s ticker.txt=%-8s company_tickers.json=%s\n' "$t" \
    "$(awk -F'\t' -v t="$t" '$1==t{print $2}' "$tmp/txt")" \
    "$(awk -F'\t' -v t="$t" '$1==t{print $2}' "$tmp/json")"
done
