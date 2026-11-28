"""Group each company's filings by who filed them, from saved files only.

The submissions row has no "who filed" field. This script uses two signals:
1. the form type, grouped the way SEC's research guide groups forms (D7);
2. for ownership forms, whether the company's own `fileNumber` is empty.
   In the 7 saved headers, a company's row carries the FILE-NUMBER from its own
   block in the header. ISSUER and FILED-BY blocks have none, so their rows have "".
   SUBJECT-COMPANY rows carry a 005- number, and REPORTING-OWNER rows carry the issuer's number.

Usage: python3 -I investigation/scripts/inspect-filing-roles.py
"""

import json
from collections import Counter
from pathlib import Path

SUBMISSIONS = Path(__file__).resolve().parent.parent / "sec" / "api" / "submissions"
CIKS = {
    "0000320193": "Apple", "0001326801": "Meta", "0001652044": "Alphabet",
    "0001018724": "Amazon", "0001065280": "Netflix", "0000886982": "Goldman Sachs",
}
INSIDER = {"3", "4", "5"}
FIVE_PERCENT = {"SC 13D", "SC 13G", "SCHEDULE 13D", "SCHEDULE 13G"}
PROPOSED_SALE = {"144"}


def base(form):
    return form[:-2] if form.endswith("/A") else form


def group(form, file_number):
    b = base(form)
    if b in INSIDER:
        return "Forms 3/4/5: insiders about the company" if file_number == "" else "Forms 3/4/5: the company as an insider of another issuer"
    if b in FIVE_PERCENT:
        return "13D/13G: a 5% holder about the company" if file_number.startswith("005-") else "13D/13G: the company as a 5% holder of another company"
    if b in PROPOSED_SALE:
        return "144: a holder's proposed sale of the company's stock"
    return "Everything else (mostly the company's own filings)"


def load(cik):
    main = json.loads((SUBMISSIONS / f"CIK{cik}.json").read_text())
    pages = [main["filings"]["recent"]]
    pages += [json.loads((SUBMISSIONS / m["name"]).read_text()) for m in main["filings"]["files"]]
    for p in pages:
        yield from zip(p["form"], p["fileNumber"], p["accessionNumber"])


totals = Counter()
for cik, name in CIKS.items():
    c = Counter()
    for form, file_number, acc in load(cik):
        c[group(form, file_number)] += 1
    n = sum(c.values())
    print(f"== {name}: {n} filings")
    for g, k in sorted(c.items(), key=lambda kv: -kv[1]):
        print(f"   {k:>6}  {100 * k / n:5.1f}%  {g}")
    totals.update(c)

n = sum(totals.values())
print(f"== All six: {n} filings")
for g, k in sorted(totals.items(), key=lambda kv: -kv[1]):
    print(f"   {k:>6}  {100 * k / n:5.1f}%  {g}")

print("\n== Forms in 'Everything else' that other parties may file (not split by role here)")
other = Counter()
for cik in CIKS:
    for form, file_number, acc in load(cik):
        if group(form, file_number).startswith("Everything") and base(form) in {"DFAN14A", "SC TO-T", "425", "SC 14D9", "13F-HR", "13FCONP", "UPLOAD", "CORRESP", "NO ACT", "EFFECT"}:
            other[base(form)] += 1
print("   " + ", ".join(f"{f} {k}" for f, k in other.most_common()))
