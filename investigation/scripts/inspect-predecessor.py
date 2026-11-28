"""Compare Alphabet's filing history with Google Inc.'s (its pre-2015 CIK).

Reads only saved files under investigation/sec/api/submissions/. No network access.

Usage: python3 -I investigation/scripts/inspect-predecessor.py
"""

import json
from collections import Counter
from pathlib import Path

SUBMISSIONS = Path(__file__).resolve().parent.parent / "sec" / "api" / "submissions"
SIX = {
    "0000320193": "Apple", "0001326801": "Meta", "0001652044": "Alphabet",
    "0001018724": "Amazon", "0001065280": "Netflix", "0000886982": "Goldman Sachs",
}
GOOGLE = "0001288776"
CORE = {"10-K", "10-Q", "8-K", "DEF 14A", "10-K/A", "10-Q/A", "8-K/A"}


def load(cik):
    main = json.loads((SUBMISSIONS / f"CIK{cik}.json").read_text())
    pages = [main["filings"]["recent"]]
    pages += [json.loads((SUBMISSIONS / m["name"]).read_text()) for m in main["filings"]["files"]]
    rows = []
    for cols in pages:
        names = list(cols)
        rows += [dict(zip(names, v)) for v in zip(*(cols[n] for n in names))]
    return main, rows


g_main, google = load(GOOGLE)
a_main, alphabet = load("0001652044")
first_alphabet = min(f["filingDate"] for f in alphabet)

print(f"== Google Inc. (CIK {GOOGLE}): name {g_main['name']!r}, tickers {g_main['tickers']}, "
      f"formerNames {[n['name'] for n in g_main['formerNames']]}")
print(f"   {len(google)} filings, {min(f['filingDate'] for f in google)} .. {max(f['filingDate'] for f in google)}")
print(f"== Alphabet: {len(alphabet)} filings, first {first_alphabet}; formerNames {[n['name'] for n in a_main['formerNames']]}")
print(f"   Alphabet's first 8 filings: {[(f['filingDate'], f['form']) for f in sorted(alphabet, key=lambda f: (f['filingDate'], f['acceptanceDateTime']))[:8]]}")

before = [f for f in google if f["filingDate"] < first_alphabet]
after = [f for f in google if f["filingDate"] >= first_alphabet]
print(f"\n== Google filings before Alphabet's first filing: {len(before)}")
core = Counter(f["form"] for f in before if f["form"] in CORE)
print(f"   company reports among them: {dict(core)}")
tenk = sorted(f["filingDate"] for f in before if f["form"] == "10-K")
print(f"   10-K filing dates: {tenk[0]} .. {tenk[-1]} ({len(tenk)})")
print(f"   top forms: {dict(Counter(f['form'] for f in before).most_common(6))}")

print(f"\n== Google filings on or after {first_alphabet}: {len(after)}")
print(f"   top forms: {dict(Counter(f['form'] for f in after).most_common(8))}")
print(f"   company reports: {[(f['filingDate'], f['form'], f['accessionNumber']) for f in after if f['form'] in CORE]}")
owner = Counter("Google as insider/holder of another issuer (fileNumber set)" if f["fileNumber"] else "fileNumber empty"
                for f in after if f["form"].rstrip("/A") in {"3", "4", "5"})
print(f"   Forms 3/4/5 after the cut-off, by the fileNumber rule (Q22): {dict(owner)}")
print(f"   latest 5: {[(f['filingDate'], f['form']) for f in sorted(after, key=lambda f: f['filingDate'])[-5:]]}")

shared = {f["accessionNumber"] for f in google} & {f["accessionNumber"] for f in alphabet}
print(f"\n== Accession numbers in both Google's and Alphabet's lists: {len(shared)}")
for f in sorted((f for f in alphabet if f["accessionNumber"] in shared), key=lambda f: f["filingDate"])[:12]:
    print(f"   {f['filingDate']} {f['form']:<10} {f['accessionNumber']}")

print("\n== Successor-issuer forms (8-K12B, 8-K12G3) and first filings, all six companies")
for cik, name in SIX.items():
    _, rows = load(cik)
    succ = [(f["filingDate"], f["form"]) for f in rows if f["form"] in ("8-K12B", "8-K12G3", "8-K12B/A", "8-K12G3/A")]
    first_10k = min((f["filingDate"] for f in rows if f["form"] in ("10-K", "10-K405")), default=None)
    print(f"   {name:<13} first filing {min(f['filingDate'] for f in rows)}, first 10-K {first_10k}, successor forms {succ}")
