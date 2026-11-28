#!/usr/bin/env bash
# Print the facts about the saved submissions files that the findings rely on.
# Reads only local files under investigation/sec/ (no network).
#
# Usage: investigation/scripts/inspect-submissions.sh
set -euo pipefail
cd "$(dirname "$0")/../sec/api"

echo "== Ticker map (company_tickers_exchange.json)"
jq -r '"rows=\(.data|length)  fields=\(.fields|tojson)"' company_tickers_exchange.json
jq -r '"CIKs with more than one ticker: \([.data[] | .[0]] | group_by(.) | map(select(length>1)) | length)"' company_tickers_exchange.json
jq -r '"tickers mapped to more than one CIK: \([.data[] | .[2]] | group_by(.) | map(select(length>1)) | length)"' company_tickers_exchange.json
jq -r '"tickers with characters other than A-Z: \([.data[] | .[2] | select(test("[^A-Z]"))] | length)"' company_tickers_exchange.json
jq -r '.data as $d | [320193,1326801,1652044,1018724,1065280,886982][] as $c
  | "  CIK \($c): \([$d[] | select(.[0]==$c) | "\(.[2]) (\(.[3]))"] | join(", "))"' company_tickers_exchange.json

echo
echo "== Submissions per company (filings.recent + filings.files)"
for f in submissions/CIK??????????.json; do
  jq -r '
    .cik as $cik | .filings.recent as $r | [range(0; $r.form|length)] as $ix |
    "\(.name) (cik \(.cik), tickers \(.tickers|join(",")), former names \([.formerNames[]?.name]|tojson))
  recent: \($r.accessionNumber|length) filings, \($r.filingDate|min) .. \($r.filingDate|max); older pages: \(.filings.files|length) holding \([.filings.files[].filingCount]|add // 0); total \(($r.accessionNumber|length) + ([.filings.files[].filingCount]|add // 0))
  newest first by filingDate: \($r.filingDate == ($r.filingDate|sort|reverse)); same-day rows newest acceptanceDateTime first: \([$ix[1:][] | select($r.filingDate[.] == $r.filingDate[.-1] and $r.acceptanceDateTime[.] > $r.acceptanceDateTime[.-1])] | length == 0)
  top forms: \([$r.form | group_by(.)[] | {f: .[0], n: length}] | sort_by(-.n) | .[0:6] | map("\(.f)=\(.n)") | join(" "))
  empty reportDate: \([$r.reportDate[] | select(. == "")] | length); empty primaryDocument: \([$r.primaryDocument[] | select(. == "")] | length); primaryDocument inside an xsl folder: \([$r.primaryDocument[] | select(contains("/"))] | length)
  accession numbers: well-formed \([$r.accessionNumber[] | select(test("^[0-9]{10}-[0-9]{2}-[0-9]{6}$"))] | length), unique \($r.accessionNumber | unique | length), starting with own CIK \([$r.accessionNumber[] | select(startswith($cik))] | length)"' "$f"
done

echo
echo "== Report date by form type (recent, all six companies)"
jq -s -r '[.[] | .filings.recent as $r | range(0; $r.form|length) | {form: $r.form[.], empty: ($r.reportDate[.] == "")}]
  | "always empty: \([group_by(.form)[] | select(all(.empty)) | .[0].form] | join(", "))",
    "always set:   \([group_by(.form)[] | select(all(.empty|not)) | .[0].form] | join(", "))",
    "mixed:        \([group_by(.form)[] | select(any(.empty) and any(.empty|not)) | .[0].form] | join(", "))"' submissions/CIK??????????.json

echo
echo "== Accession numbers shared between the six companies (recent)"
jq -s '[.[] | .filings.recent.accessionNumber[]] | group_by(.) | map(select(length>1)) | length' submissions/CIK??????????.json

echo
echo "== Older pages"
for f in submissions/*-submissions-*.json; do
  base="${f%-submissions-*}.json"
  jq -r --arg f "$f" '"\($f): \(.accessionNumber|length) rows, \(.filingDate|min) .. \(.filingDate|max), newest first: \(.filingDate == (.filingDate|sort|reverse)), empty primaryDocument: \([.primaryDocument[] | select(. == "")] | length)"' "$f"
  jq -r --arg name "$(basename "$f")" '"  index entry in recent file: \(.filings.files[] | select(.name == $name) | tojson)"' "$base"
  jq -n --slurpfile r "$base" --slurpfile p "$f" '"  accession numbers also in recent: \(($r[0].filings.recent.accessionNumber) as $a | [$p[0].accessionNumber[] | select(. as $x | $a | index($x))] | length)"' -r
done
