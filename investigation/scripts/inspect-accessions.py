"""Check accession numbers and per-filing responses, from saved files only.

Reads the six companies' full submissions history (filings.recent plus every
older page), the saved filing headers and index files under sec/archives/, the
saved full-text search responses under sec/api/efts/, the daily index and
sec/sources.tsv. Prints facts used for requirement 3 (get a filing by
accession number). No network access.

Usage: python3 -I investigation/scripts/inspect-accessions.py
"""

import json
import re
import xml.etree.ElementTree as ET
from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

SEC = Path(__file__).resolve().parent.parent / "sec"
SUBMISSIONS = SEC / "api" / "submissions"
ARCHIVES = SEC / "archives"
SIX = {
    "0000320193": "Apple",
    "0001326801": "Meta",
    "0001652044": "Alphabet",
    "0001018724": "Amazon",
    "0001065280": "Netflix",
    "0000886982": "Goldman Sachs",
}
EASTERN = ZoneInfo("America/New_York")
ACCESSION = re.compile(r"^(\d{10})-(\d{2})-(\d{6})$")
ROLE_BLOCKS = {"FILER", "REPORTING-OWNER", "ISSUER", "SUBJECT-COMPANY", "FILED-BY", "FILER-AGENT"}


def rows(columns):
    """Turn SEC's column arrays into one dict per filing."""
    names = list(columns)
    return [dict(zip(names, values)) for values in zip(*(columns[n] for n in names))]


def load_history(cik):
    """Return (rows, pages_listed, pages_saved) for any CIK whose main file is saved."""
    path = SUBMISSIONS / f"CIK{cik}.json"
    if not path.exists():
        return None, 0, 0
    main = json.loads(path.read_text())
    got = rows(main["filings"]["recent"])
    saved = 0
    for meta in main["filings"]["files"]:
        page = SUBMISSIONS / meta["name"]
        if page.exists():
            got += rows(json.loads(page.read_text()))
            saved += 1
    return got, len(main["filings"]["files"]), saved


def year_of(yy):
    return 1900 + int(yy) if int(yy) >= 90 else 2000 + int(yy)


def accepted_eastern(iso_utc):
    return datetime.fromisoformat(iso_utc.replace("Z", "+00:00")).astimezone(EASTERN)


def section(title):
    print(f"\n== {title}")


# ---------------------------------------------------------------- the six histories
by_company = {}
for cik, name in SIX.items():
    history, listed, saved = load_history(cik)
    assert saved == listed, f"{name}: only {saved} of {listed} older pages saved"
    by_company[cik] = history
all_rows = [dict(f, _cik=cik) for cik, fs in by_company.items() for f in fs]

section("1. Format of every saved accession number")
print(f"  filings: {len(all_rows)}")
lengths = Counter(len(f["accessionNumber"]) for f in all_rows)
bad = [f["accessionNumber"] for f in all_rows if not ACCESSION.match(f["accessionNumber"])]
print(f"  lengths: {dict(lengths)}; not matching ^\\d{{10}}-\\d{{2}}-\\d{{6}}$: {len(bad)} {bad[:5]}")
yys = Counter(ACCESSION.match(f["accessionNumber"]).group(2) for f in all_rows)
print(f"  YY values seen: {sorted(yys)}")
seqs = [int(ACCESSION.match(f["accessionNumber"]).group(3)) for f in all_rows]
print(f"  sequence part: min {min(seqs):06d}, max {max(seqs):06d}")

section("2. Uniqueness")
for cik, fs in by_company.items():
    acc = [f["accessionNumber"] for f in fs]
    print(f"  {SIX[cik]}: {len(acc)} filings, {len(set(acc))} distinct accession numbers")
listed_under = defaultdict(list)
for f in all_rows:
    listed_under[f["accessionNumber"]].append(f["_cik"])
shared = {a: c for a, c in listed_under.items() if len(c) > 1}
print(f"  all six: {len(all_rows)} rows, {len(listed_under)} distinct, listed under 2+ companies: {len(shared)}")
nodash = {a.replace("-", "") for a in listed_under}
print(f"  distinct without dashes (18 digits): {len(nodash)}; all 18 digits: {all(len(a) == 18 for a in nodash)}")

section("3. Prefix: the company's own CIK or someone else's")
for cik, fs in by_company.items():
    prefixes = Counter(f["accessionNumber"][:10] for f in fs)
    own = prefixes.get(cik, 0)
    print(
        f"  {SIX[cik]}: own CIK {own} of {len(fs)} ({own / len(fs):.1%}), "
        f"{len(prefixes)} distinct prefixes, top 3: {prefixes.most_common(3)}"
    )
six_as_prefix = Counter(
    (SIX[f["_cik"]], SIX[f["accessionNumber"][:10]])
    for f in all_rows
    if f["accessionNumber"][:10] in SIX and f["accessionNumber"][:10] != f["_cik"]
)
print(f"  listed under one of the six, submitted under another of the six's CIK: {dict(six_as_prefix)}")

section("4. YY versus the year of filingDate and of acceptance (US Eastern)")
mismatch_filing = [f for f in all_rows if year_of(f["accessionNumber"][11:13]) != int(f["filingDate"][:4])]
mismatch_accept = [
    f for f in all_rows if year_of(f["accessionNumber"][11:13]) != accepted_eastern(f["acceptanceDateTime"]).year
]
print(f"  YY != filingDate year: {len(mismatch_filing)} of {len(all_rows)}")
print(f"  YY != acceptance year (ET): {len(mismatch_accept)} of {len(all_rows)}")
kinds = Counter()
for f in mismatch_filing:
    yy, fy = year_of(f["accessionNumber"][11:13]), int(f["filingDate"][:4])
    ay = accepted_eastern(f["acceptanceDateTime"]).year
    kinds[(f"filingDate year - YY = {fy - yy:+d}", f"acceptance year == YY: {ay == yy}")] += 1
print(f"  filingDate mismatches by kind: {dict(kinds)}")
next_year = [f for f in mismatch_filing if int(f["filingDate"][:4]) == year_of(f["accessionNumber"][11:13]) + 1]
late = [f for f in next_year if accepted_eastern(f["acceptanceDateTime"]).strftime("%H:%M") >= "17:30"]
print(f"  filingDate in the year after YY: {len(next_year)}, of which accepted at or after 17:30 ET: {len(late)}; "
      f"acceptance days: {sorted(Counter(accepted_eastern(f['acceptanceDateTime']).strftime('%Y-%m-%d') for f in next_year).items())}")
for f in late[:2]:
    print(f"    e.g. {SIX[f['_cik']]} {f['form']} {f['accessionNumber']} filingDate {f['filingDate']} "
          f"accepted {accepted_eastern(f['acceptanceDateTime']):%Y-%m-%d %H:%M} ET")
earlier = [f for f in mismatch_filing if int(f["filingDate"][:4]) < year_of(f["accessionNumber"][11:13])]
print(f"  filingDate in a year before YY: {len(earlier)}, by prefix {Counter(f['accessionNumber'][:10] for f in earlier).most_common()}, "
      f"by form {Counter(f['form'] for f in earlier).most_common()}")
print(f"  ... by accession prefix: {Counter(f['accessionNumber'][:10] for f in mismatch_filing).most_common(5)}")
print(f"  ... by form: {Counter(f['form'] for f in mismatch_filing).most_common(6)}")
for f in mismatch_filing[:6]:
    print(
        f"    e.g. {SIX[f['_cik']]} {f['form']} {f['accessionNumber']} filingDate {f['filingDate']} "
        f"accepted {accepted_eastern(f['acceptanceDateTime']):%Y-%m-%d %H:%M} ET"
    )
gap = [
    f for f in mismatch_filing if abs(int(f["filingDate"][:4]) - year_of(f["accessionNumber"][11:13])) > 1
]
for f in gap[:6]:
    print(
        f"    gap > 1 year: {SIX[f['_cik']]} {f['form']} {f['accessionNumber']} filingDate {f['filingDate']} "
        f"accepted {accepted_eastern(f['acceptanceDateTime']):%Y-%m-%d %H:%M} ET"
    )
for f in mismatch_accept[:6]:
    print(
        f"    YY != acceptance year: {SIX[f['_cik']]} {f['form']} {f['accessionNumber']} filingDate {f['filingDate']} "
        f"accepted {accepted_eastern(f['acceptanceDateTime']):%Y-%m-%d %H:%M} ET"
    )

section("5. Sequence part for the companies' own submissions (yearly reset?)")
for cik, fs in by_company.items():
    per_year = defaultdict(list)
    for f in fs:
        if f["accessionNumber"][:10] == cik:
            per_year[f["accessionNumber"][11:13]].append(int(f["accessionNumber"][14:]))
    recent_years = sorted(per_year, key=year_of)[-3:]
    print(f"  {SIX[cik]}: " + ", ".join(f"YY {y}: {min(per_year[y])}..{max(per_year[y])} ({len(per_year[y])})" for y in recent_years))

section("6. The accession numbers listed under two of the six: field by field")
for acc, ciks in shared.items():
    copies = [f for f in all_rows if f["accessionNumber"] == acc]
    fields = sorted(set(copies[0]) - {"_cik"})
    differ = {k: [c.get(k) for c in copies] for k in fields if len({json.dumps(c.get(k)) for c in copies}) > 1}
    print(f"  {acc} {copies[0]['form']} {copies[0]['filingDate']} under {[SIX[c] for c in ciks]}: "
          f"{len(fields)} fields compared, differing: {differ or 'none'}")
    print(f"    primaryDocument {copies[0]['primaryDocument']!r}, reportDate {copies[0]['reportDate']!r}, "
          f"acceptanceDateTime {copies[0]['acceptanceDateTime']}")
    submitter, listed, saved = load_history(acc[:10])
    if submitter is not None:
        row = next((f for f in submitter if f["accessionNumber"] == acc), None)
        print(f"    listed under the submitter prefix CIK {acc[:10]} ({saved} of {listed} older pages saved): "
              f"{row is not None}" + (f", act/fileNumber/filmNumber {(row['act'], row['fileNumber'], row['filmNumber'])}" if row else ""))


# ---------------------------------------------------------------- saved headers
def parse_header(text):
    """Return (fields, parties) from an SGML header, or None if text holds no header."""
    start = text.find("<SEC-HEADER>")
    if start < 0:
        return None
    fields, parties, stack, party = defaultdict(list), [], [], None
    for line in text[start:].splitlines()[1:]:
        m = re.match(r"^<(/?)([A-Z0-9-]+)>(.*)$", line.strip())
        if not m:
            continue
        closing, tag, value = m.groups()
        if tag == "SEC-HEADER" and closing:
            break
        if closing:
            # Empty leaf tags such as "<ORGANIZATION-NAME>" look like block openings;
            # a closing tag pops back to its own opening.
            if tag in stack:
                while stack.pop() != tag:
                    pass
            continue
        if value == "":
            stack.append(tag)
            if len(stack) == 1 and tag in ROLE_BLOCKS:
                party = {"role": tag, "cik": None}
                parties.append(party)
            continue
        if len(stack) == 0:
            fields[tag].append(value)
        elif tag == "CIK" and party is not None and party["cik"] is None:
            party["cik"] = value
        elif tag in ("ACT", "FILE-NUMBER", "FILM-NUMBER") and party is not None:
            party[tag] = value
    return fields, parties


manifest = [line.split("\t") for line in (SEC / "sources.tsv").read_text().splitlines()[1:]]

headers = {}
for path in sorted(ARCHIVES.glob("*/*")):
    if not (path.name.endswith(".hdr.sgml") or path.name.startswith("filing-index-headers")):
        continue
    rel = str(path.relative_to(SEC))
    parsed = parse_header(path.read_text(errors="replace"))
    if parsed is None:
        continue
    fields, parties = parsed
    acc = fields["ACCESSION-NUMBER"][0]
    headers.setdefault(acc, (fields, parties, rel))

section("7. Parties named in each saved header, and where the filing is listed")
for acc, (fields, parties, rel) in sorted(headers.items()):
    prefix = acc[:10]
    print(f"  {acc} type {fields['TYPE'][0]} (from {rel})")
    print(f"    parties: {[(p['role'], p['cik']) for p in parties]}; submitter prefix {prefix} named: "
          f"{prefix in {p['cik'] for p in parties}}")
    for cik in sorted({p["cik"] for p in parties} | {prefix}):
        history, listed, saved = load_history(cik)
        if history is None:
            print(f"    CIK {cik}: submissions not saved")
            continue
        found = [f for f in history if f["accessionNumber"] == acc]
        note = "" if saved == listed else f" (only {saved} of {listed} older pages saved)"
        print(f"    CIK {cik}: listed in its submissions: {bool(found)}{note}"
              + (f", form {found[0]['form']}" if found else ""))
        party = next((p for p in parties if p["cik"] == cik), None)
        if found and party is not None:
            mine = (found[0]["act"], found[0]["fileNumber"], found[0]["filmNumber"])
            header_values = (party.get("ACT", ""), party.get("FILE-NUMBER", ""), party.get("FILM-NUMBER", ""))
            print(f"      act/fileNumber/filmNumber in this CIK's row {mine}; in this party's header block "
                  f"{header_values}; equal: {mine == header_values}")

section("8. Header fields versus the submissions row")
for acc, (fields, parties, rel) in sorted(headers.items()):
    row = next((f for f in all_rows if f["accessionNumber"] == acc), None)
    if row is None:
        for cik in {p["cik"] for p in parties}:
            history, _, _ = load_history(cik)
            row = next((f for f in history or [] if f["accessionNumber"] == acc), row)
    if row is None:
        print(f"  {acc}: no submissions row saved")
        continue
    accepted = datetime.strptime(fields["ACCEPTANCE-DATETIME"][0], "%Y%m%d%H%M%S").replace(tzinfo=EASTERN)
    checks = {
        "form = TYPE": row["form"] == fields["TYPE"][0],
        "filingDate = FILING-DATE": row["filingDate"].replace("-", "") == fields["FILING-DATE"][0],
        "reportDate = PERIOD": row["reportDate"].replace("-", "") == (fields.get("PERIOD") or [""])[0],
        "acceptanceDateTime = ACCEPTANCE-DATETIME (ET to UTC)": row["acceptanceDateTime"]
        == accepted.astimezone(ZoneInfo("UTC")).strftime("%Y-%m-%dT%H:%M:%S.000Z"),
        "items = ITEMS": row["items"] == ",".join(fields.get("ITEMS", [])),
    }
    print(f"  {acc}: {checks}")
    if fields.get("DATE-OF-FILING-DATE-CHANGE", [""])[0] != fields["FILING-DATE"][0]:
        print(f"    FILING-DATE {fields['FILING-DATE'][0]} vs DATE-OF-FILING-DATE-CHANGE "
              f"{fields['DATE-OF-FILING-DATE-CHANGE'][0]}")


# ---------------------------------------------------------------- per-filing URLs
section("9. Per-filing URLs tested: CIK in the path, and HTTP status")
url_re = re.compile(r"/Archives/edgar/data/(\d+)/(?:(\d{18})/)?(.*)$")
tests = defaultdict(list)
for rel, url, final, status, ctype, size, when in manifest:
    m = url_re.search(url)
    if not m or not rel.startswith("archives/"):
        continue
    cik_seg, folder, name = m.groups()
    acc = None
    if folder:
        acc = f"{folder[:10]}-{folder[10:12]}-{folder[12:]}"
    else:
        hit = re.match(r"(\d{10}-\d{2}-\d{6})", name)
        acc = hit.group(1) if hit else None
    kind = re.sub(r"\d{10}-\d{2}-\d{6}", "{acc}", name)
    if not folder:
        kind = "(no folder) " + kind
    tests[acc].append((cik_seg.zfill(10), kind, status, rel))
for acc, items in sorted(tests.items()):
    named = {p["cik"] for p in headers[acc][1]} if acc in headers else set()
    print(f"  {acc} (parties in header: {sorted(named) or 'header not saved'})")
    for cik_seg, kind, status, rel in items:
        role = "party" if cik_seg in named else ("not a party" if named else "?")
        print(f"    {status}  CIK {cik_seg} ({role})  {kind}")

section("10. Index files: index.json, index.xml and the documents in the header page")
for folder in sorted(ARCHIVES.glob("*")):
    index_json = folder / "index.json"
    if not index_json.exists():
        continue
    listing = json.loads(index_json.read_text())["directory"]
    names = [i["name"] for i in listing["item"]]
    print(f"  {folder.name}: index.json directory.name {listing['name']}, {len(names)} items")
    xml_path = folder / "index.xml"
    if xml_path.exists():
        root = ET.parse(xml_path).getroot()
        xml_names = [i.findtext("name") for i in root.findall("item")]
        print(f"    index.xml root <name> {root.findtext('name')}, {len(xml_names)} items, "
              f"same names as index.json: {xml_names == names}, "
              f"first href {root.find('item').findtext('href')}")
    for other in sorted(folder.glob("index-under-unrelated-cik-*.json")):
        o = json.loads(other.read_text())["directory"]
        print(f"    {other.name}: directory.name {o['name']}, items identical to index.json: "
              f"{o['item'] == listing['item']}")
    page = folder / "filing-index-headers.html"
    if page.exists():
        text = page.read_text(errors="replace").replace("&lt;", "<").replace("&gt;", ">")
        docs = re.findall(r"<DOCUMENT>\s*<TYPE>(.*?)\s*<SEQUENCE>(\d+)\s*<FILENAME>(.*?)\s*(?:<DESCRIPTION>(.*?)\s*)?<TEXT>", text)
        fields = parse_header(text)[0]
        acc = fields["ACCESSION-NUMBER"][0]
        row = next(f for f in all_rows if f["accessionNumber"] == acc)
        seq1 = [d for d in docs if d[1] == "1"]
        print(f"    header page: {len(docs)} <DOCUMENT> blocks, PUBLIC-DOCUMENT-COUNT {fields['PUBLIC-DOCUMENT-COUNT'][0]}; "
              f"sequence 1 = {seq1[0][2]} (type {seq1[0][0]}); submissions primaryDocument = {row['primaryDocument']}")
        not_in_index = [d[2] for d in docs if d[2] not in names]
        print(f"    header documents missing from index.json: {not_in_index}; "
              f"index.json items not in the header's documents: {[n for n in names if n not in {d[2] for d in docs}]}")


# ---------------------------------------------------------------- full-text search
section("11. EDGAR full-text search responses (efts.sec.gov, undocumented)")
for path in sorted((SEC / "api" / "efts").glob("*.json")):
    data = json.loads(path.read_text())
    hits = data["hits"]["hits"]
    print(f"  {path.name}: total {data['hits']['total']}, query filter {data['query']['query']['bool']['filter']}")
    for h in hits:
        s = h["_source"]
        print(f"    _id {h['_id'].split(':')[1]}: adsh {s['adsh']}, form {s['form']}, file_date {s['file_date']}, "
              f"period_ending {s['period_ending']}, sequence {s['sequence']!r}, ciks {s['ciks']}")


# ---------------------------------------------------------------- daily index
section("12. Daily index 27 Nov 2026: one row per (CIK, filing)")
idx = (SEC / "api" / "daily-index" / "master.20261127.idx").read_text(errors="replace").splitlines()
start = next(i for i, line in enumerate(idx) if line.startswith("----")) + 1
ciks_for = defaultdict(set)
for line in idx[start:]:
    parts = line.split("|")
    if len(parts) == 5:
        ciks_for[parts[4].rsplit("/", 1)[1].removesuffix(".txt")].add(parts[0].zfill(10))
multi = {a: c for a, c in ciks_for.items() if len(c) > 1}
print(f"  rows {sum(len(c) for c in ciks_for.values())}, distinct filings {len(ciks_for)}, "
      f"filings under 2+ CIKs {len(multi)}, max CIKs for one filing {max(len(c) for c in ciks_for.values())}")
print(f"  prefix CIK is one of the listed CIKs: {sum(a[:10] in c for a, c in ciks_for.items())} of {len(ciks_for)}")
for a, c in list(multi.items())[:3]:
    print(f"    e.g. {a}: {sorted(c)}")
