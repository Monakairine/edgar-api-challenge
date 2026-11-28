"""Look at amendment filings ("/A" form types) in the six companies' full histories.

Reads only saved files: investigation/sec/api/submissions/CIK##########.json and
every older page each one lists. No network access.

Usage: python3 -I investigation/scripts/inspect-amendments.py
"""

import json
from collections import Counter, defaultdict
from pathlib import Path

SUBMISSIONS = Path(__file__).resolve().parent.parent / "sec" / "api" / "submissions"
CIKS = {
    "0000320193": "Apple", "0001326801": "Meta", "0001652044": "Alphabet",
    "0001018724": "Amazon", "0001065280": "Netflix", "0000886982": "Goldman Sachs",
}


def load(cik):
    main = json.loads((SUBMISSIONS / f"CIK{cik}.json").read_text())
    pages = [main["filings"]["recent"]]
    pages += [json.loads((SUBMISSIONS / m["name"]).read_text()) for m in main["filings"]["files"]]
    for cols in pages:
        names = list(cols)
        for values in zip(*(cols[n] for n in names)):
            yield dict(zip(names, values))


filings = [dict(f, company=name) for cik, name in CIKS.items() for f in load(cik)]
forms = Counter(f["form"] for f in filings)

print(f"== Filings: {len(filings)}; distinct form types: {len(forms)}")
amended = {f: n for f, n in forms.items() if f.endswith("/A")}
print(f"== Form types ending in /A: {len(amended)}, {sum(amended.values())} filings "
      f"({100 * sum(amended.values()) / len(filings):.1f}% of all)")
for form, n in sorted(amended.items(), key=lambda kv: -kv[1]):
    base = form[:-2]
    print(f"  {form:<16} {n:>5}   base form {base!r}: {forms.get(base, 0)} filings")

print("\n== Other form types that contain '10-K', '10-Q' or '8-K' (prefix matching would catch them)")
for form, n in sorted(forms.items()):
    if any(form.startswith(p) for p in ("10-K", "10-Q", "8-K")) and form not in ("10-K", "10-Q", "8-K"):
        print(f"  {form:<16} {n:>5}")

print("\n== Form types that look like amendments but don't use /A")
for form, n in sorted(forms.items()):
    if ("POS" in form or form.endswith("A") or "AMEND" in form.upper()) and not form.endswith("/A"):
        print(f"  {form:<16} {n:>5}")

print("\n== Every 10-K/A and 10-Q/A, with the original of the same form and period")
originals = defaultdict(list)
for f in filings:
    originals[(f["company"], f["form"], f["reportDate"])].append(f)
for f in sorted((f for f in filings if f["form"] in ("10-K/A", "10-Q/A")), key=lambda f: f["filingDate"]):
    same_period = originals.get((f["company"], f["form"][:-2], f["reportDate"]), [])
    original = ", ".join(f"{o['accessionNumber']} filed {o['filingDate']}" for o in same_period) or "none found"
    print(f"  {f['company']:<13} {f['form']:<7} {f['accessionNumber']} filed {f['filingDate']} "
          f"period {f['reportDate']}  doc {f['primaryDocument']!r} desc {f['primaryDocDescription']!r}")
    print(f"      original {f['form'][:-2]} for that period: {original}")

print("\n== 8-K/A: how long after the original 8-K with the same report date")
for f in sorted((f for f in filings if f["form"] == "8-K/A"), key=lambda f: f["filingDate"])[-8:]:
    same = originals.get((f["company"], "8-K", f["reportDate"]), [])
    print(f"  {f['company']:<13} {f['accessionNumber']} filed {f['filingDate']} event {f['reportDate']} "
          f"items {f['items']!r}; original 8-K(s): {[o['filingDate'] for o in same] or 'none found'}")

print("\n== Amendments per company (top /A forms)")
for name in CIKS.values():
    c = Counter(f["form"] for f in filings if f["company"] == name and f["form"].endswith("/A"))
    print(f"  {name:<13} {sum(c.values()):>4}: {dict(c.most_common(5))}")
