"""Summarise SEC's upstream behaviour from saved files only (no network access).

Reads:
  - investigation/sec/upstream/probes.tsv and the files it lists (probe-upstream.sh)
  - every *.headers.txt under investigation/sec/ (fetch.sh --head and probes)
  - investigation/sec/upstream/daily-index-2026-QTR4-index.json and
    investigation/sec/api/full-index/2026-QTR4-index.json (directory listings)
  - the six companies' submissions files (filings.recent plus older pages)

Prints: rate-limit and caching headers seen, the header-variant and conditional
probe results, the error responses, Last-Modified times of the bulk and index
files, and how often the six companies' filings arrive (per business day, per
hour of day in US Eastern time, weekends, outside EDGAR's hours).

Usage: python3 -I investigation/scripts/inspect-upstream.py
"""

import csv
import json
import re
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path
from statistics import median
from zoneinfo import ZoneInfo

SEC = Path(__file__).resolve().parent.parent / "sec"
UPSTREAM = SEC / "upstream"
SUBMISSIONS = SEC / "api" / "submissions"
ET = ZoneInfo("America/New_York")
CIKS = {
    "0000320193": "Apple",
    "0001326801": "Meta",
    "0001652044": "Alphabet",
    "0001018724": "Amazon",
    "0001065280": "Netflix",
    "0000886982": "Goldman Sachs",
}
RATE_HEADER = re.compile(r"^(retry-after|x-?rate-?limit[\w-]*|ratelimit[\w-]*)$", re.I)
# Federal holidays (EDGAR closed) in the 365-day window used below. The script
# checks this list against the weekdays on which none of the six companies filed.
HOLIDAYS = {
    date(2025, 12, 25), date(2026, 1, 1), date(2026, 1, 19), date(2026, 2, 16),
    date(2026, 5, 25), date(2026, 6, 19), date(2026, 7, 3), date(2026, 9, 7),
    date(2026, 10, 12), date(2026, 11, 11), date(2026, 11, 26),
}


def parse_headers(path):
    """Return (status line, {lower-case name: value}) of the last response in a -D/--head dump."""
    blocks = [b for b in re.split(r"\r?\n\r?\n", path.read_text(errors="replace")) if b.strip()]
    lines = blocks[-1].splitlines() if blocks else [""]
    fields = {}
    for line in lines[1:]:
        if ":" in line:
            name, value = line.split(":", 1)
            fields[name.strip().lower()] = value.strip()
    return lines[0].strip(), fields


def http_date(value):
    return parsedate_to_datetime(value).astimezone(timezone.utc)


def fmt(dt):
    et = dt.astimezone(ET)
    return f"{dt:%a %d %b %Y %H:%M:%S} UTC = {et:%a %H:%M} ET"


def body_kind(path, content_type):
    raw = path.read_bytes()[:4000].decode("utf-8", "replace")
    if "<Code>NoSuchKey</Code>" in raw:
        return "S3-style XML <Error><Code>NoSuchKey</Code>"
    title = re.search(r"<title>([^<]*)", raw)
    if title:
        return f"HTML, title {title.group(1).strip()!r}"
    if raw.lstrip().startswith("{"):
        return "JSON"
    return "empty" if not raw else "other"


def section(title):
    print(f"\n== {title}")


# --- 1. Rate-limit and caching headers on every saved response -------------------------
section("Rate-limit headers across all saved responses")
header_files = sorted(SEC.rglob("*.headers.txt"))
url_of = {}
for manifest in (SEC / "sources.tsv", UPSTREAM / "probes.tsv"):
    for r in csv.DictReader(manifest.open(), delimiter="\t"):
        url_of[r["file"]] = r["url"]
by_host = Counter()
rate_hits = []
for hf in header_files:
    status, fields = parse_headers(hf)
    url = url_of.get(str(hf.relative_to(SEC)), "")
    host = url.split("/")[2] if url else "not in a manifest"
    by_host[host] += 1
    rate_hits += [(hf.relative_to(SEC), n) for n in fields if RATE_HEADER.match(n)]
print(f"  header files scanned: {len(header_files)} ({dict(by_host)})")
print(f"  responses with Retry-After / X-RateLimit-* / RateLimit-*: {len(rate_hits)} {rate_hits}")

# --- 2. Probes -------------------------------------------------------------------------
rows = list(csv.DictReader((UPSTREAM / "probes.tsv").open(), delimiter="\t"))
bodies = {r["file"]: r for r in rows if not r["file"].endswith(".headers.txt")}
heads = {r["file"]: r for r in rows if r["file"].endswith(".headers.txt")}

section("Header-variant probes (same URL, different request headers)")
for r in sorted(heads.values(), key=lambda r: r["fetched_at_utc"]):
    if "/headers/" not in r["file"]:
        continue
    status, f = parse_headers(SEC / r["file"])
    body = SEC / r["file"].removesuffix(".headers.txt")
    print(
        f"  {Path(r['file']).name.removesuffix('.headers.txt')}: {r['status']} {f.get('content-type')}, "
        f"content-encoding {f.get('content-encoding', 'none')}, server {f.get('server', '-')}, "
        f"body {body.stat().st_size} B ({body_kind(body, f.get('content-type', ''))})"
    )
netflix = sorted((UPSTREAM / "headers").glob("netflix-submissions.*.json"))
ok = [p for p in netflix if parse_headers(Path(f"{p}.headers.txt"))[0].endswith("200")]
reference = SUBMISSIONS / "CIK0001065280.json"
print(f"  Netflix 200 bodies identical to each other and to the 10:54Z copy: "
      f"{len({p.read_bytes() for p in ok} | {reference.read_bytes()}) == 1} ({len(ok)} bodies)")
blocked = [p for p in sorted((UPSTREAM / "headers").glob("*")) if not p.name.endswith(".headers.txt")
           and parse_headers(Path(f"{p}.headers.txt"))[0].endswith("403")]
strip_ref = lambda p: re.sub(r"Reference ID: [^<]*", "", p.read_text(errors="replace"))
print(f"  403 bodies identical apart from the reference ID: {len({strip_ref(p) for p in blocked}) == 1} "
      f"({len(blocked)} bodies)")
old_403 = SEC / "docs" / "blocked-403-generic-user-agent.html"
print(f"  earlier 403 (docs/blocked-403-generic-user-agent.html): {body_kind(old_403, 'text/html')}")

section("data.sec.gov request IDs seen on more than one response (a sign of an edge cache)")
ids = defaultdict(list)
for hf in header_files:
    _, f = parse_headers(hf)
    if "x-amzn-requestid" in f:
        ids[f["x-amzn-requestid"]].append((f.get("date"), hf.relative_to(SEC)))
for rid, seen in ids.items():
    if len(seen) > 1:
        print(f"  {rid}: " + "; ".join(f"{d} {p}" for d, p in sorted(seen)))
print(f"  distinct request IDs: {len(ids)}, on {sum(len(v) for v in ids.values())} responses "
      "(the first no-gzip probe also shared an ID; its headers were overwritten by the re-run)")

section("Conditional requests")
for r in sorted(heads.values(), key=lambda r: r["fetched_at_utc"]):
    if "/conditional/" not in r["file"]:
        continue
    status, f = parse_headers(SEC / r["file"])
    body = SEC / r["file"].removesuffix(".headers.txt")
    print(f"  {Path(body).name}: {r['status']}, body {body.stat().st_size} B, "
          f"etag {f.get('etag', '-')}, last-modified {f.get('last-modified', '-')}, "
          f"cache-control {f.get('cache-control', '-')}")

section("Error responses")
for r in sorted(heads.values(), key=lambda r: r["fetched_at_utc"]):
    if "/errors/" not in r["file"]:
        continue
    status, f = parse_headers(SEC / r["file"])
    body = SEC / r["file"].removesuffix(".headers.txt")
    method = "HEAD" if body.suffix == ".head" else "GET"
    kind = "no body" if method == "HEAD" else body_kind(body, f.get("content-type", ""))
    print(f"  {method} {r['url']}\n      -> {r['status']} {f.get('content-type')}; {kind}; "
          f"cache-control {f.get('cache-control', '-')}; surrogate-control {f.get('surrogate-control', '-')}")
agent = json.loads((UPSTREAM / "errors" / "data-submissions-CIK0001140361-filer-agent.json").read_text())
print(f"  CIK 1140361 (a filer agent): entityType {agent['entityType']!r}, tickers {agent['tickers']}, "
      f"recent filings {len(agent['filings']['recent']['accessionNumber'])}")

# --- 3. Last-Modified of resources that change on a schedule ---------------------------
section("Last-Modified of ticker, bulk and index files (HTTP headers)")
for rel in [
    "api/company_tickers.headers.txt", "api/company_tickers_exchange.headers.txt",
    "api/company_tickers_mf.headers.txt", "api/ticker.headers.txt",
    "upstream/conditional/company_tickers.if-modified-since.json.headers.txt",
    "api/cik-lookup-data.headers.txt", "api/bulk/submissions.zip.headers.txt",
    "upstream/bulk/companyfacts.zip.headers.txt", "api/full-index/1994-QTR1-master.idx.headers.txt",
]:
    _, f = parse_headers(SEC / rel)
    print(f"  {rel}: {fmt(http_date(f['last-modified']))}; fetched {f.get('date')}")


def listing(path):
    items = json.loads(path.read_text())["directory"]["item"]
    return [(i["name"], datetime.strptime(i["last-modified"], "%m/%d/%Y %I:%M:%S %p")) for i in items]


section("Daily index files, 2026 Q4 (listing times are server-local; see note)")
daily = listing(UPSTREAM / "daily-index-2026-QTR4-index.json")
masters = []
for name, modified in daily:
    m = re.match(r"master\.(\d{8})\.idx$", name)
    if m:
        masters.append((datetime.strptime(m.group(1), "%Y%m%d").date(), modified))
same_day = sum(1 for d, mod in masters if mod.date() == d)
times = sorted(mod.strftime("%H:%M") for _, mod in masters)
print(f"  master.YYYYMMDD.idx files: {len(masters)}, {masters[0][0]} .. {masters[-1][0]}")
print(f"  written on the evening of their own date: {same_day} of {len(masters)}; "
      f"time of day {times[0]} .. {times[-1]}")
print(f"  later rewrites: {[(str(d), str(mod)) for d, mod in masters if mod.date() != d]}")
weekdays = Counter(d.strftime("%a") for d, _ in masters)
print(f"  index dates by weekday: {dict(weekdays)}")
expected = [masters[0][0] + timedelta(days=n) for n in range((masters[-1][0] - masters[0][0]).days + 1)]
missing = [str(d) for d in expected if d.weekday() < 5 and d not in {m for m, _ in masters}]
print(f"  weekdays without a daily index: {missing}")
full = listing(SEC / "api" / "full-index" / "2026-QTR4-index.json")
print(f"  full-index/2026/QTR4 files: {len(full)}, modified {min(m for _, m in full)} .. {max(m for _, m in full)}")
print("  note: SEC's 404 pages print server time; at 12:20:10 UTC one printed 07:20:10, so listings are ET")

section("Archive documents: Last-Modified versus the filing's acceptanceDateTime")
accepted = {}
for cik in CIKS:
    main = json.loads((SUBMISSIONS / f"CIK{cik}.json").read_text())
    cols = [main["filings"]["recent"]] + [json.loads((SUBMISSIONS / f["name"]).read_text())
                                          for f in main["filings"]["files"]]
    for c in cols:
        accepted.update(zip(c["accessionNumber"], c["acceptanceDateTime"]))
for hf in sorted((SEC / "archives").rglob("*.headers.txt")):
    _, f = parse_headers(hf)
    acc = re.search(r"(\d{10}-\d{2}-\d{6})", str(hf.parent.name))
    if "last-modified" not in f or not acc or acc.group(1) not in accepted:
        continue
    lm = http_date(f["last-modified"])
    acc_t = datetime.fromisoformat(accepted[acc.group(1)].replace("Z", "+00:00"))
    print(f"  {hf.relative_to(SEC)}: accepted {acc_t:%Y-%m-%d %H:%M:%S}Z, "
          f"last-modified {lm:%Y-%m-%d %H:%M:%S}Z ({(lm - acc_t).total_seconds():+.0f} s)")

# --- 4. How often filings arrive -------------------------------------------------------
section("Filing arrivals from acceptanceDateTime (US Eastern time)")
filings = defaultdict(list)
for cik, name in CIKS.items():
    main = json.loads((SUBMISSIONS / f"CIK{cik}.json").read_text())
    cols = [main["filings"]["recent"]] + [json.loads((SUBMISSIONS / f["name"]).read_text())
                                          for f in main["filings"]["files"]]
    for c in cols:
        for acc, ts, form in zip(c["accessionNumber"], c["acceptanceDateTime"], c["form"]):
            filings[name].append((datetime.fromisoformat(ts.replace("Z", "+00:00")).astimezone(ET), form, acc))
filings["All six"] = [f for name in CIKS.values() for f in filings[name]]

end = date(2026, 11, 27)  # last filing day in the snapshot
start = end - timedelta(days=364)
days = [start + timedelta(days=n) for n in range(365)]
business = [d for d in days if d.weekday() < 5 and d not in HOLIDAYS]
print(f"  window {start} .. {end}: {len(business)} business days (weekdays minus {len(HOLIDAYS)} holidays)")


def stats(name, rows):
    window = [f for f in rows if start <= f[0].date() <= end]
    per_day = Counter(f[0].date() for f in window)
    on_business = [per_day.get(d, 0) for d in business]
    weekend = [f for f in window if f[0].weekday() >= 5]
    holiday = [f for f in window if f[0].date() in HOLIDAYS]
    outside = [f for f in window if f[0].weekday() < 5 and not (6 <= f[0].hour < 22)]
    late = [f for f in window if f[0].weekday() < 5 and (f[0].hour, f[0].minute) >= (17, 30)]
    hours = Counter(f[0].hour for f in window)
    busiest = max(per_day.items(), key=lambda kv: kv[1]) if per_day else (None, 0)
    n = len(window) or 1
    print(f"  {name}: {len(window)} filings; per business day mean {len(window) / len(business):.1f}, "
          f"median {median(on_business):.0f}, max {busiest[1]} ({busiest[0]}); "
          f"business days with >=1 filing {sum(1 for c in on_business if c)}/{len(business)}")
    print(f"      weekend {len(weekend)} ({100 * len(weekend) / n:.1f}%), holidays {len(holiday)}, "
          f"weekday outside 06:00-22:00 {len(outside)} ({100 * len(outside) / n:.1f}%), "
          f"weekday at/after 17:30 {len(late)} ({100 * len(late) / n:.1f}%)")
    print("      by hour ET: " + " ".join(f"{h:02d}:{hours[h]}" for h in range(24) if hours[h]))
    if weekend:
        print(f"      weekend forms: {dict(Counter(f[1] for f in weekend).most_common(5))}, "
              f"accession prefixes: {dict(Counter(f[2][:10] for f in weekend).most_common(3))}")
    return per_day


per_day_all = None
for name in list(CIKS.values()) + ["All six"]:
    per_day_all = stats(name, filings[name])
quiet_weekdays = [str(d) for d in days if d.weekday() < 5 and per_day_all.get(d, 0) == 0]
print(f"  weekdays on which none of the six filed: {quiet_weekdays}")
print(f"  ... of which in the holiday list: {sum(1 for d in quiet_weekdays if date.fromisoformat(d) in HOLIDAYS)}"
      f" of {len(HOLIDAYS)} holidays")

five = [f for name in list(CIKS.values())[:5] for f in filings[name]
        if start <= f[0].date() <= end and (f[0].hour, f[0].minute) >= (17, 30)]
print(f"  the five non-Goldman companies, accepted at/after 17:30 ET: {len(five)}, "
      f"by form {dict(Counter(f[1] for f in five).most_common(5))}")
gs = [f for f in filings["Goldman Sachs"] if start <= f[0].date() <= end]
gs_forms = Counter(f[1] for f in gs)
print(f"  Goldman forms in the window: {dict(gs_forms.most_common(5))}")
gaps = []
for d in business:
    times = sorted(f[0] for f in gs if f[0].date() == d)
    gaps += [(b - a).total_seconds() / 60 for a, b in zip(times, times[1:])]
print(f"  Goldman: minutes between consecutive filings on the same day: median {median(gaps):.1f}, "
      f"share under 5 minutes {100 * sum(g < 5 for g in gaps) / len(gaps):.0f}%")
real = [f for f in filings["All six"] if f[0].strftime("%H:%M:%S") != "00:00:00"]
weekend_all = [f for f in real if f[0].weekday() >= 5]
outside_all = [f for f in real if f[0].weekday() < 5 and not (6 <= f[0].hour < 22)]
print(f"  whole history, real acceptance times only ({len(real)} filings): weekend {len(weekend_all)} "
      f"{dict(Counter((f[0].year, f[1]) for f in weekend_all))}; weekday outside 06:00-22:00 {len(outside_all)}")
by_year = Counter(f[0].year for f in filings["Goldman Sachs"])
print(f"  Goldman filings per calendar year (acceptance, ET): "
      + ", ".join(f"{y}: {by_year[y]}" for y in range(2016, 2027)))

# --- 5. Request pacing of the 48 older pages (sources.tsv) -------------------------------
section("Pacing of the older-page downloads (sources.tsv)")
src = list(csv.DictReader((SEC / "sources.tsv").open(), delimiter="\t"))
pages = [r for r in src if re.search(r"CIK(\d{10})-submissions-\d{3}\.json$", r["file"])
         and re.search(r"CIK(\d{10})", r["file"]).group(1) in CIKS]
per_second = Counter(r["fetched_at_utc"] for r in pages)
first, last = min(per_second), max(per_second)
span = (datetime.fromisoformat(last.replace("Z", "+00:00")) - datetime.fromisoformat(first.replace("Z", "+00:00"))).total_seconds()
print(f"  rows for the six companies {len(pages)}, statuses {dict(Counter(r['status'] for r in pages))}, "
      f"{first} .. {last} ({span:.0f} s, about {len(pages) / max(span, 1):.1f} per second), "
      f"max rows in one second {max(per_second.values())}")
print("  (sources.tsv keeps only the latest fetch of each file, so earlier runs aren't visible)")
