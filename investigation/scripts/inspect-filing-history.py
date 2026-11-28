"""Check the full filing history of the six companies, from saved files only.

Reads investigation/sec/api/submissions/CIK##########.json (filings.recent) and
every older page it lists in filings.files, then prints facts about paging,
ordering and the three per-filing date fields. No network access.

Usage: python3 -I investigation/scripts/inspect-filing-history.py
"""

import json
import re
from collections import Counter
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

SUBMISSIONS = Path(__file__).resolve().parent.parent / "sec" / "api" / "submissions"
CIKS = ["0000320193", "0001326801", "0001652044", "0001018724", "0001065280", "0000886982"]
ET = ZoneInfo("America/New_York")
DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
ACCEPTED = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.000Z$")


def rows(columns):
    """Turn SEC's column arrays into one dict per filing."""
    names = list(columns)
    return [dict(zip(names, values)) for values in zip(*(columns[n] for n in names))]


def order_key(f):
    return (f["filingDate"], f["acceptanceDateTime"])


def descending_violations(filings, key):
    return sum(1 for a, b in zip(filings, filings[1:]) if key(a) < key(b))


page_index_checks = Counter()
totals = Counter()
report_empty_by_form = Counter()
report_set_by_form = Counter()
day_relation_examples = {}
all_filings = []

for cik in CIKS:
    main = json.loads((SUBMISSIONS / f"CIK{cik}.json").read_text())
    recent_cols = main["filings"]["recent"]
    pages = [("recent", recent_cols)]
    print(f"\n== {main['name']} (CIK {cik})")
    for meta in main["filings"]["files"]:
        cols = json.loads((SUBMISSIONS / meta["name"]).read_text())
        got = rows(cols)
        dates = [f["filingDate"] for f in got]
        same_keys = sorted(cols) == sorted(recent_cols)
        same_len = len({len(v) for v in cols.values()}) == 1
        print(
            f"  {meta['name']}: rows {len(got)} (index says {meta['filingCount']}), "
            f"dates {min(dates)}..{max(dates)} (index says {meta['filingFrom']}..{meta['filingTo']}), "
            f"same columns as recent: {same_keys}, equal column lengths: {same_len}"
        )
        page_index_checks["pages"] += 1
        page_index_checks["filingCount matches"] += meta["filingCount"] == len(got)
        page_index_checks["filingFrom matches oldest filingDate"] += meta["filingFrom"] == min(dates)
        page_index_checks["filingTo matches newest filingDate"] += meta["filingTo"] == max(dates)
        pages.append((meta["name"], cols))

    per_page = [rows(cols) for _, cols in pages]
    filings = [f for page in per_page for f in page]
    accessions = [f["accessionNumber"] for f in filings]
    within = sum(descending_violations(p, order_key) for p in per_page)
    across = sum(1 for a, b in zip(per_page, per_page[1:]) if a and b and order_key(a[-1]) < order_key(b[0]))
    print(f"  total filings {len(filings)}, unique accession numbers {len(set(accessions))}")
    print(f"  oldest filingDate {min(f['filingDate'] for f in filings)}, newest {max(f['filingDate'] for f in filings)}")
    print(
        f"  order (filingDate desc, then acceptanceDateTime desc): violations inside pages {within}, "
        f"at page boundaries {across}; whole history by acceptanceDateTime alone: "
        f"{descending_violations(filings, lambda f: f['acceptanceDateTime'])} violations"
    )
    ties = [(a, b) for a, b in zip(filings, filings[1:]) if order_key(a) == order_key(b)]
    ties_desc = sum(1 for a, b in ties if a["accessionNumber"] > b["accessionNumber"])
    print(f"  rows tied on (filingDate, acceptanceDateTime): {len(ties)}, ordered by accessionNumber desc: {ties_desc}")
    all_filings += [dict(f, _company=main["name"]) for f in filings]

print("\n== All six companies together")
print(f"  filings: {len(all_filings)}")
print(f"  older-page index (filings.files) checks: {dict(page_index_checks)}")
dupes = [a for a, n in Counter(f["accessionNumber"] for f in all_filings).items() if n > 1]
print(f"  accession numbers listed under more than one of the six: {len(dupes)}")
for a in dupes:
    listed = [f for f in all_filings if f["accessionNumber"] == a]
    print(f"    {a} form {listed[0]['form']} filed {listed[0]['filingDate']}: under {[f['_company'] for f in listed]}")

for f in all_filings:
    totals["filingDate empty"] += f["filingDate"] == ""
    totals["filingDate not YYYY-MM-DD"] += f["filingDate"] != "" and not DATE.match(f["filingDate"])
    totals["reportDate empty"] += f["reportDate"] == ""
    totals["reportDate not YYYY-MM-DD"] += f["reportDate"] != "" and not DATE.match(f["reportDate"])
    totals["reportDate after filingDate"] += f["reportDate"] > f["filingDate"] and f["reportDate"] != ""
    totals["acceptanceDateTime empty"] += f["acceptanceDateTime"] == ""
    totals["acceptanceDateTime not ISO ...000Z"] += f["acceptanceDateTime"] != "" and not ACCEPTED.match(f["acceptanceDateTime"])
    totals["primaryDocument empty"] += f["primaryDocument"] == ""
    (report_empty_by_form if f["reportDate"] == "" else report_set_by_form)[f["form"]] += 1

    if f["acceptanceDateTime"]:
        accepted = datetime.fromisoformat(f["acceptanceDateTime"].replace("Z", "+00:00")).astimezone(ET)
        day = accepted.date().isoformat()
        if day == f["filingDate"]:
            relation = "filingDate = acceptance day (ET)"
        elif day < f["filingDate"]:
            relation = "filingDate after acceptance day (ET)"
        else:
            relation = "filingDate before acceptance day (ET)"
        totals[relation] += 1
        day_relation_examples.setdefault(relation, []).append(
            (f["_company"], f["form"], f["accessionNumber"], f["filingDate"], accepted.strftime("%Y-%m-%d %H:%M %Z"))
        )
        if accepted.strftime("%H:%M:%S") == "00:00:00":
            totals["acceptance time exactly midnight ET"] += 1
            day_relation_examples.setdefault("midnight", []).append(
                (f["_company"], f["form"], f["accessionNumber"], f["filingDate"], f["acceptanceDateTime"])
            )

print("  field checks:")
for name, count in totals.items():
    print(f"    {name}: {count}")

for relation, examples in sorted(day_relation_examples.items()):
    if relation.startswith("filingDate =") or relation == "midnight":
        continue
    late = sum(1 for e in examples if e[4][11:16] >= "17:30")
    print(f"  {relation}: {len(examples)}, of which accepted at or after 17:30 ET: {late}")
    print(f"    by form: {dict(Counter(e[1] for e in examples).most_common(6))}")
    print(f"    by accession prefix: {dict(Counter(e[2][:10] for e in examples).most_common(3))}")
    for e in examples[:3]:
        print(f"    e.g. {e}")
    if relation.startswith("filingDate after"):
        early = [e for e in examples if e[4][11:16] < "17:30"]
        print(f"    accepted before 17:30 ET yet dated a later day: {[(e[1], e[3], e[4]) for e in early]}")

midnight = day_relation_examples.get("midnight", [])
print(f"  acceptance exactly midnight ET: {len(midnight)}, by filing year: {dict(sorted(Counter(e[3][:4] for e in midnight).items()))}")
print(f"    by form: {dict(Counter(e[1] for e in midnight).most_common(6))}")

reported_after = [f for f in all_filings if f["reportDate"] and f["reportDate"] > f["filingDate"]]
print(f"  reportDate after filingDate by form: {dict(Counter(f['form'] for f in reported_after).most_common(8))}")
for f in reported_after[:3]:
    print(f"    e.g. {f['_company']} {f['form']} {f['accessionNumber']} filed {f['filingDate']} report {f['reportDate']}")

print("  reportDate by form (whole history):")
key_forms = ["10-K", "10-K/A", "10-Q", "10-Q/A", "8-K", "8-K/A", "4", "3", "5", "DEF 14A", "424B2", "144", "S-8"]
for form in key_forms:
    print(f"    {form}: set {report_set_by_form[form]}, empty {report_empty_by_form[form]}")
empty_10k = [f for f in all_filings if f["form"] in ("10-K", "10-Q", "8-K") and f["reportDate"] == ""]
if empty_10k:
    years = Counter(f["filingDate"][:4] for f in empty_10k)
    print(f"    10-K/10-Q/8-K with empty reportDate, by filing year: {dict(sorted(years.items()))}")

no_doc = Counter(f["filingDate"][:4] for f in all_filings if f["primaryDocument"] == "")
print(f"  empty primaryDocument by filing year: {dict(sorted(no_doc.items()))}")
