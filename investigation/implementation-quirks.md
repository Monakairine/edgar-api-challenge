# SEC EDGAR quirks the Filings API has to handle

This is the list of SEC data quirks that the read-only Filings API (company by ticker, filing list, filing by accession number) has to deal with. It builds on [`sec-edgar-findings.md`](sec-edgar-findings.md) (Q1–Q20) and doesn't replace it: Q numbers and source IDs (D…, R…, F…) refer to that file and its Sources table.

**How to read it.** The summary table comes first. After it, each quirk has an ID (`K1` …) and the same parts:

- **What** the quirk is.
- **Real example:** a verbatim excerpt from a saved file. Paths are relative to `investigation/`, and jq-style paths point into the JSON. I extracted every example again from the saved files (jq, grep and Python, no network requests). None was copied from the findings document. `⇥` marks a tab character.
- **If ignored:** the concrete bug it would cause.
- **Handling options**, with their trade-offs. "Suggested default" marks a preference, not a rule. *Inferred* marks a statement that wasn't tested.
- **Test fixture:** a saved file and value that make a good unit test.
- **Source and status.**

**Status labels** (as in the findings file):

- **Verified (docs + data):** an SEC page says it, and the saved data agrees.
- **Verified (docs):** an SEC page says it; not tested further.
- **Verified (data):** seen in the saved responses, but no SEC page promises it, so it could change.
- **Assumption:** not confirmed by any saved source, or not tested.

**Severity:** *breaks requests* means a call to SEC or to our API fails (404, 403, a crash, a timeout). *Wrong data* means the call succeeds but the content is wrong, incomplete or in the wrong order. *Cosmetic* means only presentation suffers.

Counts cover the full saved history of the six companies (`recent` plus all 48 older pages, 113,738 rows) unless a quirk says otherwise. "Apple `recent[13]`" is short for `sec/api/submissions/CIK0000320193.json` → `.filings.recent.<column>[13]`.

## Summary

| ID | Quirk | Affects | Severity |
|---|---|---|---|
| K1 | data.sec.gov needs the CIK padded to exactly 10 digits | all | breaks requests |
| K2 | The CIK's type and padding differ between responses | all | wrong data |
| K3 | Ticker case differs between SEC files, and users type any case | company lookup | breaks requests |
| K4 | Share-class tickers are written differently by each source | company lookup | breaks requests |
| K5 | One company has several tickers, and none is marked as the main one | company lookup | wrong data |
| K6 | A ticker means "this company now": tickers are retired and reused | company lookup | wrong data |
| K7 | SEC's ticker files disagree with each other | company lookup | wrong data |
| K8 | The accession-number prefix is the submitter, not the company | filing list / filing by accession | breaks requests |
| K9 | Accession numbers appear with and without dashes | filing by accession | breaks requests |
| K10 | The `YY` in an accession number isn't always the filing year | filing list / filing by accession | wrong data |
| K11 | Filings come as column arrays | filing list / filing by accession | wrong data |
| K12 | Older pages have the columns at the top level, with no company wrapper | filing list / filing by accession | breaks requests |
| K13 | The two ticker files have different shapes, and neither is a list | company lookup | breaks requests |
| K14 | The same field has different types in different places | all | wrong data |
| K15 | No JSON document describes a single filing | filing by accession | wrong data |
| K16 | Date and time fields come in many formats and time zones | all | wrong data |
| K17 | `filingDate` isn't the day of acceptance, in either direction | filing list / filing by accession | wrong data |
| K18 | `acceptanceDateTime` is a midnight placeholder for 1994–2002 filings | filing list / filing by accession | wrong data |
| K19 | `reportDate` isn't always the end of a reporting period | filing list / filing by accession | wrong data |
| K20 | `reportDate` is an empty string, not `null`, for most filings | filing list / filing by accession | wrong data |
| K21 | "Missing" is written as `""`, `null` or `[]`, depending on the field | all | breaks requests |
| K22 | `primaryDocument` is a file name; the link has to be built | filing list / filing by accession | breaks requests |
| K23 | The CIK in an archive path must be a party's CIK, and wrong CIKs can still return 200 | filing list / filing by accession | breaks requests |
| K24 | `primaryDocument` isn't always a plain HTML file | filing list / filing by accession | breaks requests |
| K25 | `primaryDocument` is empty for 661 filings from 1994–2000 | filing list / filing by accession | breaks requests |
| K26 | `filings.recent` isn't the full history, and its size varies by company | filing list / filing by accession | wrong data |
| K27 | `filingTo` in `filings.files` is wrong on 47 of 48 pages | filing list | wrong data |
| K28 | SEC does no filtering, sorting or paging, and silently ignores query parameters | filing list | wrong data |
| K29 | Goldman's history is large and growing | filing list / filing by accession | breaks requests |
| K30 | The filing order is undocumented, and sorting by acceptance time alone is wrong | filing list | wrong data |
| K31 | Many filings tie on date and acceptance time; a third sort key is needed | filing list | wrong data |
| K32 | Form types are free text; amendments and variants are separate values | filing list | wrong data |
| K33 | Some form names changed, and both spellings appear | filing list | wrong data |
| K34 | One accession number can be in two of the six companies' lists | filing by accession | wrong data |
| K35 | `act`, `fileNumber` and `filmNumber` belong to one company's copy, not to the filing | filing by accession | wrong data |
| K36 | A company's list includes filings others made about it, and the row doesn't say who filed | filing list / filing by accession | wrong data |
| K37 | Company names are EDGAR "conformed" names with inconsistent case | company lookup | cosmetic |
| K38 | Name history is a field whose dates disagree; headers carry names as of each filing | company lookup / filing by accession | wrong data |
| K39 | A reorganization creates a new CIK: Alphabet's history starts in 2015 | filing list | wrong data |
| K40 | A declared User-Agent is required, and enforcement differs by host | all | breaks requests |
| K41 | 10 requests per second across all machines, no rate-limit headers, and transient 5xx | all | breaks requests |
| K42 | SEC's error responses aren't JSON, and a 200 doesn't mean "company" | all | breaks requests |
| K43 | The submissions JSON changes all day and can't be fetched conditionally | filing list / filing by accession | wrong data |
| K44 | Ticker files change "periodically", with no schedule and no accuracy guarantee | company lookup | wrong data |
| K45 | Filings can be corrected or deleted after acceptance | filing list / filing by accession | wrong data |

---

## Identifiers: CIK, ticker, accession number

### K1. data.sec.gov needs the CIK padded to exactly 10 digits

- **What:** Submissions and XBRL URLs take `CIK` followed by exactly 10 digits. An unpadded, partly padded or non-numeric CIK gets a 404. data.sec.gov doesn't validate input or return 400; it just doesn't find a file.
- **Real example:** `sec/api/submissions/unpadded-CIK320193.json`, the 404 body for `/submissions/CIK320193.json`: `<Code>NoSuchKey</Code><Message>The specified key does not exist.</Message><Key>submissions/CIK320193.json</Key>`. The same happens with `sec/api/submissions/partly-padded-CIK0320193.json` (`<Key>submissions/CIK0320193.json</Key>`) and with `sec/upstream/errors/data-submissions-CIK000000AAPL.json` (`<Key>submissions/CIK000000AAPL.json</Key>`).
- **If ignored:** Putting the `cik_str` number from the ticker file straight into the URL gives a 404 for all six companies. Our API would then report every company as "not found".
- **Handling options:**
  - Keep the CIK as a number internally and pad it only when building a data.sec.gov URL: `` `CIK${String(cik).padStart(10, "0")}.json` ``. Suggested default: one helper used by every data.sec.gov call, so the padding rule lives in one place.
  - Store the padded string everywhere. URLs get simpler, but comparisons with sources that hold a number then need conversion (K2).
  - Check input against `^\d{1,10}$` before calling SEC, so bad input becomes our own 400 instead of SEC's 404. (SEC's behaviour is verified in R42; the 400 is a design choice.)
- **Test fixture:** `320193` → `…/submissions/CIK0000320193.json`. No URL like the one behind `unpadded-CIK320193.json` gets built.
- **Source and status:** Q8, Q19; D1, R13, R42. Verified (docs + data).

### K2. The CIK's type and padding differ between responses

- **What:** The same CIK comes as a zero-padded string, a plain number or unpadded text, depending on the file.
- **Real example:**
  - `sec/api/submissions/CIK0000320193.json` → `.cik` is `"0000320193"` (a string).
  - `sec/api/company_tickers.json` → `."0"` is `{"cik_str":320193,"ticker":"AAPL","title":"Apple Inc."}` (a number, despite the `_str` name).
  - `sec/api/company_tickers_exchange.json` → `.data[0]` is `[320193,"Apple Inc.","AAPL","Nasdaq"]`.
  - `sec/api/ticker.txt` line 1 is `aapl⇥320193` (unpadded text).
  - `sec/archives/apple-8k-0001140361-26-042798/header.hdr.sgml` has `<CIK>0000320193`. `sec/api/efts/q-0001140361-26-042798.json` has `"ciks":["0000320193"]`.
- **If ignored:** `"0000320193" === 320193` is false. A join between the ticker map and submissions, or between a header party and a company, then finds nothing without any error. A `Map` keyed by one form misses lookups made with the other.
- **Handling options:**
  - Parse every incoming CIK to a number at the boundary (`Number("0000320193")` → `320193`) and use that as the key. Suggested default: a branded `Cik` type that only the parser creates, so a raw string can't reach a lookup.
  - Normalise to the 10-digit string instead. Just as safe; handier for URLs, less handy for the ticker file.
- **Test fixture:** `"0000320193"`, `320193` and `"320193"` should all parse to the same key.
- **Source and status:** Q1, Q8; R1, R2, R3, R6, R21, F2. Verified (data).

### K3. Ticker case differs between SEC files, and users type any case

- **What:** The current ticker files are all uppercase; the older `ticker.txt` is all lowercase. SEC documents neither.
- **Real example:** `sec/api/company_tickers.json` → `."0".ticker` is `"AAPL"`; none of its 10,400 tickers contains a lowercase letter. `sec/api/ticker.txt` line 1 is `aapl⇥320193`; none of its 12,084 lines contains an uppercase letter.
- **If ignored:** `GET /companies/aapl` returns 404 although Apple is known. With `ticker.txt`, `AAPL` fails instead.
- **Handling options:**
  - Uppercase both the input and the index keys (`ticker.trim().toUpperCase()`). Suggested default: normalise once when building the index and once per request.
  - Compare case-insensitively everywhere. It works, but one forgotten code path breaks it.
  - Return SEC's spelling (`AAPL`) whatever the user typed, so clients always see one form. A design choice.
- **Test fixture:** `aapl`, `Aapl` and `AAPL` → `320193` (row `"0"` of `company_tickers.json`).
- **Source and status:** Q3, Q5; R1, R6. Verified (data); not documented.

### K4. Share-class tickers are written differently by each source

- **What:** SEC's JSON writes share classes and series with a dash (`GS-PA`, `BRK-B`), `ticker.txt` with a dash in lowercase, and the company's cover page in its own style (`GS PrA`). Other market data sources often use a dot (`BRK.B`), but none of the saved files does.
- **Real example:** `sec/api/company_tickers.json` → `."10048"` is `{"cik_str":886982,"ticker":"GS-PA","title":"GOLDMAN SACHS GROUP INC"}`. `sec/api/ticker.txt` line 8911 is `gs-pa⇥886982`. The cover table in `sec/archives/gs-8k-0001193125-26-460732/primary-doc.htm` reads `… Preferred Stock, Series A GS PrA NYSE`. In `company_tickers.json`, 533 tickers contain a character other than A–Z, and in every case it's a single `-`.
- **If ignored:** `GS.PA`, `BRK.B` or `GS PrA` return 404, although the security is in SEC's map.
- **Handling options:**
  - Accept only SEC's dash form, and say in the 404 which format is expected. Simple and predictable.
  - Turn `.`, `/` and spaces into `-` before the lookup (`BRK.B` → `BRK-B`). Friendlier. Forms like `GS PrA` → `GS-PA` can't be converted mechanically, so they'd need a hand-made table (inferred).
  - Suggested default: convert dots to dashes only, since that's mechanical and common, and leave the rest to open question 8.
- **Test fixture:** `BRK.B` → `{"cik_str":1067983,"ticker":"BRK-B","title":"BERKSHIRE HATHAWAY INC"}` if the conversion is chosen; `GS-PA` → `886982`.
- **Source and status:** Q3, Q6; R1, R6, F9. Verified (data); the dot form in other sources: Assumption.

### K5. One company has several tickers, and none is marked as the main one

- **What:** Tickers belong to securities, so one CIK can have several: classes of common stock, depositary shares for preferred stock, OTC lines. They aren't next to each other in the ticker file, and no field says which one is the main ticker.
- **Real example:** In `sec/api/company_tickers.json`, Alphabet is at keys `"2"` (`GOOGL`), `"7412"` (`GOOG`), `"10024"` (`GOOGN`) and `"10025"` (`GOOGM`). `sec/api/submissions/CIK0000886982.json` → `.tickers` is `["GS","GSCE","GS-PA","GS-PC","GS-PD"]`, and `.exchanges` is `["NYSE","OTC","NYSE","NYSE","NYSE"]`.
- **If ignored:** A `cik → ticker` map filled in file order ends up giving Alphabet `GOOGM`, the last row seen. Code that assumes one ticker per company drops `GOOG`.
- **Handling options:**
  - Index `ticker → cik` (many to one), and keep `cik → ticker[]`. Suggested default.
  - If responses need a "main" ticker, take the first entry of the submissions `.tickers`. In the snapshot that's `GS` for Goldman and `GOOGL` for Alphabet, but SEC doesn't document the order (inferred). Alternatively, return the whole list and name no main ticker.
  - Decide whether a preferred-share ticker (`GOOGM`, `GS-PA`) finds the company, and whether the response says which security matched (open question 4).
- **Test fixture:** `GOOG` and `GOOGL` both → `1652044`; `cik → tickers` for `1652044` has 4 entries.
- **Source and status:** Q3, Q6; R1, R2, R3, F7–F9. Verified (data).

### K6. A ticker means "this company now": tickers are retired and reused

- **What:** SEC keeps only current tickers. Old ones disappear (`FB`), and a freed ticker can later belong to another company (`AAC`). No field records past tickers.
- **Real example:** `sec/api/ticker.txt` (2022), line 2431: `aac⇥1829432`. `sec/api/company_tickers.json` (2026): `{"cik_str":2128115,"ticker":"AAC","title":"Ares Acquisition Corp III"}`. `sec/api/submissions/CIK0001829432.json` → `.tickers` is `[]`. `FB` matches no row in `company_tickers.json`, while `sec/api/submissions/CIK0001326801.json` → `.formerNames[0].name` is `"Facebook Inc"`.
- **If ignored:** A ticker map cached forever, or `ticker.txt`, sends `AAC` to the wrong company. Storing a ticker as a company's permanent key breaks when the ticker changes.
- **Handling options:**
  - Use the CIK as the company's identity and the ticker only as a lookup key; unknown tickers get a 404. Suggested default.
  - Keep a small hand-made alias table for the six companies' retired tickers (`FB` → `1326801`). Friendlier, but SEC has no source for it, so we'd maintain that data ourselves (open question 7).
- **Test fixture:** `FB` → 404 against `company_tickers.json`. `AAC` → `2128115`, not `1829432`.
- **Source and status:** Q3, Q7, Q9; R1, R3, R6, R11. Verified (data).

### K7. SEC's ticker files disagree with each other

- **What:** `ticker.txt` hasn't changed since September 2022. It disagrees with `company_tickers.json` on the CIK for 182 tickers; 6,259 of its tickers aren't in the JSON, and 4,575 JSON tickers aren't in it. The fund file `company_tickers_mf.json` maps two tickers to different CIKs than the company file.
- **Real example:** `sec/api/ticker.txt` has `gs-pj⇥886982` (line 8919) and no line for `metam`, `googm` or `googn`. `company_tickers.json` has `METAM`, `GOOGM` and `GOOGN`, and no `GS-PJ`. `sec/api/ticker.headers.txt` → `last-modified: Fri, 16 Sep 2022 19:41:46 GMT`. `sec/api/company_tickers_mf.json` has `[1592900,"S000086881","C000252537","IA"]`, while `company_tickers.json` has `{"cik_str":836690,"ticker":"IA","title":"INNOVATIVE SOLUTIONS & SUPPORT INC"}`.
- **If ignored:** With `ticker.txt`, `METAM` returns 404 and a retired Goldman preferred ticker still resolves. With the fund file merged into the same index, `IA` resolves to whichever file was loaded last.
- **Handling options:**
  - Use only `company_tickers.json` or `company_tickers_exchange.json`; both hold the same 10,400 (CIK, ticker) pairs. Suggested default: either current file, without the fund file, since the brief covers companies.
  - Pin the six CIKs in config and use the ticker file only to map tickers to them (open question 9). That gives up SEC's coverage for stability.
- **Test fixture:** `METAM` → `1326801` in `company_tickers.json`; the same lookup in `ticker.txt` finds nothing.
- **Source and status:** Q5, Q7; D2, D4, R1, R6, R7, R8. Verified (data).

### K8. The accession-number prefix is the submitter, not the company

- **What:** This is the user's example, from Q4 (detail in Q15). The first 10 digits are the CIK of whoever submitted the filing. That's often a filing agent, sometimes SEC itself, and in some rows not a real CIK at all.
- **Real example:** Apple `recent[8]`: `accessionNumber` is `"0001140361-26-042798"` (Apple's 8-K). `sec/api/submissions/CIK0001140361.json` → `.name` is `"EDGARFILINGS LTD"` and `.entityType` is `"other"`. Apple `recent[219]`: `"0000000000-24-005673"`, form `"UPLOAD"`. Only 885 of Goldman's 95,076 accession numbers start with Goldman's own CIK, and 2,236 of Netflix's 6,212 with Netflix's. 168 start with `0000000000`, and 199 with `9999999997` or `9999999995`.
- **If ignored:** Taking the company or the archive folder from the prefix gives the wrong company, and the document link 404s. `…/data/1140361/000114036126042798/ef20085077_8k.htm` → `sec/archives/apple-8k-0001140361-26-042798/primary-doc-under-agent-cik.headers.txt` shows `HTTP/2 404`.
- **Handling options:**
  - Take the company's CIK from the list the filing came from, not from the accession number. Suggested default.
  - Treat the accession number as an opaque ID that's only checked for format (`^\d{10}-\d{2}-\d{6}$`; all 113,738 match).
- **Test fixture:** Apple `recent[8]`: the link should use `320193`, not `1140361`. Apple `recent[219]`: prefix `0000000000`.
- **Source and status:** Q4, Q15; D2, D4, R3, R15, R24, F2. Verified (docs + data).

### K9. Accession numbers appear with and without dashes

- **What:** The JSON and the headers use the 20-character form with dashes. Archive folder names use the 18-digit form without them. Users may paste either.
- **Real example:** Apple `recent[13]`: `accessionNumber` is `"0000320193-26-000026"`. `sec/archives/apple-10k-0000320193-26-000026/index.json` → `.directory.name` is `"/Archives/edgar/data/320193/000032019326000026"`.
- **If ignored:** A lookup keyed by the dashed form returns 404 for `000032019326000026`. A link with the dashed form in the folder position probably gets an archive 404 (inferred; not fetched).
- **Handling options:**
  - Accept both forms: strip the dashes, check for 18 digits, then put the dashes back for the canonical key. Suggested default. All 113,734 distinct numbers stay distinct without dashes (verified).
    ```ts
    function canonicalAccession(input: string): string {
      const d = input.replace(/-/g, "");
      if (!/^\d{18}$/.test(d)) throw new BadRequestException("accession number");
      return `${d.slice(0, 10)}-${d.slice(10, 12)}-${d.slice(12)}`;
    }
    ```
  - Accept only the dashed form. Simpler (open question 15).
- **Test fixture:** `000032019326000026` and `0000320193-26-000026` → the same filing.
- **Source and status:** Q4, Q15; D4, R3, R15, F1. Verified (docs + data).

### K10. The `YY` in an accession number isn't always the filing year

- **What:** `YY` is the year the number was assigned, close to acceptance. In 55 filings it differs from the year of `filingDate`. Most are late-December submissions after 5:30 p.m. that are dated in January; the rest are SEC records dated years before their acceptance.
- **Real example:** `sec/api/submissions/CIK0000886982-submissions-010.json`, index 1047: `accessionNumber` `"0000950170-23-073952"`, `filingDate` `"2024-01-02"`, `acceptanceDateTime` `"2023-12-30T00:54:17.000Z"`. `sec/api/submissions/CIK0000886982-submissions-037.json`, index 552: `"9999999997-18-008241"`, `filingDate` `"2011-02-23"`.
- **If ignored:** Choosing pages or storage partitions by the accession year misses these filings, and a "filed in year X" filter derived from the number is wrong for them.
- **Handling options:** Use `filingDate` for everything date-related and treat `YY` as opaque. Suggested default. One case is still unexplained: `0000950170-24-141703`, accepted on 2025-01-02 (open question 16).
- **Test fixture:** the two rows above.
- **Source and status:** Q15; D4, R3, R15. Verified (data). Why `0000950170-24-141703` has `YY` = 24: not known.

## The shape of SEC's responses

### K11. Filings come as column arrays

- **What:** This is the user's example. `filings.recent` is still JSON, but column-oriented: one array per field, where index `i` in every array is the same filing. Sorting or filtering one array on its own breaks the link between a filing's fields.
- **Real example:** Apple: `.filings.recent.accessionNumber[0]` is `"0001950047-26-011560"`, `.filingDate[0]` is `"2026-11-27"`, `.form[0]` is `"144"` and `.reportDate[0]` is `""`. Each of the 16 arrays has 1,008 entries.
- **If ignored:** `recent.filingDate.sort()` reorders the dates but not the accession numbers, so filing *i* gets another filing's date. To find the newest filing you can't sort one column; you have to reorder all columns together or pivot first.
- **Handling options:**
  - Pivot to one object per filing right after parsing, then sort and filter objects. Suggested default: the easiest to reason about. It costs one object per row (95,076 for Goldman).
    ```ts
    const n = cols.accessionNumber.length;
    if (Object.values(cols).some((a) => a.length !== n)) throw new Error("ragged columns");
    const rows = Array.from({ length: n }, (_, i) => ({
      accessionNumber: cols.accessionNumber[i],
      filingDate: cols.filingDate[i],
      form: cols.form[i],
      // …the other columns
    }));
    ```
  - Keep the columns and sort an array of row positions, reading every field through it. Uses less memory, but it's easier to get wrong.
  - Either way, check that all columns have the same length. That held for `recent` and all 48 pages, but SEC doesn't promise it.
- **Test fixture:** Apple `recent` rows 0–1. After any sort, `0001140361-26-045775` still has `form` `"4"` and `filingDate` `"2026-11-25"`.
- **Source and status:** Q2, Q10; D1, R3, R15. Verified (docs + data).

### K12. Older pages have the columns at the top level, with no company wrapper

- **What:** An older page, `CIK##########-submissions-NNN.json`, holds the 16 column arrays as top-level keys. It has no `cik`, no `name` and no `filings.recent`.
- **Real example:** `sec/api/submissions/CIK0000320193-submissions-001.json` → `keys` is `["acceptanceDateTime","accessionNumber","act","core_type","fileNumber","filingDate","filmNumber","form","isInlineXBRL","isXBRL","isXBRLNumeric","items","primaryDocDescription","primaryDocument","reportDate","size"]`. That's the same list as `.filings.recent | keys` in `CIK0000320193.json`.
- **If ignored:** Running the main-file parser on a page crashes on `page.filings.recent` (`Cannot read properties of undefined`), or a schema validator rejects every page.
- **Handling options:** Write one column parser that takes the column object. Call it with `main.filings.recent` for the main file and with the whole page for an older page, and take the company's CIK from the main file. Suggested default.
- **Test fixture:** `CIK0000320193-submissions-001.json` → 1,278 rows, equal to `.filings.files[0].filingCount` in the main file.
- **Source and status:** Q2, Q10; R4, R15. Verified (data), all 48 pages.

### K13. The two ticker files have different shapes, and neither is a list

- **What:** `company_tickers.json` is an object keyed by position strings `"0"` to `"10399"`. `company_tickers_exchange.json` is a table: `fields` names the columns and `data` holds the rows, with `fields` after `data` in the file.
- **Real example:** `sec/api/company_tickers.json` starts `{"0":{"cik_str":320193,"ticker":"AAPL","title":"Apple Inc."},"1":{"cik_str":789019,…`. `sec/api/company_tickers_exchange.json` starts `{"data":[[320193,"Apple Inc.","AAPL","Nasdaq"],…` and ends `…],"fields":["cik","name","ticker","exchange"]}`.
- **If ignored:** `tickers.map(…)` or `tickers[0]` fails on the object. Reading the exchange file by fixed column positions breaks without an error if SEC ever reorders `fields`. A streaming parser that expects `fields` first sees the data before it.
- **Handling options:**
  - Use `Object.values(json)` for the first file. For the second, read each row through `fields` by name. Suggested default: go by `fields`, since it's the only description of the columns SEC provides.
  - Check the expected field names at load time and fail loudly if they change (inferred safeguard; SEC publishes no schema).
- **Test fixture:** both saved files: 10,400 rows each, with the same (CIK, ticker) pairs.
- **Source and status:** Q3, Q5; D2, D4, R1, R2. Verified (data); no published schema.

### K14. The same field has different types in different places

- **What:** For the same concept, sources switch between numbers, strings and lists.
- **Real example:**
  - Size: Apple `recent[13]`: `size` is `10902198` (a number). In `sec/archives/apple-10k-0000320193-26-000026/index.json`, the item for `aapl-20260926.htm` has `"size":"1650003"` (a string), and generated files have `"size":""`.
  - Sequence: `sec/api/efts/q-0001140361-26-042798.json` has `"sequence":1` for the 8-K and `"sequence":"2"` for an exhibit.
  - 8-K items: Apple `recent[8]`: `items` is `"8.01,9.01"`. The header `sec/archives/apple-8k-0001140361-26-042798/header.hdr.sgml` has `<ITEMS>8.01` and `<ITEMS>9.01` on separate lines.
  - The CIK: see K2.
- **If ignored:** Arithmetic on `"1650003"` concatenates strings. `sequence === 1` misses the string values. Splitting items on the wrong delimiter yields a single item.
- **Handling options:** Convert types at the parsing boundary with one schema per source (zod, class-validator). Suggested default: define our own response types and convert SEC's data into them, so SEC's types don't leak into the API. Note that the submissions `size` is the whole filing (10.9 MB for this 10-K), not the primary document (1.65 MB in `index.json`); checked for one filing.
- **Test fixture:** the three examples above.
- **Source and status:** Q2, Q14; R3, R21, F1, F2. Verified (data).

### K15. No JSON document describes a single filing

- **What:** A filing's `index.json` lists its files and nothing else: no form, no dates, no parties, and no mark on the primary document. The only JSON with a filing's metadata is the company's submissions row.
- **Real example:** `sec/archives/apple-10k-0000320193-26-000026/index.json` → `.directory` has only `name`, `parent-dir` and `item`, and each item only `last-modified`, `name`, `type` and `size`, e.g. `{"last-modified":"2026-11-03 08:05:15","name":"aapl-20260926.htm","type":"text.gif","size":"1650003"}`.
- **If ignored:** A by-accession endpoint built on `index.json` can't return the form type, the dates or the primary document. Guessing "the largest `.htm` file" can pick an exhibit (inferred).
- **Handling options:**
  - Serve the filing from an index built from the six companies' submissions rows, the same data the list endpoint uses. Suggested default: no extra SEC request per lookup, and all five fields the brief asks for.
  - Fetch `.hdr.sgml` or `-index.html` per filing if parties and roles are needed. That's SGML or HTML to parse, and one request per filing (open question 14).
  - EDGAR full-text search (efts) answers from the accession number alone, but it's undocumented (R21; open question 6).
- **Test fixture:** `0000320193-26-000026` (Apple `recent[13]`) should give form `10-K`, report date `2026-09-26` and primary document `aapl-20260926.htm`.
- **Source and status:** Q14; D1, D4, R3, R21, F1, F10. Verified (docs + data).

## Dates and times

### K16. Date and time fields come in many formats and time zones

- **What:** This is the user's example. The submissions JSON alone uses three formats, and headers, index files and HTTP headers add more. `acceptanceDateTime` in the JSON is UTC. Header and directory-listing times are US Eastern local time with no offset, and they follow daylight saving time, although SEC's FAQ calls the header time "EST".
- **Real example:**

  | File (under `sec/`) | Field | Verbatim value | Format |
  |---|---|---|---|
  | `api/submissions/CIK0000320193.json` | `.filings.recent.filingDate[8]` | `"2026-11-09"` | `YYYY-MM-DD`, an Eastern business date |
  | same | `.filings.recent.acceptanceDateTime[8]` | `"2026-11-09T21:30:40.000Z"` | ISO 8601, UTC, milliseconds |
  | same | `.formerNames[0].from` | `"2007-01-10T00:00:00.000Z"` | ISO 8601, midnight UTC |
  | `api/submissions/CIK0001326801.json` | `.formerNames[0].from` | `"2005-05-06T04:00:00.000Z"` | ISO 8601, midnight Eastern written as UTC |
  | `api/submissions/CIK0000320193.json` | `.filings.files[0].filingFrom` | `"1994-01-26"` | `YYYY-MM-DD` |
  | `archives/apple-8k-0001140361-26-042798/header.hdr.sgml` | `ACCEPTANCE-DATETIME` | `20261109163040` | `YYYYMMDDHHMMSS`, Eastern, no offset (UTC−5 here) |
  | same | `FILING-DATE`, `PERIOD` | `20261109`, `20261105` | `YYYYMMDD` |
  | `archives/apple-13ga-0000102909-26-000630/header.hdr.sgml` | `ACCEPTANCE-DATETIME` | `20260326154319` (the JSON has `"2026-03-26T19:43:19.000Z"`) | Eastern daylight time, UTC−4 |
  | `archives/apple-10k-0000320193-26-000026/index.json` | `item[]."last-modified"` | `"2026-11-03 08:05:15"` | Eastern, no offset |
  | `upstream/daily-index-2026-QTR4-index.json` | `item[0]."last-modified"` | `"10/01/2026 10:02:20 PM"` | `MM/DD/YYYY hh:mm:ss AM/PM`, Eastern |
  | `api/daily-index/master.20261127.idx` | `Date Filed` column | `20261127` | `YYYYMMDD` |
  | `api/browse-edgar/ticker-AAPL.atom.xml` | `<updated>` | `2026-11-27T13:06:41-05:00` | ISO 8601 with an Eastern offset |
  | `api/company_tickers.headers.txt` | `last-modified` | `Mon, 23 Nov 2026 15:08:08 GMT` | HTTP date |

- **If ignored:** Reading header times as UTC puts them 4–5 hours off. A fixed UTC−5 is an hour off from March to November. `new Date("2026-11-09")` is UTC midnight, which prints as 8 November in US time zones (standard JavaScript behaviour; inferred, not tested here).
- **Handling options:**
  - Keep `filingDate` and `reportDate` as `YYYY-MM-DD` strings all the way through; they compare correctly as strings. Suggested default.
  - Return `acceptanceDateTime` as SEC sends it (already UTC ISO 8601), or convert it with the IANA zone `America/New_York` if Eastern time is wanted.
  - Parse header and listing times with `America/New_York` rather than a fixed offset.
  - For `formerNames` dates, take the first 10 characters. Converting `"2007-01-10T00:00:00.000Z"` to Eastern time gives 9 January (checked by arithmetic).
- **Test fixture:** header `20260326154319` ↔ JSON `2026-03-26T19:43:19.000Z` (daylight time), and header `20261109163040` ↔ `2026-11-09T21:30:40.000Z` (standard time).
- **Source and status:** Q9, Q13, Q20; D2, R3, R9, R16, R44, F1, F2, F4. Verified (docs + data).

### K17. `filingDate` isn't the day of acceptance, in either direction

- **What:** `filingDate` is EDGAR's official date, counted in US Eastern business days. A submission accepted after 5:30 p.m. ET gets the next business day (for Forms 3, 4 and 5 the cut-off is 10 p.m.). Some SEC-generated records are dated before their acceptance.
- **Real example:** Apple `recent` index 530 and 531:
  - `"0000320193-20-000052"`, form `"10-Q"`, `filingDate` `"2020-05-01"`, `acceptanceDateTime` `"2020-04-30T22:03:10.000Z"` (18:03 ET, after the 5:30 p.m. cut-off);
  - `"0000320193-20-000054"`, form `"4"`, `filingDate` `"2020-04-30"`, `acceptanceDateTime` `"2020-05-01T01:30:05.000Z"` (21:30 ET, before the Form 4 cut-off).
  - Dated earlier: `sec/api/submissions/CIK0000886982-submissions-037.json`, index 552: `filingDate` `"2011-02-23"`, `acceptanceDateTime` `"2018-09-28T19:46:17.000Z"`.
- **If ignored:** Taking the filing date from the UTC date of `acceptanceDateTime` is wrong for 12,899 of 113,738 filings, and for the pair above it's wrong in opposite directions. A date-range filter on acceptance time includes or drops filings at the edges of the range.
- **Handling options:**
  - Use SEC's `filingDate` as it is, for display and for the date-range filter. Suggested default (open question 5).
  - If needed, expose `acceptanceDateTime` separately as "accepted at", and document that it can fall on a different day.
- **Test fixture:** Apple rows 530 and 531. A filter `filedTo=2020-04-30` should include `…-000054` and exclude `…-000052`.
- **Source and status:** Q13; D2, D4, R3, R15. Verified (docs + data): 13,886 filings are dated after their Eastern acceptance day (13,880 of them accepted at or after 17:30 ET), and 188 before it.

### K18. `acceptanceDateTime` is a midnight placeholder for 1994–2002 filings

- **What:** 1,212 filings dated from 1994-01-26 to 2002-04-26 have an acceptance time of exactly midnight Eastern, which isn't a real time.
- **Real example:** `sec/api/submissions/CIK0000320193-submissions-001.json`, index 1237 (Apple's 1996 10-K, `"0000320193-96-000023"`): `acceptanceDateTime` is `"1996-12-19T05:00:00.000Z"`.
- **If ignored:** Responses show "accepted at 00:00" as if it were exact, and sorting by acceptance time within those days means nothing (K31).
- **Handling options:**
  - Return it as SEC sends it and document the placeholder. Simplest.
  - Return `null` when the Eastern time is 00:00:00 and the year is before 2003. More honest, but it's our own heuristic (inferred).
  - Leave `acceptanceDateTime` out of the public response (open question 5).
- **Test fixture:** the row above, plus rows 1276–1277 of the same page (both `"1994-01-26T05:00:00.000Z"`).
- **Source and status:** Q13; R3, R15. Verified (data).

### K19. `reportDate` isn't always the end of a reporting period

- **What:** For a 10-K or 10-Q it's the period end. For an 8-K or a Form 4 it looks like the event or transaction date. For proxy statements it falls after the filing date, and for some SEC records years before it.
- **Real example:** Apple `recent[94]`: `"0001308179-26-000008"`, form `"DEF 14A"`, `filingDate` `"2026-01-08"`, `reportDate` `"2026-02-24"`. `sec/api/submissions/CIK0000886982-submissions-037.json`, index 552: form `"13FCONP"`, `reportDate` `"2008-09-30"`, `filingDate` `"2011-02-23"`.
- **If ignored:** Labelling the field "period end" is wrong for proxies. A validation rule `reportDate <= filingDate` rejects 147 real rows (126 `DEF 14A` and 21 `PRE 14A`).
- **Handling options:** Pass it through under a neutral name (`reportDate`, documented as SEC's "period of report") without interpreting it. Suggested default (open question 12).
- **Test fixture:** Apple `recent[94]`.
- **Source and status:** Q13; D2, R3, R15, F2, F3. Verified (data); the meaning beyond 10-K and 10-Q: Assumption.

## Empty and missing values

### K20. `reportDate` is an empty string, not `null`, for most filings

- **What:** 95,014 of 113,738 filings (83.5%) have `reportDate: ""`. In the snapshot it's empty for every `424B2`, `144`, `S-8`, `FWP` and Schedule 13G, and set for every `10-K`, `10-Q`, `8-K` and Form 3, 4 or 5.
- **Real example:** Apple `recent[0]` (a Form 144): `reportDate` is `""`. Goldman `recent[0]` (a 424B2): `reportDate` is `""`.
- **If ignored:** The API returns `"reportDate": ""`, which clients can't parse as a date. `new Date("")` is `Invalid Date`, and calling `toISOString()` on it throws (standard JavaScript; inferred). A `reportDate` range filter quietly drops 84% of rows.
- **Handling options:** Map `""` to `null` at the parsing boundary (suggested default, and the findings suggest it too), or leave the field out. Either way, document which forms have it.
- **Test fixture:** Apple `recent[0]` → `null`; Apple `recent[13]` (10-K) → `"2026-09-26"`.
- **Source and status:** Q2, Q13; R3, R15. Verified (data).

### K21. "Missing" is written as `""`, `null` or `[]`, depending on the field

- **What:** Empty values use a different marker per field and per file, and one field changed over time.
- **Real example:**
  - `""`: Apple `.website` is `""`; Apple `recent[1]`: `act` is `""`; Apple `recent[8]`: `primaryDocDescription` is `""`. Across the history: `act` is empty in 18,773 rows, `fileNumber` in 17,240, `filmNumber` in 17,250 and `items` in 112,156.
  - `null`: Apple `.lei` and `.addresses.mailing.street2` are `null`. Apple `recent[72]`: `isXBRLNumeric` is `null`, but Apple `recent[0]` has `0`. `sec/api/company_tickers_exchange.json` has `[1834261,"Core Specialty Insurance Holdings, Inc.","CORE",null]` (157 rows have a `null` exchange). `sec/api/submissions/CIK0000320193-submissions-001.json` → `.core_type[1274]` is `null`, the only such row.
  - `[]`: `sec/api/submissions/CIK0001288776.json` (Google Inc.) → `.tickers` is `[]`. `sec/api/submissions/CIK0001652044.json` → `.formerNames` is `[]`.
- **If ignored:** `exchange.toUpperCase()` crashes on `null`. `isXBRLNumeric ? … : …` treats `null` and `0` the same. A mix of `""` and `null` leaks into our responses.
- **Handling options:** One normaliser per field that turns `""` and `null` into `null` (or drops the key) and keeps `[]` as an empty list. Suggested default: normalise every optional string, not only `reportDate`, so clients see one convention. Note that `isXBRLNumeric` is `null` in 10,371 of the 21,732 `recent` rows too, mostly filings before April 2026. So `null` there means "not recorded", not "old page" (see Discrepancies).
- **Test fixture:** the CORE row; Apple `recent[72]` compared with `recent[0]`; Apple page 001 row 1274.
- **Source and status:** Q2, Q5, Q10; R2, R3, R12, R15. Verified (data).

## Building document links

### K22. `primaryDocument` is a file name; the link has to be built

- **What:** The JSON gives only a relative file name. The link combines a CIK, the accession number without dashes and that file name, on another host (`www.sec.gov`) than the API (`data.sec.gov`).
- **Real example:** Apple `recent[13]`: `primaryDocument` is `"aapl-20260926.htm"`. `sec/sources.tsv` lists `https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/aapl-20260926.htm` with status `200`, and `sec/archives/apple-10k-0000320193-26-000026/primary-doc.headers.txt` shows `HTTP/2 200`.
- **If ignored:** Returning `primaryDocument` as the link gives clients a relative path. Building it on `data.sec.gov` or with the dashed accession number most likely gives a 404 (inferred; not fetched).
- **Handling options:**
  ```ts
  const documentUrl = (cik: number, accession: string, doc: string) =>
    `https://www.sec.gov/Archives/edgar/data/${cik}/${accession.replace(/-/g, "")}/${doc}`;
  ```
  Suggested default: build it in one function shared by the list and by-accession endpoints, with the unpadded CIK (K23 says why).
- **Test fixture:** Apple `recent[13]` → the URL above.
- **Source and status:** Q2, Q14; D4, R3, F1. Verified (docs + data).

### K23. The CIK in an archive path must be a party's CIK, and wrong CIKs can still return 200

- **What:** A filing's documents are stored under each party's CIK. Under any other CIK the stored files return 404, yet the generated `index.json` and `-index.html` return 200 with the wrong CIK in their paths. A padded CIK works only through a 301 redirect.
- **Real example:**
  - `sec/archives/apple-8k-0001140361-26-042798/primary-doc-under-agent-cik.headers.txt` (URL `…/data/1140361/000114036126042798/ef20085077_8k.htm`): `HTTP/2 404`, `content-type: application/xml`.
  - `sec/archives/apple-8k-0001140361-26-042798/index-under-unrelated-cik-1326801.json`: status 200, and `.directory.name` is `"/Archives/edgar/data/1326801/000114036126042798"`, Meta's CIK on Apple's filing.
  - `sec/archives/apple-10k-0000320193-26-000026/primary-doc-padded-cik.headers.txt`: `HTTP/2 301`, then `location: https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/aapl-20260926.htm`, then `HTTP/2 200`.
- **If ignored:** Links built from the accession prefix return 404. A "does this filing belong to company X?" check based on `index.json` says yes for any CIK. A client that doesn't follow redirects gets a 301 for padded links.
- **Handling options:**
  - Build links with the unpadded CIK of the company whose list contained the filing. Suggested default.
  - Don't take a 200 from the archive as proof that a filing belongs to a company; take that from the submissions lists. Every party CIK listed the filing in 12 of 12 cases, across 7 filings; as a general rule, that's an Assumption.
- **Test fixture:** Apple `recent[8]`: CIK `320193` gives a working link; `1140361` gives the saved 404.
- **Source and status:** Q2, Q4, Q14, Q16, Q19; D4, F1, F2, F10, F11, R43. Verified (data).

### K24. `primaryDocument` isn't always a plain HTML file

- **What:** For forms filed as XML, it includes a rendering folder (17,838 rows, e.g. `xslF345X06/`); without the folder you get raw XML. Paper filings have a placeholder name ending `.paper` (177 rows, all with the SEC prefix `9999999997`), and 204 rows point to a PDF.
- **Real example:** Apple `recent[1]`: `primaryDocument` is `"xslF345X06/form4.xml"`. `sec/archives/apple-form4-0001140361-26-045775/primary-doc-xsl.headers.txt` shows `content-type: text/html`, while `primary-doc-raw-xml.headers.txt` (the same file without the folder) shows `content-type: text/xml`. `sec/api/submissions/CIK0000886982-submissions-037.json`, index 552: `primaryDocument` is `"9999999997-18-008241.paper"` and `primaryDocDescription` is `"AUTO-GENERATED PAPER DOCUMENT"`. Apple `recent[219]`: `primaryDocument` is `"filename1.pdf"`.
- **If ignored:** `encodeURIComponent(primaryDocument)` turns the `/` into `%2F`, which probably gives a 404 (inferred; not fetched). Keeping only the file name links to raw XML. A `.paper` link may not open anything useful (not fetched).
- **Handling options:**
  - Append `primaryDocument` as path segments, encoding each segment separately if at all: `doc.split("/").map(encodeURIComponent).join("/")`. Suggested default.
  - For `.paper` rows, link to the `-index.html` page instead, or mark the filing as "paper, no electronic document" (inferred; the `.paper` URL wasn't tested).
- **Test fixture:** Apple `recent[1]` (folder), Goldman page 037 row 552 (`.paper`), Apple `recent[219]` (PDF).
- **Source and status:** Q2; R3, R15, F3. Verified (data); how a `.paper` link behaves: Assumption.

### K25. `primaryDocument` is empty for 661 filings from 1994–2000

- **What:** Old filings have no primary document name. For the one checked, the folder's `index.json` also lists most files with an empty name. The filing index page and the full `.txt` submission do work.
- **Real example:** `sec/api/submissions/CIK0000320193-submissions-001.json`, index 1237 (`"0000320193-96-000023"`, a 10-K): `primaryDocument` is `""`. In `sec/archives/apple-10k-0000320193-96-000023/index.json`, 7 of the 10 items look like `{"name":"","size":"196627"}` (other fields left out). `filing-index.headers.txt` (URL `…/data/320193/0000320193-96-000023-index.html`) shows `HTTP/2 200`, and so does `full-submission.headers.txt` (`…/data/320193/0000320193-96-000023.txt`).
- **If ignored:** The built link ends in `/` (the folder) or in `…/undefined`. Looking in `index.json` for the document finds nothing usable.
- **Handling options:**
  - Fall back to `https://www.sec.gov/Archives/edgar/data/{cik}/{accession}-index.html`. Suggested default: it's a readable page that lists the documents.
  - Fall back to the `.txt` complete submission: one plain-text file with everything in it.
  - Return `null` for the link and let clients decide. Honest, but less useful.
- **Test fixture:** Apple page 001 row 1237.
- **Source and status:** Q2, Q14; D4, R3, R15, F6. Verified (docs + data); 1 filing checked online.

## Completeness and paging of the filing history

### K26. `filings.recent` isn't the full history, and its size varies by company

- **What:** `recent` holds at least a year of filings or the latest 1,000, whichever is more. The rest are on older pages listed in `filings.files`, newest page first. So `recent` is 1,000–1,008 rows for five companies (back to 2015 for Apple) and 16,719 rows, about one year, for Goldman.
- **Real example:** Apple `.filings.files` is `[{"name":"CIK0000320193-submissions-001.json","filingCount":1278,"filingFrom":"1994-01-26","filingTo":"2015-10-05"}]`, and Apple's `recent` ends at `filingDate` `"2015-10-07"`. Goldman's `.filings.files` has 39 entries: page `-001` holds 2025-09-30 to 2025-11-25, and page `-002` ends on 2025-09-28.
- **If ignored:** Apple's 1994–2015 filings are missing, including its 1996 10-K. A date filter for 2010 returns an empty list without any error. Paging logic that assumes `recent` has 1,000 rows is wrong for Goldman.
- **Handling options:**
  - Load `recent` plus every page in `filings.files` and merge them: 48 extra requests for the six. Suggested default, for a complete list (open question 3).
  - Load pages only when a request's date range or offset goes beyond `recent`. Fewer requests, more logic, and page selection can't rely on `filingTo` (K27).
  - Serve `recent` only and document the limit. Cheapest, but incomplete.
- **Test fixture:** Apple: 1,008 + 1,278 = 2,286 rows after merging. The 1996 10-K (page 001, row 1237) appears only after the merge.
- **Source and status:** Q2, Q11; D1, R3, R15. Verified (docs + data).

### K27. `filingTo` in `filings.files` is wrong on 47 of 48 pages

- **What:** `filingCount` and `filingFrom` match the page contents on all 48 pages; `filingTo` matches on only one. It's later than the newest row on 8 pages and earlier on 39.
- **Real example:** `sec/api/submissions/CIK0001018724.json` → `.filings.files[0].filingTo` is `"2020-12-01"`, but `CIK0001018724-submissions-001.json` → `.filingDate[0]` is `"2020-11-27"`. Goldman's `.filings.files[0].filingTo` is `"2025-11-24"`, but its page 001 has 128 rows dated `"2025-11-25"`.
- **If ignored:** Choosing pages by `filingTo` for a date-range request skips Goldman's 128 filings of 2025-11-25.
- **Handling options:** Load all pages (K26), or choose pages by `filingFrom` (right on 48 of 48) plus the next newer page as a margin. Suggested default: don't use `filingTo` to choose pages.
- **Test fixture:** Goldman `files[0]` with the range `2025-11-25` to `2025-11-25` → 128 rows expected from page 001.
- **Source and status:** Q11; R3, R15. Verified (data).

### K28. SEC does no filtering, sorting or paging, and silently ignores query parameters

- **What:** The submissions endpoint returns the whole document every time, and unknown query parameters don't cause an error.
- **Real example:** `sec/api/submissions/query-params-CIK0000320193.json` (URL `…/CIK0000320193.json?form=10-K&dateFrom=2025-01-01&page=2`) is byte-identical to `sec/api/submissions/CIK0000320193.json`: `cmp` finds no difference.
- **If ignored:** Passing the client's `form` or `page` on to SEC looks as if it works (200) but returns unfiltered data.
- **Handling options:** Implement the form filter, date range and pagination in our API, over the merged rows. Suggested default: offset/limit or a cursor over the sorted list. A cursor needs the total order from K31.
- **Test fixture:** the two byte-identical files.
- **Source and status:** Q10; D1, R17. Verified (data).

### K29. Goldman's history is large and growing

- **What:** Goldman has 95,076 filings in 40 files, 15.9 MB uncompressed. Its main file alone is 2.6 MB with 16,719 rows, and it files about 66 times per business day.
- **Real example:** `sources.tsv` lists `sec/api/submissions/CIK0000886982.json` at 2,644,371 bytes, its `.filings.files` has 39 entries, and the 40 Goldman files add up to 15,883,524 bytes. Gzip helps: Netflix's file is 159,846 bytes, while `sec/upstream/headers/netflix-submissions.declared-gzip.json.headers.txt` shows `content-encoding: gzip` and `content-length: 21571`.
- **If ignored:** Fetching and pivoting 40 files per request takes seconds, uses up the rate budget (40 requests are 4 s at 10 per second) and risks 403s. Without `Accept-Encoding: gzip` the transfer is about 7.4 times larger.
- **Handling options:**
  - Cache the merged, sorted history per company and refresh only `recent` (older pages seem to change rarely; Assumption, K45). Suggested default.
  - Load everything at startup and keep it in memory: about 113,738 rows for the six (memory use not measured).
  - Persist it in a small database if the process restarts often (inferred trade-off).
- **Test fixture:** a performance test that merges all 40 saved Goldman files from disk.
- **Source and status:** Q2, Q10, Q11, Q17, Q20; R3, R15, R40. Verified (data).

## Ordering

### K30. The filing order is undocumented, and sorting by acceptance time alone is wrong

- **What:** Rows are ordered by `filingDate` descending, then `acceptanceDateTime` descending, with 0 exceptions in 113,738 rows, but SEC doesn't promise this order. Sorting by `acceptanceDateTime` alone gives a different order, because of K17.
- **Real example:** In Apple's `recent`, index 530 (`"0000320193-20-000052"`, `filingDate` `"2020-05-01"`, accepted `"2020-04-30T22:03:10.000Z"`) comes before index 531 (`"0000320193-20-000054"`, `filingDate` `"2020-04-30"`, accepted `"2020-05-01T01:30:05.000Z"`), although 531 was accepted later.
- **If ignored:** Relying on SEC's order breaks if SEC changes it. Sorting by `acceptanceDateTime` puts the Form 4 above the 10-Q; across the six that gives 7 to 261 out-of-order neighbours per company.
- **Handling options:**
  ```ts
  rows.sort((a, b) =>
    b.filingDate.localeCompare(a.filingDate) ||
    b.acceptanceDateTime.localeCompare(a.acceptanceDateTime) ||
    b.accessionNumber.localeCompare(a.accessionNumber));
  ```
  Suggested default: sort explicitly with this key after merging. In the snapshot it reproduces SEC's order exactly (K31 explains the third key).
- **Test fixture:** Apple `recent` rows 530–531.
- **Source and status:** Q12; D1, D7, R3, R15. Verified (data); not documented.

### K31. Many filings tie on date and acceptance time; a third sort key is needed

- **What:** 1,187 rows fall into 421 groups that share the same `filingDate` and `acceptanceDateTime`. 214 of those groups have real (not placeholder) times, and 39 are in Goldman's `recent`. Within every tie, SEC lists the rows by accession number descending (766 of 766 neighbouring pairs).
- **Real example:** Goldman `recent` index 1623 (`"0001193125-26-426781"`) and 1624 (`"0001193125-26-426780"`) both have `"2026-10-20T20:41:40.000Z"` and `"2026-10-20"`. Apple page 001 rows 1276 (`"0000891618-94-000021"`) and 1277 (`"0000320193-94-000002"`) both have `"1994-01-26T05:00:00.000Z"`.
- **If ignored:** With only two sort keys, tied rows can swap between requests, for example after a re-merge in a different order. Offset pagination then shows a filing twice or skips it.
- **Handling options:** Add `accessionNumber` descending as the last key (the K30 snippet). Suggested default: it's unique within a company and matched SEC's order in all 766 pairs (verified for this snapshot; not documented).
- **Test fixture:** Goldman `recent[1623..1624]`: sorting a shuffled copy must put `…426781` before `…426780`.
- **Source and status:** Q12; R3, R15. Verified (data).

## Form types

### K32. Form types are free text; amendments and variants are separate values

- **What:** `form` is an exact string: 102 distinct values across the six, 23–34 per company in `recent`. Amendments add `/A`, older variants have other names (`10-K405`), and many names contain spaces. Most rows aren't a 10-K, 10-Q or 8-K at all. `core_type` looks similar but isn't the form type.
- **Real example:** `sec/api/submissions/CIK0000320193-submissions-001.json`: index 584 is `"10-K/A"` (`"0001193125-10-012091"`) and index 1156 is `"10-K405"` (`"0000912057-01-544436"`). Apple `recent[94]`: `form` is `"DEF 14A"`. Apple `recent[13]`: `form` is `"10-K"`, but `core_type` is `"XBRL"`. In Goldman's `recent`, 15,468 of the 16,719 rows are `"424B2"`.
- **If ignored:** `?form=10-K` misses `10-K/A` and `10-K405` annual reports. Prefix matching goes the other way and includes amendments nobody asked for. `?form=DEF 14A` arrives as `DEF+14A` or `DEF%2014A` and has to be decoded. Filtering on `core_type` misses 43 of the 131 `10-K` rows. Goldman's unfiltered list is almost all prospectus supplements.
- **Handling options:**
  - Match `form` exactly, ignoring case, with a documented option to include amendments (`includeAmendments=true` matches `X` and `X/A`). Suggested default (open question 1).
  - A small alias table (`10-K` → `10-K`, `10-K/A`, `10-K405`, …). Friendlier, but it's our own taxonomy to maintain.
  - Accept several values (`form=10-K,10-Q`) and split on commas; none of the 102 form types contains a comma (verified).
- **Test fixture:** Apple's full history: an exact `10-K` match gives 31 rows; adding `10-K/A` (2) and `10-K405` (2) gives 35.
- **Source and status:** Q2, Q13; D7, R3, R15. Verified (docs + data).

### K33. Some form names changed, and both spellings appear

- **What:** The beneficial-ownership schedules were renamed around the start of 2025: `SC 13G`, `SC 13G/A` and `SC 13D/A` appear up to 2024-11, then `SCHEDULE 13G`, `SCHEDULE 13G/A` and `SCHEDULE 13D/A` from 2025.
- **Real example:** Apple `recent[253]`: `form` is `"SC 13G/A"` (filed `"2024-02-14"`); Apple `recent[72]`: `form` is `"SCHEDULE 13G/A"` (filed `"2026-03-26"`). Across the six, the last `SC 13G/A` is dated 2024-11-12 and the first `SCHEDULE 13G/A` 2025-02-06.
- **If ignored:** `?form=SCHEDULE 13G/A` finds nothing before 2025, and `?form=SC 13G/A` nothing after.
- **Handling options:** An alias group for the renamed pairs, used only for filtering, while responses keep SEC's original string. Suggested default. Or document the rename and leave it to clients.
- **Test fixture:** Apple `recent[253]` and `recent[72]` should both match the alias filter.
- **Source and status:** Q2; R3, R15. Verified (data); the date of the change is inferred from the data.

## Filings shared by several companies

### K34. One accession number can be in two of the six companies' lists

- **What:** A filing is listed under every CIK its header names as a party. Four accession numbers are listed both under Goldman and under Meta or Netflix.
- **Real example:** `0000769993-12-000343` (a Form 4) is at index 1194 of `sec/api/submissions/CIK0001326801-submissions-002.json` and at index 776 of `sec/api/submissions/CIK0000886982-submissions-036.json`. The other three are `0000769993-12-000341`, `0000769993-06-000242` and `0000769993-05-000151`.
- **If ignored:** A `Map<accession, filing>` filled by looping over the six keeps only the last company. The by-accession endpoint then says the Form 4 belongs only to Goldman, or only to Meta, depending on load order.
- **Handling options:**
  - Key the index by accession number, with a list of companies per entry, and return one filing with `companies: [...]`. Suggested default.
  - Return one result per (company, filing) pair. Closer to SEC's data, but the same filing appears twice (open question 13).
- **Test fixture:** `0000769993-12-000343` → companies `1326801` and `886982`.
- **Source and status:** Q4, Q15, Q16; R15, F12, F13. Verified (data).

### K35. `act`, `fileNumber` and `filmNumber` belong to one company's copy, not to the filing

- **What:** For a shared filing, 13 of the 16 columns match between the two copies. These three come from each company's own block in the header, so they differ.
- **Real example:** For the same Form 4, Meta's copy (`CIK0001326801-submissions-002.json`, index 1194) has `act` `""`, `fileNumber` `""` and `filmNumber` `""`. Goldman's copy (`CIK0000886982-submissions-036.json`, index 776) has `"34"`, `"001-35551"` and `"12853750"`. The header `sec/archives/meta-gs-form4-0000769993-12-000343/header-under-cik-886982.hdr.sgml` has `<FILM-NUMBER>12853749` for Goldman Sachs & Co and `<FILM-NUMBER>12853750` for the Group.
- **If ignored:** Merging the two copies field by field keeps whichever was loaded last, so the by-accession response shows an empty file number or another party's.
- **Handling options:** Leave these three fields out of the filing-level response (suggested default; the brief doesn't ask for them), or nest them per company.
- **Test fixture:** the two rows above.
- **Source and status:** Q14, Q15; R3, R15, F12, F13. Verified (data), 4 filings.

### K36. A company's list includes filings others made about it, and the row doesn't say who filed

- **What:** Insiders' Form 4s and 144s and third-party schedules are in the company's list. The submissions row names no filer and no role; only the header does.
- **Real example:** Apple `recent[1]`: `form` is `"4"` (`"0001140361-26-045775"`). Its header, `sec/archives/apple-form4-0001140361-26-045775/header.hdr.sgml`, has a `<REPORTING-OWNER>` block with `<CIK>0001780525` (an Apple insider) and an `<ISSUER>` block with `<CIK>0000320193`. Apple `recent[72]`: `form` is `"SCHEDULE 13G/A"`; its header `sec/archives/apple-13ga-0000102909-26-000630/header.hdr.sgml` has `<FILED-BY>` with `<CONFORMED-NAME>VANGUARD GROUP INC` and `<CIK>0000102909`.
- **If ignored:** "Apple's filings" is mostly Forms 4 and 144 (599 and 53 of the 1,008 in `recent`), and the API can't tell clients which filings Apple made itself.
- **Handling options:**
  - Return everything SEC lists under the CIK, and document that. Suggested default: it matches SEC, and the form filter covers the rest.
  - Offer a form-based shortcut ("company reports only": 10-K, 10-Q, 8-K and their amendments). Inferred: the form type stands in for who filed, which isn't the same thing.
  - Fetch `.hdr.sgml` per filing to learn the roles. Exact, but one extra request per filing (open questions 2 and 14).
- **Test fixture:** Apple `recent[1]` and `recent[72]`.
- **Source and status:** Q2, Q14, Q16; R3, R22, R25, F3, F4. Verified (data); as a general rule: Assumption.

## Names and company identity over time

### K37. Company names are EDGAR "conformed" names with inconsistent case

- **What:** Some names are in title case with punctuation, others in capitals without it. The ticker files and submissions use the same conformed name.
- **Real example:** `sec/api/company_tickers.json`: `."0".title` is `"Apple Inc."`, `."6".title` is `"Meta Platforms, Inc."`, `."4".title` is `"AMAZON COM INC"` and `."55".title` is `"GOLDMAN SACHS GROUP INC"`.
- **If ignored:** Responses look inconsistent, and sorting or matching by name depends on case.
- **Handling options:** Return SEC's name unchanged (suggested default: it's the official conformed name), or add a display name per company in config, which we'd then maintain. Automatic title case gives results like "Amazon Com Inc" (inferred).
- **Test fixture:** the four rows above.
- **Source and status:** Q1; D2, R1, R3. Verified (docs + data).

### K38. Name history is a field whose dates disagree; headers carry names as of each filing

- **What:** Former names exist only in `formerNames` and in each filing's header. The entries aren't in date order, can overlap, include changes of formatting only, and their dates differ from the header's `DATE-CHANGED`. A header shows names and company data as they were at that filing.
- **Real example:** Apple `.formerNames`, in this order: `{"name":"APPLE INC","from":"2007-01-10T00:00:00.000Z","to":"2019-08-05T00:00:00.000Z"}`, `{"name":"APPLE COMPUTER INC","from":"1994-01-26T00:00:00.000Z","to":"2007-01-04T00:00:00.000Z"}`, `{"name":"APPLE COMPUTER INC/ FA","from":"1997-07-28T00:00:00.000Z","to":"1997-07-28T00:00:00.000Z"}`. The 8-K header `sec/archives/apple-8k-0001140361-26-042798/header.hdr.sgml` has `<FORMER-CONFORMED-NAME>APPLE INC` with `<DATE-CHANGED>20070109`. The 2005 header `sec/archives/netflix-gs-sc13g-0000769993-05-000151/header-under-cik-886982.hdr.sgml` names `GOLDMAN SACHS GROUP INC/`. Apple's `fiscalYearEnd` is `"0925"` in submissions, but the 10-K, 8-K and 13G/A headers have `<FISCAL-YEAR-END>0926`.
- **If ignored:** Treating the array as sorted, non-overlapping ranges gives wrong answers to "what was the name on date X" (1997-07-28 falls in two ranges). Taking company data from a filing's header returns old names and values.
- **Handling options:**
  - Return `formerNames` as SEC gives it, sorted by `to` descending, with dates cut to `YYYY-MM-DD`, and document that the dates are SEC's and approximate. Suggested default.
  - Take the company's current name and other fields from submissions, not from headers, in the by-accession response too.
- **Test fixture:** Apple `.formerNames`: 3 entries, with the overlapping 1997 range.
- **Source and status:** Q9; D1, D4, R3, R9, F2, F13. Verified (docs + data); what `from` and `to` mean exactly: Assumption.

### K39. A reorganization creates a new CIK: Alphabet's history starts in 2015

- **What:** A company keeps its CIK through a rename, but a reorganization creates a new one. Google's filings up to 2015 stay under Google Inc.'s CIK, which has no tickers today.
- **Real example:** `sec/api/submissions/CIK0001652044-submissions-001.json` → `.filingDate | last` is `"2015-10-02"`, Alphabet's oldest filing, and its oldest `10-K` is dated `"2016-02-11"`. `sec/api/submissions/CIK0001288776.json` → `.name` is `"GOOGLE INC."` and `.tickers` is `[]`, and its `recent` includes `10-K` filings dated `"2016-02-11"`, `"2015-02-09"`, `"2014-02-12"` and `"2013-01-29"`.
- **If ignored:** `GET /companies/GOOGL/filings?form=10-K&filedTo=2015-12-31` returns an empty list, which reads as "Alphabet filed nothing".
- **Handling options:** Document that history is per CIK (suggested default), or configure predecessor CIKs per company and merge them, showing each filing's CIK (open question 10).
- **Test fixture:** Alphabet's merged history: oldest `filingDate` `2015-10-02`, and no `10-K` before 2016-02-11.
- **Source and status:** Q1, Q8, Q11; R3, R12, R15. Verified (data).

## Upstream and HTTP behaviour

### K40. A declared User-Agent is required, and enforcement differs by host

- **What:** SEC asks for a User-Agent with a company name and a contact. With no User-Agent, data.sec.gov returned 403. curl's default got 403 on www.sec.gov, and so did a generic name earlier. A tool name with no contact got 200 on data.sec.gov, but that response came from a cache.
- **Real example:** `sec/upstream/headers/netflix-submissions.no-ua.json.headers.txt`: `HTTP/2 403`, `server: AkamaiGHost`. The title of its body is `SEC.gov | Your Request Originates from an Undeclared Automated Tool`. `sec/docs/blocked-403-generic-user-agent.html` is titled `SEC.gov | Request Rate Threshold Exceeded`. `sec/upstream/headers/netflix-submissions.generic-ua.json.headers.txt`: `HTTP/2 200` with `x-amzn-requestid: a4f6fe19-6253-4dab-9276-0f48a97a9e3d`, the same ID as the declared request 11 s earlier (`netflix-submissions.declared-no-gzip.json.headers.txt`).
- **If ignored:** Every SEC call fails with 403 in production, even if a test happened to pass. The 403 is HTML, so JSON parsing crashes as well (K42).
- **Handling options:** Read the User-Agent (a name and a contact, in SEC's format) from config, and refuse to start without it. Suggested default. Set `Accept-Encoding: gzip` in the same place (K29). Don't count on the data.sec.gov 200 for a generic name: it's one cached response.
- **Test fixture:** a unit test that the HTTP client sends the configured, non-empty User-Agent with every request.
- **Source and status:** Q17; D2, D10, R40. Verified (docs + data); why the hosts differ: Assumption (open question 17).

### K41. 10 requests per second across all machines, no rate-limit headers, and transient 5xx

- **What:** SEC allows each user 10 requests per second, however many machines send them. Above that, requests "may be limited for a brief period" (D13), and access returns once the rate has stayed under the limit for 10 minutes. No response carries `Retry-After` or `RateLimit-*` headers, the 403 page doesn't say which rule was broken, and transient 5xx errors happen.
- **Real example:** `sec/upstream/docs/privacy.html` (D13, the Internet Security Policy) has the 10-minute rule. None of the 47 saved `*.headers.txt` files has a `retry-after`, `x-ratelimit` or `ratelimit` header. `sec/archives/netflix-gs-sc13g-0000769993-05-000151/header-under-cik-1065280.hdr.sgml` holds `<head><title>502 Bad Gateway</title></head>`, with status `502` in `sources.tsv`.
- **If ignored:** Loading 40 Goldman pages in parallel, or several API instances at once, goes over the limit. Retrying a 403 keeps the block going, since access returns only after 10 quiet minutes. A single 502 fails a whole list request.
- **Handling options:**
  - One shared throttle for all SEC calls, such as a token bucket at about 5 per second for headroom (inferred). With several instances, a shared limiter or a single process that does the fetching.
  - Retry 5xx and network errors a few times with backoff, and treat a 403 as "stop and alert" rather than "retry soon". Suggested default (open question 23).
  - Serve from cache when SEC fails, marked as stale (inferred).
- **Test fixture:** a client test that returns the saved 502 body once, then a 200: expect one retry, then success.
- **Source and status:** Q18, Access rules; D2, D3, D10, D13, F13. Verified (docs); what a rate-limited response looks like: Assumption, deliberately not tested (open question 18).

### K42. SEC's error responses aren't JSON, and a 200 doesn't mean "company"

- **What:** data.sec.gov returns a 404 with an XML storage error, even for `.json` URLs and malformed CIKs. The archives return XML or HTML 404s; a missing filing index gets "Not Available Yet" even for a number that will never exist, and that page may be cached for 5 minutes. Other www.sec.gov paths return a 53 KB HTML page. A CIK that isn't a company returns a normal 200.
- **Real example:** `sec/upstream/errors/data-submissions-CIK9999999999.json`: `<Error><Code>NoSuchKey</Code><Message>The specified key does not exist.</Message><Key>submissions/CIK9999999999.json</Key>…`, and its `.headers.txt` has `content-type: application/xml`. `sec/upstream/errors/archive-made-up-accession-index.json` says "Directory listing is Not Available Yet", and its headers have `surrogate-control: max-age=300, stale-while-revalidate=120`. `sec/upstream/errors/data-submissions-CIK0001140361-filer-agent.json` is a 200 with `"entityType"` `"other"` and `"tickers"` `[]`.
- **If ignored:** `await res.json()` throws on every 404 and turns "not found" into a 500. A filing accepted moments earlier can keep returning 404 for a few minutes. A CIK lookup accepts a filing agent or a person as a company.
- **Handling options:**
  - Branch on the status code before parsing, parse JSON only for a 200 with `application/json`, and map SEC's 404 to our own JSON 404. Suggested default.
  - Where a company is expected, check `entityType === "operating"`. All six have it; as a rule, that's inferred.
  - Pin the six CIKs, so requests for unknown CIKs can't happen (open question 9).
- **Test fixture:** the saved XML and HTML 404 bodies as stubbed responses; `data-submissions-CIK0001140361-filer-agent.json` for the `entityType` check.
- **Source and status:** Q8, Q19; R13, R42, R43. Verified (data); how long the edge keeps a 404: Assumption (open question 21).

## Data freshness

### K43. The submissions JSON changes all day and can't be fetched conditionally

- **What:** Submissions update in real time; SEC says typically under a second after a filing is published. Goldman's file changes every few minutes on business days. The response has no `ETag`, `Last-Modified` or `Cache-Control`, and `If-Modified-Since` is ignored, so every refresh downloads the whole file. Responses go through an edge cache, so "real time" means "within seconds".
- **Real example:** `sec/upstream/conditional/netflix-submissions.if-modified-since.json.headers.txt`: `HTTP/2 200`, with no `last-modified` or `etag` line, and the body is byte-identical to `sec/api/submissions/CIK0001065280.json`. From R3 and R15 I recomputed the last 365 days: Goldman had 16,635 filings on 248 business days, with a median gap of 3.1 minutes between filings on the same day.
- **If ignored:** A cache that relies on `Last-Modified` never refreshes, because the header isn't there. A long TTL shows stale lists. Refreshing all six every few seconds wastes the rate budget.
- **Handling options:**
  - Refresh each company's `recent` on a timer (say every 1–5 minutes; inferred), and detect changes by comparing the newest accession number. Suggested default.
  - Use different intervals per company: often for Goldman, rarely for the others.
  - Whether filings accepted after 5:30 p.m. ET appear at once or the next business day isn't known (open question 20).
- **Test fixture:** two identical copies of Netflix's file → "no change", detected without pivoting again.
- **Source and status:** Q20; D1, R3, R15, R40, R41. Verified (docs + data); how long the edge cache keeps a response: Assumption (open question 21).

### K44. Ticker files change "periodically", with no schedule and no accuracy guarantee

- **What:** SEC updates the ticker files with no published schedule, and doesn't guarantee their accuracy or scope. Unlike submissions, they support `If-Modified-Since` (304).
- **Real example:** `sec/upstream/conditional/company_tickers.if-modified-since.json.headers.txt`: `HTTP/2 304`, `last-modified: Mon, 23 Nov 2026 15:08:08 GMT`. `sec/api/company_tickers.headers.txt` has `cache-control: max-age=60`. In `sec/docs/accessing-edgar-data.html`, SEC says it updates these files periodically but doesn't guarantee their accuracy or scope.
- **If ignored:** Loading the map once at deploy keeps retired tickers for months (K6). Downloading 796 KB on every request wastes time and rate budget.
- **Handling options:** Refresh on a timer (hourly or daily; inferred) with `If-Modified-Since`, and keep the last good copy if a refresh fails or looks wrong, e.g. when one of the six is missing. Suggested default. Or pin the six companies' tickers in config (open questions 9 and 19).
- **Test fixture:** a refresh test with the saved 304 headers and empty body → the old map is kept.
- **Source and status:** Q5, Q20; D2, D4, R8, R41. Verified (docs + data); how often they change: 1 observation.

### K45. Filings can be corrected or deleted after acceptance

- **What:** SEC staff can remove or correct a filing after acceptance, e.g. when it was filed for the wrong filer or is a duplicate. The header has a `DATE-OF-FILING-DATE-CHANGE` field, but the submissions row has no "last changed" field. Whether older pages change later wasn't tested.
- **Real example:** the section "Post-acceptance corrections and deletions" in `sec/docs/accessing-edgar-data.html`. `sec/archives/apple-8k-0001140361-26-042798/header.hdr.sgml` has `<DATE-OF-FILING-DATE-CHANGE>20261109`. Archive files can be rewritten years later: `sec/archives/apple-10k-0000320193-96-000023/full-submission.headers.txt` shows `last-modified: Thu, 19 Oct 2017 14:50:44 GMT` for a 1996 filing.
- **If ignored:** A cache that only ever appends rows keeps deleted filings and outdated dates, and a stored link can start returning 404.
- **Handling options:** Rebuild the full history now and then (nightly or weekly, say; inferred) instead of only appending, and treat older pages as cacheable but not permanent. Suggested default (open questions 11 and 20).
- **Test fixture:** a merge test where a refreshed `recent` no longer has an accession number seen before → it disappears from our list.
- **Source and status:** Q11, Q20; D2, D4, F2, F6. Verified (docs); not observed in the data.

---

## Decisions still open

These link the open questions in the findings file to the quirks they affect. They're framed here, not decided.

| Open question (findings) | Decision to make | Quirks |
|---|---|---|
| 1 | Does a `10-K` filter also match `10-K/A` (and `10-K405`)? | K32, K33 |
| 2 | Does "a company's filings" include insiders' and third parties' filings about it? | K36, K34, K8 |
| 3 | Load all older pages, only some, or none? | K26, K27, K29, K43 |
| 4 | Does a preferred-share ticker (`GOOGM`, `METAM`, `GS-PA`) find the company, and does the response say which security matched? | K5, K4 |
| 5 | Date-range filter on `filingDate` or `reportDate`; expose `acceptanceDateTime` or not | K17, K18, K19, K20 |
| 6 | An accession number that exists on EDGAR but not in the six lists: 404, or ask SEC through undocumented routes? | K15, K23, K42 |
| 7 | Retired tickers such as `FB`: 404, or our own alias table? | K6 |
| 8 | Accept other share-class spellings (`BRK.B`, `GS PrA`)? | K4, K3 |
| 9 | How often to refresh the ticker map, and whether to pin the six CIKs | K7, K44, K6, K42 |
| 10 | Include Google Inc.'s pre-2015 filings under Alphabet? | K39 |
| 11 | How to pick up new filings and post-acceptance corrections | K43, K45, K26 |
| 12 | How to present `reportDate` when it isn't a period end | K19, K20 |
| 13 | A shared accession number: one filing listing both companies, or one result per company? | K34, K35 |
| 14 | Include parties and roles, at one header request per filing? | K36, K15 |
| 15 | Accept the 18-digit accession number without dashes? | K9 |
| 16 | The unexplained `YY` of `0000950170-24-141703` and the 502 on Netflix's header copy | K10, K41 |
| 17 | Why a generic tool name works on data.sec.gov but not on www.sec.gov | K40 |
| 18 | What a rate-limited response looks like | K41 |
| 19 | How often the ticker files change | K44 |
| 20 | Do older pages change, and when do after-hours filings appear? | K43, K45, K17 |
| 21 | How long the edge caches responses, including 404s for just-accepted filings | K42, K43 |
| 22 | Bulk ZIP timing (23:15 ET, not 3 a.m.) | none of the 45 (the bulk files aren't used here) |
| 23 | How to retry transient 5xx within 10 requests per second | K41, K29 |

## Discrepancies found while checking

The findings file wasn't changed. These are the points where the saved data says something different or more specific.

1. **`isXBRLNumeric` isn't `0`/`1` in all recent rows.** Q10 says it "is `null` in older rows and `0`/`1` in recent ones", and the Q10 excerpt comment says "recent rows use 0 or 1". In the six `filings.recent` sections, 10,371 of 21,732 rows are `null`, e.g. Apple `recent[72]` (`"SCHEDULE 13G/A"`, 2026-03-26). Non-null values appear mostly from about April 2026, and for Netflix from 2024-07-31. All 92,006 rows on older pages are `null`.
2. **A padded CIK in an archive path works only through a redirect.** Q2 and the Q8 table say "unpadded or padded both work". `sec/archives/apple-10k-0000320193-26-000026/primary-doc-padded-cik.headers.txt` shows `HTTP/2 301` with a `location` on the unpadded path before the `HTTP/2 200`.
3. **The 1996 10-K's `index.json` has blank file names.** Q14 says it "still returns a folder `index.json` (200, 10 items)". 7 of the 10 items in `sec/archives/apple-10k-0000320193-96-000023/index.json` have `"name":""`, so the listing can't be used to find that filing's documents.
4. **The generic-User-Agent 200 on data.sec.gov was a cache hit.** Q17 and the Access rules say a generic tool name "was accepted by data.sec.gov". Its response has the same `x-amzn-requestid` (`a4f6fe19-6253-4dab-9276-0f48a97a9e3d`) as the declared request 11 s earlier (`sec/upstream/headers/netflix-submissions.declared-no-gzip.json.headers.txt`). Q20 mentions this pair as evidence of the edge cache, but Q17 doesn't connect the two. It shows the edge let the request through; it doesn't show what the origin would do.
5. **Key order in the exchange file (cosmetic).** The Q5 excerpt of `company_tickers_exchange.json` shows `fields` before `data`. In the saved file, `data` comes first and `fields` is the last key. This matters only to a streaming parser.
6. **A malformed source range (cosmetic).** In Q18, the row about the parallel accession checks cites "R40–D13", which isn't a valid range (R40–R45 and D13 are meant, presumably).
