# SEC EDGAR: findings before building the Filings API

Investigation date: 28 Nov 2026. Later the same day, these were added: Q5–Q9 (looking up a company by ticker), Q10–Q13 (listing filings), Q14–Q16 (getting a filing by accession number) and Q17–Q20 (how SEC's servers behave) and Q21–Q23 (amendments, who files what, and Alphabet's predecessor). This was read-only exploration: no application code was written.

Every response used is saved under [`sec/`](sec/). [`sec/sources.tsv`](sec/sources.tsv) lists each saved file with its source URL, final URL after redirects, HTTP status, size and fetch time. The IDs in brackets ([D1], [R3], …) point to the [Sources](#sources) table at the end. The implementation checklist built from these findings is [`implementation-quirks.md`](implementation-quirks.md).

**Status labels**

- **Verified (docs + data):** an SEC page says it, and the saved data agrees.
- **Verified (docs):** an SEC page says it; not tested further.
- **Verified (data):** seen in the saved responses, but no SEC page promises it, so it could change.
- **Assumption:** not confirmed by any saved source, or not tested.

## The four questions at a glance

| # | Question | Short answer | Sources | Status |
|---|---|---|---|---|
| Q1 | What is a company? | EDGAR has no "company" object. It has **filers** (companies, funds, people), each identified by a permanent **CIK** (Central Index Key). For this API, a company is one CIK. | D4, D5, D6, D1, R3 | Verified (docs + data) |
| Q2 | What is a filing? | One **submission accepted by EDGAR**: one or more documents, one **form type** (10-K, 8-K, …) and one **accession number**. | D4, D7, D1, R3, F1–F6 | Verified (docs + data) |
| Q3 | What is a ticker? | The trading symbol of a **listed security**. SEC's ticker map links a ticker to a CIK. One company can have several tickers. | D2, D4, R1, R2 | Mapping: Verified (docs + data). General definition: Assumption |
| Q4 | What is an accession number? | The unique ID EDGAR gives each accepted filing: `##########-YY-######`. The first part is the CIK of whoever **submitted** it, which is often an agent, not the company. | D4, R3, F2 | Verified (docs + data) |
| Q5 | How do I find a company by ticker? Is it documented? What is the format? | In two steps. No data.sec.gov endpoint takes a ticker, so first find the ticker's CIK in one of two equivalent SEC **files** (`company_tickers.json`, or `company_tickers_exchange.json`, which adds the exchange), then fetch the company by CIK from submissions. The files are mentioned in SEC's FAQ but have no published schema; `ticker.txt` hasn't changed since 2022. | D1, D2, D4, R1, R2, R3, R6, R8 | Verified (docs + data) |
| Q6 | What does "a ticker belongs to a security" mean? | A company can have several listed securities: share classes, preferred shares, notes. Each listed security has its own trading symbol, and the company lists them on its filing cover page. | F7, F8, F9, R2 | Verified (data) |
| Q7 | Can the same ticker belong to more than one company? | Not within one SEC file at one time. But tickers are **reused over time** (AAC), and SEC's fund and company files disagree on two tickers today. | R1, R6, R7, R11 | Verified (data) |
| Q8 | Is the CIK the stable identifier, and is its format the same everywhere? (re-check of Q1) | Stable for a **legal entity**, but a reorganization creates a new one: Google's filings up to 2015 sit under a different CIK than Alphabet's. The format is **not** the same: zero-padded string, plain number, or required 10-digit padding depending on the endpoint. | D4, R3, R12, R13, R14 | Verified (docs + data) |
| Q9 | Does a renamed company keep its CIK? Is name history an endpoint or a field? (re-check of Q1) | It keeps the CIK. There's no name-history endpoint: former names are a **field** (`formerNames` in submissions), and they also appear in filing headers, the Company Search feed and a 13 MB name list. The dates disagree between sources. | D1, D4, R3, R9, R10, F2 | Verified (docs + data); meaning of the dates: Assumption |
| Q10 | Which endpoint lists a company's filings, and how is the response structured? (re-check of Q2) | The submissions endpoint. Filings are **column arrays** (one array per field, same index = same filing) under `filings.recent`, plus older pages with the same columns. SEC does no filtering, sorting or paging. | D1, R3, R15, R17 | Verified (docs + data) |
| Q11 | Does it return the entire filing history? Can older filings be fetched elsewhere? (re-check of Q2) | Not in one response. `recent` covers at least a year or 1,000 filings; the rest is in older pages listed in `filings.files`, from the same endpoint. Together they are the complete history: 113,738 filings for the six, 54 files, 18.8 MB. | D1, D4, R3, R15, R16 | Verified (docs + data) |
| Q12 | Are filings already ordered by date? Is that documented? (re-check of Q2) | Ordered by `filingDate`, newest first, then `acceptanceDateTime` newest first, then accession number descending for ties, with 0 exceptions in 113,738 filings. **Not documented**, so the API should sort explicitly. | D1, D7, R3, R15 | Verified (data); not documented |
| Q13 | Which date fields are there, and are they always populated? (re-check of Q2) | Three: `filingDate` (always set), `reportDate` (empty `""` for 84% of filings) and `acceptanceDateTime` (always set, but only a midnight placeholder for 1994–2002). `filingDate` moves to the next business day for submissions after 5:30 p.m. ET. | D2, D4, R3, R15, F2–F5 | Verified (docs + data) |
| Q14 | Which endpoint gets a filing by accession number, and in what format? | **No documented one**: every documented SEC path needs a CIK. Per filing there are `index.json` (files only), `-index.html` (HTML with dates, documents and parties), `-index-headers.html`, `.hdr.sgml` (SGML header with parties and roles) and `.txt`. Full-text search (efts) and the generated index pages answer from the accession number alone, but neither is documented. | D1, D2, D4, R21, F10–F13 | Verified (docs + data); efts and the any-CIK pages: Verified (data), undocumented |
| Q15 | Is the format `##########-YY-######`, unique per filing? (re-check of Q4) | Yes: all 113,738 match, and each company lists a number once. But the same number can be under two companies, the prefix is the submitter, and `YY` differs from the `filingDate` year in 55 filings. | D2, D4, R3, R15 | Verified (docs + data) |
| Q16 | Can one filing be in several companies' histories? (re-check of Q4) | Yes: it's listed under every CIK its header names as a party. That's 4 filings among the six (Goldman with Meta or Netflix), and 946 of 3,569 filings in one day's index. | R15, R16, R21–R25, F12, F13 | Verified (data); as a general rule: Assumption |
| Q17 | Which request headers are required, and what if one is omitted? | Only a **declared User-Agent**. With no User-Agent: 403 ("Undeclared Automated Tool"). A tool name without a contact got a cached 200 on data.sec.gov but 403 on www.sec.gov, so only SEC's documented format is safe. `Accept-Encoding` is optional (without it the JSON is 7.4× larger). | D2, D10, R40 | Verified (docs + data); the host difference: Assumption |
| Q18 | Is there a rate limit? | **10 requests per second** per user. Above it, the IP is limited until the rate has stayed below it for 10 minutes. No response carries rate-limit headers, so the client must throttle itself. The rate-limited response wasn't tested. | D2, D3, D13, R40–R45 | Verified (docs); the response itself: Assumption |
| Q19 | What errors come back for an unknown company or filing? | Always **404, never JSON**: XML `NoSuchKey` from data.sec.gov (no input validation), and XML or HTML in the archives depending on the path. A non-company CIK returns 200. HEAD matches GET. | R13, R42, R43, F10 | Verified (data) |
| Q20 | How often does the data change? | Submissions: in real time with each filing, so every few minutes for Goldman on business days, never at weekends. Archives: written once. Daily index: about 22:00 ET. Bulk ZIPs: nightly, around 23:15 ET rather than the documented 3 a.m. Ticker files: no schedule. Ticker files and archives support `If-Modified-Since` (304); submissions don't. | D1, D4, R3, R15, R19, R41, R44, R45 | Verified (docs + data) |
| Q21 | What are amendments? Should `10-K` also match `10-K/A`? | A filing that changes an earlier one, marked by `/A` [D7]. 1.8% of filings; mostly 13D/13G updates. The 10-K/As read are partial patches, not replacements, and nothing links an amendment to its original. Including them in a `10-K` filter is a design choice. | D7, R3, R15, F14, F15 | Verified (docs + data) |
| Q22 | Can we tell types of filings apart, and who filed each? | By form type, yes; SEC groups forms by who files them. Per filing, the header names the filer; the company's own `fileNumber` hints at its role. For five of the six, 68–92% of listed filings were filed by others about them. | D7, D8, R3, R15, F2–F5, F10–F13 | Verified (docs + data); the `fileNumber` rule in general: Assumption |
| Q23 | Should Alphabet include Google Inc.'s pre-2015 filings? (re-check of Q8) | An edge case: only Alphabet has a predecessor CIK. SEC doesn't link the CIKs (only the 8-K12B's text does), there's no clean cut-off date, 6 filings overlap, and links need each filing's own CIK. Current CIK only keeps it literal; Google's history can be added later as an explicit option. | R3, R12, R15, R26, F16, F17 | Verified (data); the trade-offs are inference |

---

## Q1. What is a company?

**Answer:** In EDGAR, a "company" is a filer (SEC also uses "entity"). Every filer gets a **Central Index Key (CIK)** when it signs up to file. CIKs are unique and never reused [D4]. Corporations, funds and individual people all get CIKs [D4, D5, D6]. The submissions API returns one JSON document per CIK, with the entity's current name, former names, tickers and exchanges [D1].

| Finding | Source | Status |
|---|---|---|
| A CIK is assigned when a filer signs up, stays with that filer, and is never recycled. | D4 | Verified (docs) |
| People and funds have CIKs too, not only companies. | D4, D5, D6 | Verified (docs) |
| The six companies and their CIKs: Apple `320193`, Meta `1326801`, Alphabet `1652044`, Amazon `1018724`, Netflix `1065280`, Goldman Sachs `886982`. All six have `entityType: "operating"`. | R1, R2, R3 | Verified (data) |
| A company's details come from `https://data.sec.gov/submissions/CIK##########.json`, where the CIK is padded to 10 digits with leading zeros. | D1, R3 | Verified (docs + data) |
| Names change but the CIK does not. Meta's `formerNames` includes "Facebook Inc"; Apple's includes "APPLE COMPUTER INC". The CIK is the stable key; the name and ticker are not. Re-checked in Q9. | D4, R3 | Verified (docs + data) |
| A corporate **reorganization** creates a new CIK, unlike a rename. Alphabet (`1652044`) has filings only from 2015-10-02; Google's 10-Ks up to 2015 are under Google Inc. (`1288776`), which has no tickers today. See Q8. | R3, R12 | Verified (data) |
| Names are "EDGAR conformed" and inconsistent in case, e.g. "Apple Inc." versus "AMAZON COM INC" and "GOLDMAN SACHS GROUP INC". | D2, R1, R3 | Verified (docs + data) |
| The CIK's type changes between files: a zero-padded **string** in submissions (`"cik": "0000320193"`), an **integer** in `company_tickers.json` (the field is `cik_str`, but holds a number) and in `company_tickers_exchange.json`. Q8 has the full comparison across endpoints. | R1, R2, R3 | Verified (data) |
| Other company fields are available, such as `sic`, `sicDescription`, `fiscalYearEnd`, `stateOfIncorporation`, `addresses`, `website` and `ein`. | R3 | Verified (data) |

## Q2. What is a filing?

**Answer:** A filing is a **submission accepted by EDGAR**. It contains one or more documents, has one **form type** and gets one **accession number** [D4]. The form type says what kind of filing it is. For example, `10-K` is the annual report, `10-Q` the quarterly report and `8-K` a current report of a material event, and a `/A` suffix marks an amendment such as `10-K/A` [D7]. The submissions API lists a CIK's filings in `filings.recent` as **column arrays**: one array per field, where the same index across arrays is the same filing [D1, R3].

**The fields the brief asks for, as SEC names them:**

| Field in the brief | Field in `filings.recent` | Example (Apple 10-K) | Notes |
|---|---|---|---|
| Form type | `form` | `"10-K"` | Free text; 23–34 different values per company |
| Filing date | `filingDate` | `"2026-11-03"` | `YYYY-MM-DD` |
| Report date | `reportDate` | `"2026-09-26"` | **Empty string `""`** for many forms (see below) |
| Accession number | `accessionNumber` | `"0000320193-26-000026"` | With dashes |
| Primary document link | built from `primaryDocument` | `"aapl-20260926.htm"` | Not a URL: the link must be built (see below) |

Sources: R3, F1. Status: Verified (data).

| Finding | Source | Status |
|---|---|---|
| `filings.recent` holds at least one year of filings or the latest 1,000, whichever is more. Older filings are in extra files listed in `filings.files`, each entry giving `name`, `filingCount`, `filingFrom` and `filingTo`. | D1, R3 | Verified (docs + data) |
| Goldman Sachs is the outlier: 16,719 filings in one year in `recent` (a 2.6 MB file) and 39 older pages, about **95,000 filings** in total. The other five have 2,286–6,212 each. | R3 | Verified (data) |
| Older pages have the same column arrays as `recent`, as top-level keys (no `filings` wrapper). First checked for Apple's and Goldman's page 001; re-checked for all 48 pages in Q10. | R4, R15 | Verified (data), all 48 pages |
| No filing appears twice in a company's history, either on two pages or in both `recent` and a page. First checked on 2 pages; re-checked on the full history in Q11. | R4, R15 | Verified (data), all pages |
| `filingTo` in `filings.files` is not exact: Goldman page 001 says `2025-11-24` but contains 128 filings dated `2025-11-25`. Re-checked in Q11: it's wrong on 47 of 48 pages. | R3, R4, R15 | Verified (data) |
| Rows are ordered newest `filingDate` first. Rows on the same day are ordered newest `acceptanceDateTime` first. SEC doesn't document this ordering. Re-checked across all 113,738 filings in Q12. | R3, R4, R15 | Verified (data) |
| **A company's filing list includes filings made by other parties about it.** Apple's list includes a Form 4 filed by an insider (header: `REPORTING-OWNER` is the insider, `ISSUER` is Apple) and a Schedule 13G/A filed by Vanguard (header: `FILED-BY` Vanguard, `SUBJECT-COMPANY` Apple). | F3, F4 | Verified (data) |
| So most of each list is not 10-K/10-Q/8-K. Insider forms `4` and `144` dominate Apple, Amazon, Netflix, Meta and Alphabet. For Goldman, 15,468 of 16,719 are `424B2` prospectus supplements. | R3 | Verified (data) |
| `reportDate` is `""` (empty, not `null`) for many forms, e.g. `424B2`, `144`, `FWP`, `S-8`, `SCHEDULE 13G`, `8-A12B`. It was always set for `10-K`, `10-Q`, `8-K`, `8-K/A`, `3`, `4` and `5`. `DEF 14A` had both. The full history is covered in Q13. | R3 | Verified (data) |
| Form type names changed over time and both versions appear, e.g. `SC 13G/A` (older) and `SCHEDULE 13G/A` (newer). | R3 | Verified (data) |
| `primaryDocument` was set for every recent filing, but **empty for 109 of Apple's 1,278 older filings**, including its 1994–1996 10-Ks. Across all six full histories: 661 filings, all filed 1994–2000. | R3, R4, R15 | Verified (data) |
| **Primary document link:** `https://www.sec.gov/Archives/edgar/data/{CIK}/{accession number without dashes}/{primaryDocument}`. This returned HTTP 200 for a 10-K, an 8-K, a Form 4, a 13G/A and a 424B2. Use the unpadded CIK: a padded one gets a 301 redirect to the unpadded path. | D4, F1–F5 | Verified (docs + data) |
| The CIK in that link must be the **company's** CIK. The same 8-K under the filing agent's CIK (`1140361`) returned **404**. | F2 | Verified (data) |
| For forms filed as XML, `primaryDocument` includes a rendering folder, e.g. `xslF345X06/form4.xml`. That path returns a readable HTML page; without the folder you get the raw XML. | R3, F3 | Verified (data) |
| When `primaryDocument` is empty (old filings), the filing index page `.../{CIK}/{accession}-index.html` and the full text `.../{CIK}/{accession}.txt` still work (both 200 for Apple's 1996 10-K). | D4, F6 | Verified (docs + data), 1 filing |
| `acceptanceDateTime` in the JSON is UTC. The 8-K header says `20261109163040` (US Eastern time), and the JSON says `2026-11-09T21:30:40.000Z`. Re-checked on 4 filings in Q13. | R3, F2–F5 | Verified (data), 4 filings |
| `filingDate` is EDGAR's official filing date, a US Eastern business date: a submission accepted after 5:30 p.m. ET gets the next business day (Q13). This replaces the earlier assumption. | D2, D4, R3, R15 | Verified (docs + data) |
| Each filing folder has an `index.json` listing its documents. | D4, F1, F2, F6 | Verified (docs + data) |
| Other fields per filing: `act`, `fileNumber`, `filmNumber`, `items` (8-K item codes such as `"8.01,9.01"`), `core_type`, `size`, `isXBRL`, `isInlineXBRL`, `isXBRLNumeric` and `primaryDocDescription`. | R3, F2 | Verified (data) |

## Q3. What is a ticker?

**Answer:** A ticker is the short symbol a **security** trades under on an exchange (e.g. `AAPL` on Nasdaq). None of the SEC pages I fetched define it. They only tell users to search EDGAR by "name or ticker symbol" [D7]. SEC's investor glossary page returned no definition in its HTML [D9]. So this general definition is an **assumption** (common market knowledge). How EDGAR maps tickers to companies is verified:

| Finding | Source | Status |
|---|---|---|
| SEC publishes `company_tickers.json` (ticker, CIK, name) and `company_tickers_exchange.json` (CIK, name, ticker, exchange). SEC updates them periodically but **does not guarantee accuracy or scope**. A third file, `ticker.txt`, is stale; see Q5. | D2, D4, R1, R2 | Verified (docs + data) |
| `company_tickers.json` is an object keyed `"0"`, `"1"`, …, holding `{cik_str, ticker, title}`. `company_tickers_exchange.json` is `{fields, data}`, where `data` is a list of rows. Both have 10,400 rows. | R1, R2 | Verified (data) |
| **A ticker belongs to a security, not a company, so one CIK can have several:** Alphabet has `GOOGL, GOOG, GOOGM, GOOGN`, Meta `META, METAM` and Goldman `GS, GSCE, GS-PA, GS-PC, GS-PD`. Across the map, 1,435 CIKs have more than one ticker. Q6 says what each one is. | R2, R3 | Verified (data) |
| No ticker in the map points to more than one CIK. Re-checked in Q7: true within one file at one time, but tickers are reused over time and the fund file disagrees on two. | R2, R6, R7 | Verified (data) |
| Tickers are uppercase. 533 contain characters other than letters, using a dash for share classes and series, e.g. `BRK-B`, `GS-PA`. Goldman's own filing writes the same security as `GS PrA` (Q6). | R2, F9 | Verified (data) |
| Tickers change: Meta's former name is "Facebook Inc", and the old ticker `FB` is no longer in the map. | R2, R3 | Verified (data) |
| The submissions JSON has its own `tickers` and `exchanges` arrays, and they matched the ticker map for all six companies. | R2, R3 | Verified (data) |
| Some exchange values are `null` (157 rows); others include `OTC` and `CBOE`. | R2 | Verified (data) |
| What the extra tickers are: `GOOGM`, `GOOGN` and `METAM` are depositary shares of mandatory convertible preferred stock, per the companies' cover pages (Q6). This replaces the earlier guess that they were notes. | F7, F8 | Verified (data) |
| What `GSCE` (OTC) is. It isn't on Goldman's cover page, which lists only exchange-registered securities. | none | Assumption, not checked |
| Other sources write share classes with a dot (`BRK.B`) rather than SEC's dash. | none | Assumption |

## Q4. What is an accession number?

**Answer:** The unique ID EDGAR assigns automatically to each accepted submission [D4]. The format is `##########-YY-######`:

- the first 10 digits are the **CIK of whoever submitted the filing**, which is either the company or a third-party **filing agent**;
- `YY` is the year;
- the last 6 digits count the submitter's filings, usually (not always) reset at the start of each year [D4].

| Finding | Source | Status |
|---|---|---|
| Format `##########-YY-######`: all 21,732 recent accession numbers across the six companies match it, and each is unique within its company. | D4, R3 | Verified (docs + data) |
| **The prefix often isn't the company.** Only 25 of Meta's 1,000 recent accession numbers start with Meta's CIK, and 254 of Goldman's 16,719. Agents such as `0001193125`, `0000950103` and `0001140361` submit most filings. **So the company can't be derived from an accession number.** | D4, R3 | Verified (docs + data) |
| The JSON uses the dashed form (`0001140361-26-042798`); archive folders use the form without dashes (`000114036126042798`). | D4, R3, F2 | Verified (docs + data) |
| A filing's documents live under the folder of each company involved in it. Vanguard's 13G/A about Apple returned 200 under both Apple's CIK and Vanguard's CIK. The 8-K returned 404 under the agent's CIK. | F2, F4 | Verified (data) |
| **SEC has no documented endpoint to fetch a filing by accession number alone.** The data.sec.gov APIs are per CIK (submissions) plus XBRL data [D1], and archive paths need a CIK [D4]. Re-checked in Q14, which also covers two undocumented routes that do work without a CIK. | D1, D4 | Verified (docs) |
| No accession number is shared between the six companies' `recent` lists. | R3 | Verified (data), recent only |
| **Across the full history, 4 filings are listed under two of the six companies.** They're two 2012 Form 3/4 filings and two 2005–2006 Schedule 13G filings, submitted by Goldman Sachs (prefix `0000769993`) and listed under both Goldman Sachs and Meta or Netflix. So an accession-number lookup can match more than one company. This replaces the earlier assumption. Q15 and Q16 cover it in detail. | R15 | Verified (data) |

---

## Requirement 1: looking up a company by ticker

### Q5. How do I find a company by ticker? Is the endpoint documented? What is the response format?

**Answer:** There's **no data.sec.gov API endpoint that takes a ticker**: the documented APIs are all keyed by CIK [D1]. Ticker to CIK is done with SEC **data files**. SEC's FAQ and the Accessing EDGAR Data page describe them in one line each, but no schema is published [D2, D4]. All formats below were read from the responses. Once you have the CIK, the company's details come from the submissions endpoint [D1].

| Option | Documented in | Format | Last modified | Status |
|---|---|---|---|---|
| `https://www.sec.gov/files/company_tickers.json` | D2 (powers the EDGAR home-page search), D4 | JSON **object** keyed `"0"`…`"10399"`, each holding `{"cik_str": 320193, "ticker": "AAPL", "title": "Apple Inc."}`. Not an array. 10,400 rows. | 23 Nov 2026; `cache-control: max-age=60` | Verified (docs + data) |
| `https://www.sec.gov/files/company_tickers_exchange.json` | D4 | `{"fields": ["cik","name","ticker","exchange"], "data": [[320193, "Apple Inc.", "AAPL", "Nasdaq"], …]}`. Same 10,400 rows, plus the exchange. | 23 Nov 2026 | Verified (docs + data) |
| `https://www.sec.gov/include/ticker.txt` | D2 (powers Company Search "Fast Search") | Tab-separated, lowercase, no header: `aapl⇥320193`. 12,084 rows. | **16 Sep 2022, stale**. It lacks `METAM`, `GOOGM`, `GOOGN`, still has Goldman's `gs-pj`, `gs-pk`, and disagrees with `company_tickers.json` on 182 tickers. | Verified (data) |
| `https://www.sec.gov/files/company_tickers_mf.json` | D4 | Funds only: `{"fields": ["cik","seriesId","classId","symbol"], "data": [...]}`, 28,669 rows. | 23 Nov 2026 | Verified (docs + data) |
| EDGAR Company Search, `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=AAPL&output=atom&count=10` | D12 says you can search by name **or ticker**, but only as a web page; no API documentation | Atom XML with a `<company-info>` block (CIK, name, former names, addresses) and the latest filings. `CIK=AAPL` returned Apple, `CIK=GOOG` Alphabet, `CIK=FB` nothing. `count` must be one of 10, 20, … 100, 500 (`count=5` returned HTTP 400). | not checked | Verified (data); legacy web page, not an API |

| Finding | Source | Status |
|---|---|---|
| The SEC pages describe the ticker files only in a sentence each. No field descriptions, update schedule or schema were found. | D2, D4 | Verified (docs) |
| SEC says the ticker files are updated periodically, without guaranteeing accuracy or scope. Wrong associations are reported by email to the webmaster. | D2, D4 | Verified (docs) |
| The order of rows in `company_tickers.json` isn't documented. It starts AAPL, MSFT, … | R1 | Verified (data); the meaning of the order is an Assumption |
| `ticker.txt` and `company_tickers.json` differ a lot: 6,259 tickers are only in `ticker.txt`, 4,575 only in `company_tickers.json`, and 182 are in both but point to different CIKs. | R1, R6 | Verified (data) |
| All six companies' main tickers resolve to the expected CIK in both current files. | R1, R2 | Verified (data) |

#### The two current ticker files compared

Neither is a data.sec.gov API endpoint. Both are **static files** on www.sec.gov with no query parameters: you download the whole file (10,400 rows) and search it yourself [D2, D4, R1, R2]. Compared row by row, they hold **the same information**. The exchange file adds one column, `exchange`, and is smaller because it doesn't repeat the field names on every row.

| | `company_tickers.json` | `company_tickers_exchange.json` | Source | Status |
|---|---|---|---|---|
| Shape | Object keyed by position (`"0"` … `"10399"`), one object per row | `fields` (column names) plus `data` (an array of row arrays) | R1, R2 | Verified (data) |
| Fields | `cik_str` (a number, despite the name), `ticker`, `title` | `cik` (number), `name`, `ticker`, `exchange` | R1, R2 | Verified (data) |
| Rows | 10,400 | 10,400 | R1, R2 | Verified (data) |
| (CIK, ticker) pairs | The same 10,400 pairs in both files | (same) | R1, R2 | Verified (data) |
| Company name | `title` | `name`, identical to `title` for every pair | R1, R2 | Verified (data) |
| Exchange | Not included | `Nasdaq` 4,353, `NYSE` 3,258, `OTC` 2,574, `CBOE` 44, `TXSE` 14, **`null` 157** | R2 | Verified (data) |
| Row order | Starts AAPL, MSFT, … | Same as the other file for the first 6,821 rows, then 2,868 rows sit in different positions. Neither order is documented. | R1, R2 | Verified (data) |
| Size | 796 KB (219 KB gzipped) | 522 KB (180 KB gzipped) | R1, R2, R8 | Verified (data) |
| Last modified | 23 Nov 2026 15:08:08 GMT | 23 Nov 2026 15:08:10 GMT | R8 | Verified (data) |
| Caching | `cache-control: max-age=60` | Same | R8 | Verified (data) |
| SEC's description | Ticker, CIK and name; powers the EDGAR home-page search | Name, CIK, ticker and exchange | D2, D4 | Verified (docs) |

Either file works for going from ticker to CIK. This is a preference with a trade-off, not a rule: the exchange file is smaller and includes the exchange, while `company_tickers.json` is easier to read because each row is a self-describing object.

**Response objects.** These are excerpts from the saved responses, showing only Apple's and Alphabet's rows. Comments mark what was cut.

`company_tickers.json` [R1]:

```jsonc
{
  "0":     { "cik_str": 320193,  "ticker": "AAPL",  "title": "Apple Inc." },
  "2":     { "cik_str": 1652044, "ticker": "GOOGL", "title": "Alphabet Inc." },
  "7412":  { "cik_str": 1652044, "ticker": "GOOG",  "title": "Alphabet Inc." },
  "10024": { "cik_str": 1652044, "ticker": "GOOGN", "title": "Alphabet Inc." },
  "10025": { "cik_str": 1652044, "ticker": "GOOGM", "title": "Alphabet Inc." }
  // … 10,395 more entries
}
```

Alphabet's four tickers sit at positions 2, 7412, 10024 and 10025, so a company's tickers aren't necessarily next to each other [R1].

`company_tickers_exchange.json` [R2]:

```jsonc
{
  "data": [
    [320193,  "Apple Inc.",    "AAPL",  "Nasdaq"],
    [1652044, "Alphabet Inc.", "GOOGL", "Nasdaq"],
    [1652044, "Alphabet Inc.", "GOOG",  "Nasdaq"],
    [1652044, "Alphabet Inc.", "GOOGM", "Nasdaq"],
    [1652044, "Alphabet Inc.", "GOOGN", "Nasdaq"],
    // … a row with no exchange, from elsewhere in the file:
    [1834261, "Core Specialty Insurance Holdings, Inc.", "CORE", null]
    // … 10,394 more rows
  ],
  "fields": ["cik", "name", "ticker", "exchange"]   // in the file, "fields" comes after "data"
}
```

#### Lookup flow: from ticker to company

**Yes: to find a company by ticker, first resolve the ticker to a CIK in one of these files, then fetch the company by CIK** [D1, D4]:

1. Normalise the ticker. SEC's files use uppercase, with a dash for share classes and series, e.g. `GS-PA` [R1].
2. Find the row whose `ticker` matches and take its `cik_str` (or `cik`). For example, `GOOG` gives `1652044` [R1, R2]. No match means SEC doesn't know the ticker, as with `FB` [R1].
3. Pad the CIK to 10 digits, giving `CIK0001652044`. data.sec.gov returns 404 otherwise (Q8) [R13].
4. Request `https://data.sec.gov/submissions/CIK0001652044.json` to get the company's details and its filings [D1, R3].

The step 4 response, for Apple [R3]. Every top-level field is shown as returned, except `addresses.business`, which is omitted, and `filings.recent`, which is collapsed:

```jsonc
{
  "cik": "0000320193",
  "entityType": "operating",
  "sic": "3571",
  "sicDescription": "Electronic Computers",
  "ownerOrg": "06 Technology",
  "insiderTransactionForOwnerExists": 0,
  "insiderTransactionForIssuerExists": 1,
  "name": "Apple Inc.",
  "tickers": ["AAPL"],
  "exchanges": ["Nasdaq"],
  "ein": "942404110",
  "lei": null,
  "description": "",
  "website": "",
  "investorWebsite": "",
  "category": "Large accelerated filer",
  "fiscalYearEnd": "0925",
  "stateOfIncorporation": "CA",
  "stateOfIncorporationDescription": "CA",
  "addresses": {
    "mailing": {
      "street1": "ONE APPLE PARK WAY", "street2": null, "city": "CUPERTINO",
      "stateOrCountry": "CA", "zipCode": "95014", "stateOrCountryDescription": "CA",
      "isForeignLocation": 0, "foreignStateTerritory": null, "country": null, "countryCode": null
    }
    // "business": { … same shape … }
  },
  "phone": "(408) 996-1010",
  "flags": "",
  "formerNames": [
    { "name": "APPLE INC",              "from": "2007-01-10T00:00:00.000Z", "to": "2019-08-05T00:00:00.000Z" },
    { "name": "APPLE COMPUTER INC",     "from": "1994-01-26T00:00:00.000Z", "to": "2007-01-04T00:00:00.000Z" },
    { "name": "APPLE COMPUTER INC/ FA", "from": "1997-07-28T00:00:00.000Z", "to": "1997-07-28T00:00:00.000Z" }
  ],
  "filings": {
    "recent": { /* column arrays: accessionNumber[], filingDate[], form[], … (see Q2) */ },
    "files": [
      { "name": "CIK0000320193-submissions-001.json", "filingCount": 1278, "filingFrom": "1994-01-26", "filingTo": "2015-10-05" }
    ]
  }
}
```

| Finding | Source | Status |
|---|---|---|
| No SEC API resolves a ticker and returns the company in one call; the ticker files are the documented way from ticker to CIK. | D1, D2, D4 | Verified (docs) |
| The submissions response has its own `tickers` and `exchanges` arrays, and they matched the ticker files for all six companies. So with a fixed set of six companies, a ticker could also be matched against the six submissions responses instead of the 10,400-row file. | R2, R3 | Verified (data); using it this way is an inference |
| `website`, `investorWebsite` and `description` are empty strings for Apple, and `lei` is `null`, so the company fields aren't always filled. | R3 | Verified (data), Apple only |
| The legacy Company Search does ticker to company in one request (`CIK=GOOG`), but it returns Atom XML from a web page, not a documented API. | D12, R9 | Verified (data) |

### Q6. What does it mean that a ticker "belongs to a security"?

**Answer:** A company (the *issuer*) can have several **securities**, such as different classes of common stock, preferred shares or bonds (notes). Each security listed on an exchange gets its own **trading symbol**. Companies list them on the cover page of their 10-K, 10-Q and 8-K filings, in a table titled "Securities registered pursuant to Section 12(b) of the Act" with the columns *Title of each class*, *Trading Symbol(s)* and *Exchange*. So `GOOG` and `GOOGL` are two different securities of one company, Alphabet, with one CIK. The latest 8-K cover pages show:

| Company | Ticker | Security (from the cover page) | Source |
|---|---|---|---|
| Alphabet | `GOOGL` | Class A Common Stock | F7 |
| Alphabet | `GOOG` | Class C Capital Stock | F7 |
| Alphabet | `GOOGM`, `GOOGN` | Depositary shares, each a 1/20th interest in Series A / Series B Mandatory Convertible Preferred Stock | F7 |
| Alphabet | none ("—") | Listed senior notes (e.g. "Floating Rate Senior Notes due 2028") | F7 |
| Meta | `META` | Class A Common Stock | F8 |
| Meta | `METAM` | Depositary shares, each a 1/20th interest in Series A Mandatory Convertible Preferred Stock | F8 |
| Meta | none (blank) | Six series of listed senior notes, due 2031–2065 | F8 |
| Goldman Sachs | `GS` | Common stock | F9 |
| Goldman Sachs | `GS PrA`, `GS PrC`, `GS PrD` | Depositary shares in Series A / C / D non-cumulative preferred stock | F9 |
| Goldman Sachs | `GS/43PE`, `GS/43PF`, `GS/31B` | Securities of **subsidiaries** (Goldman Sachs Capital II and III, GS Finance Corp.) listed on Goldman's cover | F9 |

| Finding | Source | Status |
|---|---|---|
| The ticker identifies a security; the CIK identifies the issuer. One CIK, many tickers. | F7, F8, F9, R2 | Verified (data) |
| Some listed securities have **no** trading symbol (Alphabet's and Meta's notes). | F7, F8 | Verified (data) |
| The **notation differs by source** for the same security: Goldman's filing writes `GS PrA`, SEC's JSON writes `GS-PA`, `ticker.txt` writes `gs-pa`. | F9, R2, R6 | Verified (data) |
| SEC's ticker map includes only some of them: Goldman's `GS/43PE`, `GS/43PF` and `GS/31B` aren't in it, and `GSCE` is in it but not on the cover page. | F9, R2 | Verified (data) |
| `GSCE` trades over the counter (OTC), and OTC securities don't appear in the cover-page table. | R2 | Assumption |
| Apple, Amazon and Netflix have one ticker each in SEC's map; their cover pages weren't checked. | R2 | Verified (data); covers not checked |

### Q7. Can the same ticker belong to more than one company?

**Answer:** **Within one SEC file at one moment, no:** in each of the three files, every ticker maps to exactly one CIK. **Over time, yes:** tickers are freed and reused by other companies, and SEC keeps no ticker history. SEC's own current files also disagree on two tickers. This re-checks a Q3 finding.

| Finding | Source | Status |
|---|---|---|
| Within `company_tickers.json`, `ticker.txt` and `company_tickers_mf.json`, no ticker appears with two CIKs (re-checked). | R1, R6, R7 | Verified (data) |
| **Reuse:** `AAC` (plus `AAC-UN`, `AAC-WT`) was **Ares Acquisition Corp** (CIK `1829432`) in the 2022 `ticker.txt`. Today it's **Ares Acquisition Corp III** (CIK `2128115`). The old company's filings run 2020–2024, include a Form 15 deregistration (`15-12G`), and its `tickers` is now empty. | R1, R6, R11, D8 | Verified (data) |
| Comparing the 2022 `ticker.txt` with the 2026 `company_tickers.json`, 182 tickers point to different CIKs: 146 distinct pairs of companies. | R1, R6 | Verified (data) |
| **Old tickers disappear:** `FB` (Facebook, now Meta) isn't in either file, and Company Search finds nothing for `FB`. | R1, R6, R9 | Verified (data) |
| SEC keeps **no ticker history**: the submissions JSON has only the current `tickers` array, and no field records past tickers. | R3, R11 | Verified (data) |
| Today, `IA` and `SPCX` point to a fund (CIK `1592900` and `1719812`) in `company_tickers_mf.json` and to a different company (CIK `836690` and `1181412`) in `company_tickers.json`. All three files were modified on the same day. | R1, R7, R8 | Verified (data) |
| Why `IA` and `SPCX` conflict: a stale entry, or genuinely the same symbol on different markets. | none | Assumption, not checked |
| Within the six companies, no ticker is shared. | R1, R2 | Verified (data) |

### Q8. Is the CIK the stable identifier? Is its format the same across endpoints? (re-check of Q1)

**Answer:** **Re-checked: yes, with one correction.** A CIK is unique and never reused [D4], and it survives renames (Meta kept Facebook's CIK) [R3]. But it identifies a **legal entity**, not a brand. When Google became Alphabet in 2015, a new holding company with a new CIK became the listed company. Alphabet's filings start 2015-10-02, and Google's older 10-Ks stay under Google Inc.'s CIK [R3, R12]. **The format is not the same across endpoints:**

| Where | Example | Format | Source | Status |
|---|---|---|---|---|
| Submissions URL | `/submissions/CIK0000320193.json` | Exactly 10 digits. `CIK320193` and `CIK0320193` return **404** | D1, R13 | Verified (docs + data) |
| XBRL URLs (`companyconcept`, …) | `/api/xbrl/companyconcept/CIK0000320193/…` | Exactly 10 digits. Unpadded returns **404** | D1, R13, R14 | Verified (docs + data) |
| Submissions body, `cik` | `"0000320193"` | String, zero-padded | R3 | Verified (data) |
| XBRL `companyconcept` body, `cik` | `320193` | Number | R14 | Verified (data) |
| XBRL `frames` rows, `cik` | `1750` | Number | R14 | Verified (data) |
| `company_tickers.json`, `cik_str` | `320193` | Number, despite the name | R1 | Verified (data) |
| `company_tickers_exchange.json`, `company_tickers_mf.json` | `320193` | Number | R2, R7 | Verified (data) |
| `ticker.txt` | `320193` | Unpadded text | R6 | Verified (data) |
| `cik-lookup-data.txt` | `!J INC:0001438823:` | 10 digits, padded | R10 | Verified (data) |
| Archive path | `/Archives/edgar/data/320193/…` | Unpadded. A padded CIK is redirected (301) to the unpadded path | F1 | Verified (data) |
| Filing `index.json`, `directory.name` | `/Archives/edgar/data/320193/…` | Unpadded | F2 | Verified (data) |
| Filing header (`.hdr.sgml`) | `<CIK>0000320193` | Padded | F2 | Verified (data) |
| Company Search (Atom) | `<cik>0000320193` | Padded; the `CIK=` query also accepts a ticker | R9 | Verified (data) |
| Accession-number prefix | `0000320193-26-000026` | Padded, but it's the **submitter's** CIK (Q4) | D4, R3 | Verified (docs + data) |

| Finding | Source | Status |
|---|---|---|
| A data.sec.gov 404 returns an **XML** error body (`<Code>NoSuchKey</Code>`), not JSON. | R13 | Verified (data), 3 responses |
| Google Inc. (CIK `1288776`) still exists with no tickers. Its submissions run from 2001 into 2026 and include 10-Ks filed 2013–2016 and Form 15 notices (`15-15D`). | R12, D8 | Verified (data); older pages not fetched |

### Q9. When a company changes its name, does it keep the same CIK? Is name history available on an endpoint, or is it just a field? (re-check of Q1)

**Answer:** **Re-checked: it keeps the CIK** (Apple, Meta, Goldman) [R3]. There's **no dedicated name-history endpoint**. Former names are a **field** in a few places [D1, R3]:

| Where | What it gives | Dates | Source | Status |
|---|---|---|---|---|
| Submissions JSON, `formerNames` | `[{"name": "Facebook Inc", "from": "2005-05-06T04:00:00.000Z", "to": "2021-10-27T04:00:00.000Z"}]`. The current name is in `name`. | `from`/`to` timestamps; their meaning isn't documented | D1, R3 | Verified (docs + data) |
| Company Search (Atom) | Each former name with one date | One date per name | R9 | Verified (data) |
| Each filing's header (`.hdr.sgml`) | `<FORMER-COMPANY>` blocks with `FORMER-CONFORMED-NAME` and `DATE-CHANGED`, as of that filing | `DATE-CHANGED` | F2 | Verified (data) |
| `https://www.sec.gov/Archives/edgar/cik-lookup-data.txt` | Every name ever used, one `NAME:CIK:` line each; includes funds and individuals; about 13 MB | None | D4, R10 | Verified (docs + data); only a sample was downloaded |
| `company_tickers*.json`, `title` / `name` | Current name only | None | R1, R2 | Verified (data) |

| Finding | Source | Status |
|---|---|---|
| Name changes include **formatting-only** changes: "APPLE INC" became "Apple Inc." in 2019, and "GOLDMAN SACHS GROUP INC/" lost its trailing slash in 2008. | R3 | Verified (data) |
| **The sources give different dates** for the same change. Apple stopped being "APPLE COMPUTER INC" on 2007-01-04 per submissions `to` and Company Search. The header records "APPLE INC" with `DATE-CHANGED 20070109`, and submissions has "APPLE INC" `from` 2007-01-10. | R3, R9, F2 | Verified (data) |
| `formerNames.from` isn't simply the first filing date: Goldman's is 2001-02-07, but its oldest filing is 1998-08-24. | R3 | Verified (data) |
| What `from` and `to` mean exactly (filing dates under that name or legal change dates). | none | Assumption, undocumented |
| In `cik-lookup-data.txt`, one CIK can carry quite different names, e.g. `0001580250` as both "1060 CAPITAL MANAGEMENT, LLC" and "1060 CAPITAL OPPORTUNITY FUND, LP" (13 such CIKs in the sample). | R10 | Verified (data), sample only |
| A rename and a ticker change can happen together (Facebook to Meta, FB to META), but the submissions JSON records only the name change. | R1, R3, R6 | Verified (data) |

---

## Requirement 2: listing a company's filings

Q10–Q13 re-check and extend Q2 against the **complete history** of all six companies: the six main submissions files plus all 48 older pages, 113,738 filings in total [R3, R15]. Before checking, I downloaded the six main files again and compared them with the earlier copies. They were byte-identical, so the main files and the pages are one consistent snapshot. The counts come from [`scripts/inspect-filing-history.py`](scripts/inspect-filing-history.py).

### Q10. Which endpoint should I use, and how is the response structured? (re-check of Q2)

**Answer:** Use the **submissions endpoint**, `https://data.sec.gov/submissions/CIK##########.json` [D1]. It's the only documented API that lists a company's filings. It's also the only source I found that has all five fields the brief asks for in one place; the primary-document link is built from `primaryDocument` (Q2). The filings sit inside the company object as **column arrays**: there's one array per field, and index `i` in every array is the same filing [D1, R3].

```jsonc
// GET https://data.sec.gov/submissions/CIK0000320193.json
// Company fields omitted (see Q5). First 2 of Apple's 1,008 recent filings, as returned [R3].
"filings": {
  "recent": {
    "accessionNumber":       ["0001950047-26-011560", "0001140361-26-045775"],
    "filingDate":            ["2026-11-27", "2026-11-25"],
    "reportDate":            ["", "2026-11-24"],
    "acceptanceDateTime":    ["2026-11-27T18:06:41.000Z", "2026-11-25T23:30:25.000Z"],
    "act":                   ["33", ""],
    "form":                  ["144", "4"],
    "fileNumber":            ["001-36743", ""],
    "filmNumber":            ["261605483", ""],
    "items":                 ["", ""],
    "core_type":             ["144", "4"],
    "size":                  [6137, 4822],
    "isXBRL":                [0, 0],
    "isInlineXBRL":          [0, 0],
    "isXBRLNumeric":         [0, 0],
    "primaryDocument":       ["xsl144X01/primary_doc.xml", "xslF345X06/form4.xml"],
    "primaryDocDescription": ["", "FORM 4"]
  },
  "files": [
    { "name": "CIK0000320193-submissions-001.json", "filingCount": 1278, "filingFrom": "1994-01-26", "filingTo": "2015-10-05" }
  ]
}
```

Read across index 0: filing `0001950047-26-011560` is a Form `144`, filed `2026-11-27`, with no report date and primary document `xsl144X01/primary_doc.xml`.

An older page (`GET https://data.sec.gov/submissions/CIK0000320193-submissions-001.json`) has the **same 16 column arrays at the top level**, with no company fields and no `filings` wrapper [R15]:

```jsonc
{
  "accessionNumber": ["0001209191-15-074155" /* , … 1,277 more */],
  "filingDate":      ["2015-10-05" /* , … */],
  "reportDate":      ["2015-10-01" /* , … */],
  // … the other 13 columns …
  "isXBRLNumeric":   [null /* , … */],   // null on every older page, and in about half of recent rows
  "primaryDocument": ["xslF345X03/doc4.xml" /* , … */]
}
```

| Finding | Source | Status |
|---|---|---|
| **No filtering, sorting or paging on SEC's side.** Adding `?form=10-K&dateFrom=2025-01-01&page=2` returned a byte-identical file. The whole list comes back every time, so filtering and pagination have to happen in our API. | D1, R17 | Verified (data) |
| All 48 older pages have exactly the same 16 columns as `recent`, and within each page every column has the same length. | R3, R15 | Verified (data), all 48 pages |
| Types aren't fully consistent: `isXBRLNumeric` is `null` in all 92,006 older-page rows and in 10,371 of the 21,732 `recent` rows (e.g. Apple's SCHEDULE 13G/A of 2026-03-26), and `0` or `1` elsewhere. Treat it as nullable. | R3, R15 | Verified (data) |
| Size: the full history of the six companies is 54 files and 18.8 MB uncompressed. Goldman alone is 40 files and 15.9 MB. | R3, R15 | Verified (data) |

**Other sources compared:**

| Source | Documented? | Filtering or paging by SEC | Has all five fields? | Source | Status |
|---|---|---|---|---|---|
| **Submissions JSON** (`recent` plus older pages) | Yes [D1] | None | Yes; the link is built from `primaryDocument` | D1, R3, R15, R17 | Verified (docs + data) |
| EDGAR Company Search as Atom (`browse-edgar?action=getcompany&CIK=…&type=10-K&start=10&output=atom`) | Only as a web page [D12] | `type=10-K` filters (it also returned a `10-K/A`); `start=10` gives the next 10; `dateb=20100101` changed nothing in my test | No: no report date and no primary document, only a link to the filing's index page | D12, R18 | Verified (data) |
| Daily and quarterly index files (`/Archives/edgar/daily-index/`, `/full-index/`) | Yes [D4] | Only by day or quarter, all filers mixed together | No: columns are `CIK`, `Company Name`, `Form Type`, `Date Filed`, `File Name` | D4, R16, R20 | Verified (docs + data) |
| Bulk `submissions.zip` | Yes [D1] | None | Yes | D1, R19 | Verified (docs + data); 1.58 GB for all filers, rebuilt nightly |
| EDGAR full-text search (`efts.sec.gov`) | Not in D1 | — | — | none | Not explored |

### Q11. Does it return the entire filing history? If not, can we get older filings somewhere else? (re-check of Q2)

**Answer:** **Not in one response.** `filings.recent` holds at least the last year of filings or the last 1,000, whichever is more [D1]. Everything older is split into extra pages listed in `filings.files`. Each page is fetched from the same endpoint by its `name`: `https://data.sec.gov/submissions/{name}` [D1, R15]. **`recent` plus all its pages is the complete EDGAR history** of each company. That's confirmed by SEC's own page counts and, for one day, by an independent SEC index:

| Company | Filings in `recent` | Older pages | Total filings | Oldest filing |
|---|---|---|---|---|
| Apple | 1,008 | 1 | 2,286 | 1994-01-26 |
| Meta | 1,000 | 2 | 4,260 | 2005-05-06 |
| Alphabet | 1,001 | 1 | 2,742 | 2015-10-02 |
| Amazon | 1,000 | 2 | 3,162 | 1997-03-24 |
| Netflix | 1,004 | 3 | 6,212 | 2000-04-18 |
| Goldman Sachs | 16,719 | 39 | 95,076 | 1998-08-24 |
| **Total** | 21,732 | **48** | **113,738** | |

Sources: R3, R15. Status: Verified (data).

| Finding | Source | Status |
|---|---|---|
| On every page, `filingCount` equals the number of rows and `filingFrom` equals the oldest filing date (48 of 48). | R3, R15 | Verified (data) |
| **`filingTo` matched the newest filing date on only 1 of 48 pages.** It's off by a few days in either direction; e.g. Amazon's page 001 says `2020-12-01`, but its newest filing is `2020-11-27`. Don't rely on it to pick the pages that cover a date range unless you allow a margin. | R3, R15 | Verified (data) |
| Pages are listed newest first (`-001` is the most recent older page). No filing appears twice, either on two pages or in both `recent` and a page: each company's accession numbers are unique across its full history. | R3, R15 | Verified (data) |
| **Cross-check:** SEC's daily index for 27 Nov 2026 lists 63 filings for the six companies (62 Goldman 424B2s and 1 Apple Form 144). The submissions data has exactly the same 63 accession numbers for that date; none is missing on either side. | R3, R16 | Verified (data), one day |
| EDGAR started in 1994/1995. Earlier filings were on paper and can only be requested under FOIA, and some filings are still made on paper today. | D4 | Verified (docs) |
| History from before a company's current CIK isn't included: Alphabet's starts in 2015, and Google's earlier filings are under Google Inc.'s CIK (Q8). | R3, R12 | Verified (data) |
| SEC can **correct or delete** filings after acceptance (e.g. filed for the wrong filer, duplicates, sensitive content), so a company's history can change after the fact. | D4 | Verified (docs); not observed |
| Older filings are also in the quarterly index files and the bulk `submissions.zip` (Q10). The index files go back to at least 1994 Q1 (`full-index/1994/QTR1/master.idx`, 2 MB), although SEC's page says indexes start in 1994 Q3. Both sources either lack fields the brief needs or are far larger than needed. | D4, R19, R20 | Verified (docs + data) |
| The full and quarterly index files are rebuilt weekly on Saturday mornings. The 1994 Q1 file was last modified Saturday 28 Nov 2026 at 06:00 GMT, which fits. | D4, R20 | Verified (docs + data) |

### Q12. Are the filings already ordered by date? Does the documentation say so? (re-check of Q2)

**Answer:** **Yes in practice; no in the documentation.** All 113,738 filings are ordered **newest `filingDate` first and, within the same day, newest `acceptanceDateTime` first**. Filings that share both are ordered by accession number, descending. There are zero exceptions inside `recent`, inside every page and across page boundaries [R3, R15]. SEC's API page doesn't mention ordering at all [D1]. The only statement about order I found says EDGAR's **website** shows search results in chronological order; that's about the web pages, not the API [D7]. So the order is observed behaviour that SEC could change: the API should sort explicitly.

| Finding | Source | Status |
|---|---|---|
| Order is `filingDate` descending, then `acceptanceDateTime` descending. 0 exceptions in 113,738 filings, within pages and across page boundaries. | R3, R15 | Verified (data) |
| **Ties:** 766 adjacent pairs share both `filingDate` and `acceptanceDateTime`, and all 766 are ordered by `accessionNumber`, descending. So the full sort key is `filingDate` desc, `acceptanceDateTime` desc, `accessionNumber` desc. | R3, R15 | Verified (data) |
| Sorting by `acceptanceDateTime` alone does **not** reproduce SEC's order (7 to 261 exceptions per company), because `filingDate` isn't always the day of acceptance (Q13). | R3, R15 | Verified (data) |
| The API documentation states no order. | D1 | Verified (docs) |
| EDGAR's website "presents search results in chronological order". That describes the web pages, not the API. | D7 | Verified (docs) |

### Q13. Is there more than one date field? What are they, and are they always populated? (re-check of Q2)

**Answer:** Each filing has **three date fields**. They correspond to timestamps in the filing's header, which SEC's FAQ defines [D2]. I matched the JSON against the header for four filings [F2–F5]:

| JSON field | Format | What it is | Always populated? | Header equivalent and FAQ definition |
|---|---|---|---|---|
| `filingDate` | `YYYY-MM-DD` | The **official filing date** EDGAR assigns. Usually the day of acceptance in US Eastern time, but submissions after **5:30 p.m. ET** get the **next business day**; for Forms 3, 4 and 5 the cut-off is 10 p.m. [D4]. A post-acceptance correction can change it [D2]. | **Yes**: never empty and always well-formed in 113,738 filings | `FILED AS OF DATE` / `<FILING-DATE>`: the official date EDGAR assigns |
| `reportDate` | `YYYY-MM-DD` or `""` | The **period of report**. The FAQ defines it as the end date of the filing's reporting period. In the data it varies by form (see below). | **No**: an empty string `""` (not `null`) in 95,014 of 113,738 filings (84%) | `CONFORMED PERIOD OF REPORT` / `<PERIOD>`: "End date of reporting period of filing" |
| `acceptanceDateTime` | ISO 8601 in UTC, e.g. `2026-11-09T21:30:40.000Z` | When EDGAR **accepted** the submission | **Yes**, always in the same format. But in **1,212 old filings (1994–2002) the time is exactly midnight Eastern**, a placeholder rather than a real time | `<ACCEPTANCE-DATETIME>`: US Eastern local time in the header, converted to UTC in the JSON |

| Finding | Source | Status |
|---|---|---|
| `filingDate` and `acceptanceDateTime` are never empty, and always in the formats above (113,738 filings). | R3, R15 | Verified (data) |
| JSON `filingDate` equals the header's `FILING-DATE`. `reportDate` equals the header's `PERIOD` (empty when the header has none). `acceptanceDateTime` equals the header's `ACCEPTANCE-DATETIME` converted from Eastern time to UTC. Matched for a 13G/A, an 8-K, a Form 4 and a 424B2. | D2, F2–F5, R3 | Verified (docs + data), 4 filings |
| The FAQ calls the header time "EST", but it follows daylight saving: the March 13G/A converts at UTC−4, the November filings at UTC−5. | D2, F4, R3 | Verified (data) |
| **`filingDate` is later than the day of acceptance for 13,886 filings, and 13,880 of those were accepted at or after 5:30 p.m. ET**, matching SEC's next-business-day rule. The other six are five 424B2s accepted on a Saturday (and dated the Monday) and one SEC order. | D4, R3, R15 | Verified (docs + data) |
| `filingDate` is **earlier** than the day of acceptance for 188 filings. Almost all are SEC-generated records such as no-action letters and effectiveness notices, with accession prefixes `9999999997` or `9999999995`. | R3, R15 | Verified (data) |
| That those two prefixes belong to the SEC itself. | none | Assumption |
| `reportDate` across the whole history: always set for `10-K` (131), `10-Q` (422), `8-K` (1,526), their `/A` amendments, and Forms `3`, `4` and `5`. Never set for `424B2` (83,187), `144` or `S-8`. Mostly set for `DEF 14A` (133 set, 5 empty). | R3, R15 | Verified (data) |
| `reportDate` falls **after** `filingDate` only for proxy statements (126 `DEF 14A`, 21 `PRE 14A`). For example, Apple's DEF 14A was filed 2026-01-08 with a `reportDate` of 2026-02-24. | R3, R15 | Verified (data) |
| What `reportDate` means beyond 10-K/10-Q: the event date for an 8-K, the transaction date for a Form 4, and probably the meeting date for a proxy. The FAQ only says "end date of reporting period". | D2, F2, F3 | Assumption, beyond 10-K/10-Q |
| Midnight-Eastern acceptance times appear only in filings from 1994–2002 (1,212 of them). | R3, R15 | Verified (data) |
| There are other dates, but not per filing: `filingFrom` and `filingTo` describe an older page (and `filingTo` is unreliable, Q11), and `formerNames[].from`/`to` describe the company (Q9). | R3, R15 | Verified (data) |

---

## Requirement 3: getting a filing by accession number

Q14–Q16 re-check and extend Q4. Every per-filing URL was tested on two filings: Apple's 10-K `0000320193-26-000026`, submitted by Apple, and Apple's 8-K `0001140361-26-042798`, submitted by an agent [F10, F11]. Filings with several parties were tested on two of the four accession numbers shared by two of the six [F12, F13] and on three filings already saved [F2–F4]. The counts come from [`scripts/inspect-accessions.py`](scripts/inspect-accessions.py), which reads only saved files. This round made 32 requests, 2 of them to efts.sec.gov.

### Q14. What is the endpoint, and what is the response format? Is there any SEC endpoint that takes an accession number?

**Answer:** **No documented SEC endpoint takes an accession number on its own.** The data.sec.gov APIs are keyed by CIK [D1], and every archive path SEC documents includes a CIK [D4]. A filing's files sit in `https://www.sec.gov/Archives/edgar/data/{CIK}/{accession without dashes}/` [D4], and six URLs there describe the filing. None of them is a JSON document of the filing's metadata. `index.json` lists only files; the form, dates and parties are in an HTML page or the SGML header. Two **undocumented** behaviours do work from the accession number alone. EDGAR full-text search on efts.sec.gov returns the filing's CIKs [R21]. The generated `-index.html` and `index.json` were also served under CIKs that aren't parties to the filing (3 of 3 tests), while the stored files returned 404 (5 of 5) [F2, F10, F11, F13].

**The per-filing URLs**, all under `https://www.sec.gov/Archives/edgar/data/{CIK}/{accession without dashes}/`:

| URL | Format | What it contains | Source | Status |
|---|---|---|---|---|
| `index.json` | JSON: `{"directory": {"name", "parent-dir", "item": [{"name", "type", "size", "last-modified"}]}}` | One item per file: 108 for the 10-K, 21 for the 8-K. That's every document in the header plus three generated files (`-index.html`, `-index-headers.html`, `.txt`), whose `size` is `""`. **No form, dates, parties or primary document.** `last-modified` equals the acceptance time in ET. | D4, F1, F2, F10, F11 | Verified (docs + data), 2 filings |
| `index.xml` | XML: `<directory>` with one `<item>` per file (`name`, `size`, `href`, `last-modified`) | The same file names as `index.json`, plus a full `href` per file. The root `<name>` is just `/Archives/edgar/data`, not the folder. | D4, F10, F11 | Verified (docs + data), 2 filings |
| `{accession}-index.html` | HTML page titled Filing Detail | Form and its description, accession number, filing date, acceptance time (ET, to the second), document count, period of report and, for an 8-K, the items. Then a document table (Seq, Description, Document, Type, Size), where **Seq 1 is the primary document**. Then one block per party with name, **role** (`Filer`, `Issuer`, `Reporting`), CIK, file number, film number and addresses. | D2, D4, F10, F11, F12 | Verified (docs + data), 3 filings |
| `{accession}-index-headers.html` | HTML: the raw SGML header inside an HTML comment, then a readable copy in `<PRE>` | The whole header (`ACCESSION NUMBER:`, `CONFORMED SUBMISSION TYPE:`, `FILED AS OF DATE:`, every party block), then one `<DOCUMENT>` entry per document with `TYPE`, `SEQUENCE`, `FILENAME` and `DESCRIPTION`. 105 entries for the 10-K and 18 for the 8-K, equal to `PUBLIC-DOCUMENT-COUNT`. | F10, F11 | Verified (data), 2 filings; not mentioned in D4 |
| `{accession}.txt` | `text/plain`: SEC calls it the complete submission text file | The header followed by every document [D2, D4]. Checked with HEAD only: 200 for both filings. | D2, D4, F10, F11 | Verified (docs + data), HEAD only |
| `{accession}.hdr.sgml` | `text/sgml`, 0.9–1.7 KB for the 7 filings saved | Only the header: `ACCEPTANCE-DATETIME` (ET), `ACCESSION-NUMBER`, `TYPE`, `PUBLIC-DOCUMENT-COUNT`, `PERIOD`, `ITEMS`, `FILING-DATE`, then one block per party (`FILER`, `ISSUER`, `REPORTING-OWNER`, `SUBJECT-COMPANY` or `FILED-BY`) with its CIK, name and its own `FILING-VALUES` (form type, act, file number, film number). **No document list.** The smallest file that names the parties. | D4, F2–F5, F10, F12, F13 | Verified (docs + data) |

`-index.html` also works without the accession folder, at `/Archives/edgar/data/320193/0000320193-26-000026-index.htm` (the FAQ's spelling, `.htm`). It's byte-identical to the page in the folder [D2, F10].

**Reaching a filing without a correct company CIK:**

| Request | Result | Source | Status |
|---|---|---|---|
| `index.json` under an unrelated CIK: the 8-K under Meta's (`1326801`), the 10-K under Amazon's (`1018724`) | **200.** Items identical to the real folder's, but `directory.name` and `parent-dir` repeat the wrong CIK, so file URLs built from them return 404 (tested for the 10-K) | F10, F11 | Verified (data), 2 filings |
| `-index.html` under the agent's CIK (`1140361`) | **200**, byte-identical to the page under Apple's CIK. Its links point to Apple's folder | F11 | Verified (data), 1 filing |
| `.hdr.sgml`, `-index-headers.html` or the primary document under a CIK that isn't a party | **404** in all 5 tests. The 4 with a saved body show an XML `NoSuchKey` error | F2, F10, F11, F13 | Verified (data) |
| EDGAR full-text search: `https://efts.sec.gov/LATEST/search-index?q="{accession}"` | **200**, JSON shaped like an Elasticsearch response. The quoted accession number became an exact filter on a field `adsh`. There's one hit per indexed **document**, each with `adsh`, `form`, `file_date`, `period_ending`, `items`, `sequence`, `file_type` and `ciks` (the filing's CIKs, without roles). The 8-K returned 4 hits (its main document and 3 exhibits), not its 18 documents. | R21 | Verified (data), 2 requests; **undocumented API** |

| Finding | Source | Status |
|---|---|---|
| No documented SEC endpoint takes an accession number on its own: data.sec.gov is keyed by CIK, and documented archive paths need a CIK. | D1, D4 | Verified (docs) |
| efts.sec.gov isn't on SEC's API page. The FAQ describes Full-Text Search only as a website tool. | D1, D2 | Verified (docs) |
| The only JSON with the filing's metadata is the company's submissions row (Q10). For all 7 filings with a saved header, the row agreed with the header on form, filing date, report date (`PERIOD`), acceptance time (ET converted to UTC) and 8-K items. | R3, R15, F2–F5, F10–F13 | Verified (data), 7 filings |
| **Primary document:** named in submissions (`primaryDocument`), as Seq 1 in `-index.html`, as `SEQUENCE` 1 in `-index-headers.html` and as `sequence` 1 in efts. It isn't marked in `index.json`, `index.xml` or `.hdr.sgml`. Seq 1 equalled `primaryDocument` for both filings. | R3, R21, F10, F11 | Verified (data), 2 filings |
| **Parties and roles** appear only in the header (`.hdr.sgml`, `-index-headers.html`) and on `-index.html`. efts gives the CIKs without roles. The submissions row says neither who filed nor in what role. | R3, R21, F10–F13 | Verified (data) |
| `act`, `fileNumber` and `filmNumber` in a submissions row are **that company's own values**, taken from its party block in the header, not filing-wide values. 12 of 12 (CIK, filing) pairs matched; parties without a `FILING-VALUES` block have `""`. | R3, R15, R22, R23, R25, F2–F5, F10, F12, F13 | Verified (data), 7 filings |
| efts types aren't consistent: `sequence` is the integer `1` for the primary document and a string (`"2"`, `"3"`) for the others. | R21 | Verified (data), 2 responses |
| D4 says the accession-number folder exists for filings after 26 May 2000. Apple's 1996 10-K still returns a folder `index.json` (200, 10 items), but 7 of the 10 items have an empty `name`, so it can't be used to find that filing's documents. Its stored files weren't tested under the folder. | D4, F6 | Verified (docs + data), 1 old filing |

**What a "get filing by accession number" endpoint would be built on** (inference, not tested as a design):

- **An index we build ourselves**, from accession number to the submissions rows of the six companies' full histories. That's the same data requirement 2 needs (113,734 distinct accession numbers). It's the only documented route, needs no extra SEC request per lookup, and has all five fields the brief asks for. A number that exists on EDGAR but isn't in the six histories would be a 404.
- The filing-wide fields (form, dates, primary document) are the same in every company's copy of a filing. `act`, `fileNumber` and `filmNumber` are per company (Q15).
- Parties, roles or the full document list would need one extra request per filing: `.hdr.sgml` or `index.json`, under the CIK of a company whose list contains the filing.
- efts and the any-CIK index pages answer from the accession number alone, but SEC doesn't document either, so relying on them is a risk.

Status: Assumption (inference from the findings above).

### Q15. Is the format `##########-YY-######`, and is it unique per filing? (re-check of Q4)

**Answer:** **Yes, the format is right.** All 113,738 saved accession numbers match it: 10 digits, 2 digits and 6 digits, 20 characters with dashes and 18 digits without [D2, D4, R3, R15]. **It's unique per filing, not per company listing.** Each company lists a number only once, but 4 numbers appear under two of the six companies, and each pair is the same filing (Q16). SEC calls it "a unique identifier assigned automatically to an accepted submission" [D4]. Two parts need care. The 10-digit prefix is the **submitter's** CIK, usually not the company's. **`YY` isn't always the year of `filingDate`:** it differs in 55 filings. It matched the year of acceptance (ET) in all but 2.

| Check, over all 113,738 saved accession numbers | Result | Source | Status |
|---|---|---|---|
| Regex `^\d{10}-\d{2}-\d{6}$` and length | 113,738 match, 0 don't. All are 20 characters. Without dashes, all are 18 digits and still 113,734 distinct | R3, R15 | Verified (data) |
| `YY` values | `94`–`99` and `00`–`26`, i.e. 1994–2026 | R3, R15 | Verified (data) |
| The 6-digit sequence | `000001` to `808306`, always zero-padded to six digits | R3, R15 | Verified (data) |
| Unique within each company | Yes for all six, e.g. Goldman: 95,076 rows, 95,076 distinct | R3, R15 | Verified (data) |
| Unique across the six | 113,738 rows, **113,734 distinct**: 4 numbers are listed under two companies | R15 | Verified (data) |
| Prefix is the company's own CIK | From **0.9%** of filings (Goldman, 885 of 95,076) to **36.0%** (Netflix, 2,236 of 6,212). Each company has 33–102 distinct prefixes. No filing listed under one of the six has another of the six's CIKs as its prefix | D4, R3, R15 | Verified (docs + data) |
| `YY` equals the year of `filingDate` | **Not always: 55 differ** (0.05%). In 37, `filingDate` falls in the next year. 36 of those were accepted at or after 5:30 p.m. ET on 29, 30 or 31 December and dated in January, e.g. `0000950170-23-073952`, accepted 2023-12-29 19:54 ET, filed 2024-01-02. The 37th is `0000950170-24-141703` (next row). In 18, `filingDate` is 1–7 years **earlier**, all with the prefix `9999999997` (`NO ACT`, `13FCONP`, Form `25`), e.g. `9999999997-18-008241`, dated 2011-02-23 but accepted 2018-09-28 | D4, R3, R15 | Verified (docs + data) |
| `YY` equals the year of acceptance (ET) | Differs for only 2. One is `0000950170-24-141703`, a 424B2 accepted 2025-01-02 06:24 ET, unexplained. The other is `9999999997-02-014897`, whose acceptance time is the midnight placeholder of old filings (Q13) | R3, R15 | Verified (data); the cause of the first: not known |
| Yearly reset of the sequence | For the six companies' own prefixes, each recent year's numbers start low (2–15). That's consistent with a reset, but each company sees only its own submissions under its prefix, so it can't confirm one | D4, R3, R15 | Verified (docs): SEC says the count is usually, not always, reset; the data can't confirm it |

| Finding | Source | Status |
|---|---|---|
| D4 and the FAQ give the same definition: an ID assigned automatically to an accepted submission, made of the submitter's CIK, a 2-digit year and a count of that submitter's filings. Neither says it identifies a company or that a filing belongs to only one company. | D2, D4 | Verified (docs) |
| The submitter can be a filing agent with no public filings of its own. The agent `1140361` (EDGARFILINGS LTD) lists only one filing, a 2009 `13F-HR`, although its prefix is on Apple's 8-K and Form 4. | D2, D4, R24 | Verified (docs + data) |
| **The 4 shared accession numbers, field by field:** 13 of the 16 columns are identical in both companies' lists (`accessionNumber`, `filingDate`, `reportDate`, `acceptanceDateTime`, `form`, `items`, `core_type`, `size`, the three `isXBRL` flags, `primaryDocument`, `primaryDocDescription`). `act`, `fileNumber` and `filmNumber` differ. They're filled in only for the company whose header block has filing values: Goldman for the Forms 3 and 4, Netflix for the two 13Gs. | R3, R15, F12, F13 | Verified (data), 4 filings |
| `YY` is the year the number was assigned, close to acceptance, rather than the filing year. So the API shouldn't derive a filing's year from the accession number. | R3, R15 | Assumption (inference from the counts above) |

### Q16. Can the same filing appear in the filing history of more than one company (CIK)?

**Answer:** **Yes.** A filing is listed in the submissions of **every CIK that its header names as a party**, with the same accession number each time, and its files are stored in each of those CIKs' archive folders. Among the six companies this happens 4 times. Goldman Sachs reported holdings in Facebook (a Form 3 and a Form 4, 2012) and in Netflix (a Schedule 13G and a 13G/A, 2005–2006), so each filing is listed under Goldman and under the company it's about [R15]. The submitter in the prefix gets the filing only if it is also a party. This held for all 7 filings checked, but SEC doesn't document it as a rule.

| Filing | Roles in the header (CIK) | Listed in the submissions of | Archive folder (`.hdr.sgml` unless noted) | Source | Status |
|---|---|---|---|---|---|
| `0000769993-12-000343`, Form 4 | `ISSUER` Facebook, now Meta (`1326801`); `REPORTING-OWNER` Goldman Sachs & Co (`769993`, also the prefix); `REPORTING-OWNER` Goldman Sachs Group (`886982`) | All three | 200 under all three, byte-identical | F12, R15, R23 | Verified (data) |
| `0000769993-05-000151`, SC 13G | `SUBJECT-COMPANY` Netflix (`1065280`); `FILED-BY` Goldman Sachs Group (`886982`). The prefix's owner, Goldman Sachs & Co, appears only as a group-member name, with no CIK | Netflix and Goldman Sachs Group. **Not** `769993`, although it's the prefix | 200 under `886982`; **404** under `769993`. Under Netflix, `.hdr.sgml` returned **502** twice, but the `.txt` returned 200 | F13, R15, R23 | Verified (data) |
| `0001140361-26-045775`, Form 4 | `REPORTING-OWNER` an Apple insider (`1780525`); `ISSUER` Apple (`320193`). The prefix is the agent `1140361` | Apple and `1780525`. Not the agent | Apple's folder 200 [F3]; the insider's folder not tested | F3, R3, R22, R24 | Verified (data) |
| `0000102909-26-000630`, SCHEDULE 13G/A | `SUBJECT-COMPANY` Apple; `FILED-BY` Vanguard (`102909`, also the prefix) | Both | Primary document 200 under both [F4] | F4, R3, R25 | Verified (data) |
| `0001140361-26-042798`, 8-K | `FILER` Apple only. The prefix is the agent `1140361` | Apple only | 404 under the agent's CIK (`.hdr.sgml` and the primary document) | F2, F11, R3, R24 | Verified (data) |

| Finding | Source | Status |
|---|---|---|
| Across the 7 filings with a saved header, **every CIK named as a party listed the filing (12 of 12)**. Of the 3 submitter CIKs that weren't parties, none did (0 of 3). | R3, R15, R22–R25, F2–F5, F10–F13 | Verified (data), 7 filings |
| The two shared filings not fetched fit the same pattern. Goldman Sachs & Co (`769993`) also lists the Form 3 (`…-12-000341`), but not the 13G/A (`…-06-000242`). Their headers weren't fetched. | R15, R23 | Verified (data); the roles: Assumption |
| efts `ciks` for the shared Form 4 lists the same three CIKs as its header. | R21, F12 | Verified (data), 1 filing |
| **A shared filing has more than one valid document link.** The shared Form 4's primary document returns 200 under Meta's CIK (`/data/1326801/…`) and under Goldman's (`/data/886982/…`). So a response showing one link must pick the CIK by a fixed rule. | F12 | Verified (data), 1 filing |
| SEC's daily index has one row per (CIK, filing). On 27 Nov 2026, **946 of 3,569 filings were listed under two or more CIKs**, up to 13. The submitter's CIK was among the listed CIKs for only 723 of the 3,569. The index also repeats 62 (CIK, filing) rows exactly, so count distinct pairs. | R16 | Verified (data), one day |
| A person can be a filer: the insider's own submissions (`entityType` `"other"`, 487 filings) list the Form 4 alongside Apple's. | R22 | Verified (data) |
| **General rule:** a filing is listed and stored under every CIK in a party block of its header (`FILER`, `ISSUER`, `REPORTING-OWNER`, `SUBJECT-COMPANY`, `FILED-BY`), and not under the submitter unless it is one of them. Roles not seen here, as in asset-backed or fund filings, weren't checked. | R3, R15, R16, R21–R25, F2–F5, F10–F13 | Verified (data) for 7 filings; as a general rule: Assumption, not documented by SEC |
| For the API: an accession-number lookup over the six can match two companies. That happens 4 times, always Goldman together with Meta or Netflix. | R15 | Verified (data) |
| A filing could be listed under a CIK its header doesn't name. Not seen, and not checked beyond these filings. | none | Assumption |

---

## Upstream behaviour

Q17–Q20 cover how SEC's servers behave: which headers they require, the rate limit, the error responses and how often each resource changes. I made 28 requests, one at a time and at least 1.5 s apart: 25 with [`scripts/probe-upstream.sh`](scripts/probe-upstream.sh) (header variants, conditional requests and errors, listed in [`sec/upstream/probes.tsv`](sec/upstream/probes.tsv)) and 3 with `fetch.sh`. Two of the 28 deliberately left out the declared User-Agent. Filing times come from the saved submissions files (R3, R15). All counts come from [`scripts/inspect-upstream.py`](scripts/inspect-upstream.py), which reads only saved files.

### Q17. Which request headers are required, and what happens if one is omitted?

**Answer:** Only one header matters: a **User-Agent that says who you are**. With no User-Agent, data.sec.gov answered **403**. With curl's default User-Agent, www.sec.gov answered **403**. Both got the same HTML page, titled "Your Request Originates from an Undeclared Automated Tool" [R40]. A tool name with no contact got **200** on data.sec.gov in this test, but that response came from the edge cache: it has the same `x-amzn-requestid` as a declared request 11 s earlier. A generic User-Agent got 403 on a www.sec.gov page earlier [D10]. So enforcement isn't the same everywhere, and only SEC's declared format (a name plus a contact email [D2]) is safe. `Accept-Encoding` is optional: without it, data.sec.gov returned the same JSON uncompressed, 7.4 times larger on the wire [R40]. `Host` isn't something to configure, because every HTTP client sends it from the URL. No API key or other header is needed [D1].

| Finding | Source | Status |
|---|---|---|
| SEC's sample headers are `User-Agent` (a company name and an admin email), `Accept-Encoding: gzip, deflate` and `Host: www.sec.gov`. | D2 | Verified (docs) |
| **No User-Agent header:** 403 from data.sec.gov, sent by its edge servers. `text/html` (gzip), `server: AkamaiGHost`, `cache-control: no-cache, no-store, must-revalidate`. The page asks you to put company-specific information in the user agent, and it repeats SEC's Internet Security Policy (Q18). | R40 | Verified (data), 1 response |
| **curl's default User-Agent** (`curl/<version>`): the same 403 page on www.sec.gov, for a filing's `.hdr.sgml`. The two 403 bodies differ only in their reference ID. | R40 | Verified (data), 1 response |
| **A tool name with no contact** (`edgar-api-challenge-research/0.1`): **200** from data.sec.gov, with a body identical to the declared request's. It was a **cache hit**: the same `x-amzn-requestid` as the declared request 11 s earlier. So it shows only that the edge served it, not what SEC's origin would do. Earlier, a generic or empty User-Agent got a 403 on a www.sec.gov page, with a different title ("Request Rate Threshold Exceeded"). | R40, D10 | Verified (data), 1 response each. Why the two hosts differ: Assumption |
| A 403 for an undeclared User-Agent is per request, not an IP block. The next declared request, 2 s later, got its normal answer. | R40, R41 | Verified (data) |
| **No `Accept-Encoding`:** data.sec.gov sent uncompressed JSON (no `content-encoding`, no `content-length`), byte-identical to the gzip response once decoded. Netflix's file is 159,846 bytes uncompressed and 21,571 bytes gzipped. | R40 | Verified (data), Netflix |
| **`Host`:** every saved response came over HTTP/2, where curl takes the host from the URL. No request in the investigation set `Host` by hand. SEC's sample value `www.sec.gov` fits only www.sec.gov; data.sec.gov requests carry `data.sec.gov`. | D2, R40 | Verified (data) for these requests. A wrong `Host` wasn't tested |
| No authentication or API key on either host. | D1, R40 | Verified (docs + data) |
| Submissions responses (200 and 404) carry `access-control-allow-origin: *`, although SEC's API page says data.sec.gov doesn't support CORS. That only matters for browsers. | D1, R5, R40, R42 | Verified (data) |

### Q18. Is there a rate limit? What is it, and what happens when it's exceeded?

**Answer:** **Yes: 10 requests per second per user, counted across all of the user's machines** [D2, D3, D13]. SEC's Internet Security Policy says what happens above it: further requests from the IP addresses involved may be limited for a short time, and access comes back once the request rate has stayed under the limit for **10 minutes** [D13]. SEC also reserves the right to block IP addresses that send excessive requests [D3, D13]. What a rate-limited response looks like isn't documented, and I didn't test it. The likely candidate is the 403 page titled "Request Rate Threshold Exceeded" [D10], but SEC also served that page for a generic User-Agent, so a 403 alone doesn't say which rule was hit. **No response carries rate-limit headers**, so the client has to throttle itself.

| Finding | Source | Status |
|---|---|---|
| The limit is 10 requests per second per user, however many machines send them. | D2, D3, D13 | Verified (docs) |
| Above the limit, requests from the IP "may be limited for a brief period". Access resumes after the rate has stayed under the threshold for 10 minutes. The 403 page for undeclared tools repeats the same text. | D13, R40 | Verified (docs) |
| SEC may block IP addresses that send too many requests, and doesn't allow "unclassified" bots. | D3, D13 | Verified (docs) |
| The status code, body and duration of a rate-limited response. | D10 | Assumption: probably the 403 "Request Rate Threshold Exceeded" page. Deliberately not tested |
| **No rate-limit headers.** None of the 47 saved response headers (12 from data.sec.gov, 35 from www.sec.gov; statuses 200, 304, 403 and 404) has `Retry-After`, `X-RateLimit-*` or `RateLimit-*`. No 429 was seen. | R5, R8, R19, R40–R43, R45 | Verified (data) |
| **Pacing re-checked:** the 48 older pages were fetched in 21 s, about 2.3 per second and never more than 3 in one second (by the 1-second timestamps in `sources.tsv`), and all returned 200. The manifest keeps only the latest fetch of each file. | R15 | Verified (data) |
| The accession-number checks (Q14–Q16) were fetching from SEC on the same machine at the same time. Every request here got its expected answer, and none was refused for rate. | R40–R45, D13 | Verified (data) |
| **Transient 5xx errors happen.** One request during the accession-number checks (Q14–Q16) got a `502 Bad Gateway` HTML page for an archive URL (`sec/archives/netflix-gs-sc13g-0000769993-05-000151/header-under-cik-1065280.hdr.sgml`). | F13 | Verified (data), 1 response |
| SEC gives no technical support for scripted downloading. | D1, D2 | Verified (docs) |

### Q19. What errors come back for an unknown company or an unknown filing?

**Answer:** **Every "not found" is a 404, but none has a JSON body, and the format depends on the host and path.** data.sec.gov returns **404 with an XML body** in the format of Amazon S3's errors (`<Error><Code>NoSuchKey</Code>…<Key>submissions/CIK9999999999.json</Key>…`). That's the same for an unknown CIK, a CIK with letters, an unpadded CIK, an unknown older page and an unknown XBRL concept. It doesn't validate input: it looks up a file. A CIK that exists but isn't a company returns **200**. In the archives, a missing document gets the same XML 404. A missing filing index (`index.json` or `-index.html`) gets an **HTML 404** saying the filing or listing is "not available yet", even for an accession number that will never exist. Any other unknown www.sec.gov path gets SEC's 53 KB HTML "Page Not Found" page. HEAD returned the same status and headers as GET in every pair checked. So the API should decide on the status code alone, and return its own JSON error.

| Request | Status | Content-Type | Body | Source |
|---|---|---|---|---|
| `data.sec.gov/submissions/CIK9999999999.json` (unknown CIK) | 404 | `application/xml` | `NoSuchKey` XML; `<Key>` repeats the path | R42 |
| Same URL, HEAD | 404 | `application/xml` | None; headers and request ID identical to the GET | R42 |
| `…/CIK000000AAPL.json` (letters) | 404 | `application/xml` | `NoSuchKey` XML (not a 400) | R42 |
| `…/CIK320193.json` (unpadded) | 404 | `application/xml` | `NoSuchKey` XML | R13 |
| `…/CIK0000320193-submissions-999.json` (unknown older page) | 404 | `application/xml` | `NoSuchKey` XML | R42 |
| `…/api/xbrl/companyconcept/CIK0000320193/us-gaap/NoSuchConceptXyz.json` | 404 | `application/xml` | `NoSuchKey` XML | R42 |
| `…/CIK0001140361.json` (a filing agent, not a company) | **200** | `application/json` | Normal submissions JSON: `entityType: "other"`, `tickers: []`, 1 filing | R42 |
| `www.sec.gov/Archives/edgar/data/320193/000032019399999999/index.json` (made-up accession) | 404 | `text/html; charset=utf-8` | HTML, "Directory listing is Not Available Yet" | R43 |
| `…/000032019399999999/0000320193-99-999999-index.html` | 404 | `text/html` | HTML, "Filing Not Available Yet" | R43 |
| `…/000032019399999999/0000320193-99-999999.txt`, GET and HEAD | 404 | `application/xml` | `NoSuchKey` XML (HEAD: no body, same request ID) | R43 |
| `…/Archives/edgar/data/9999999999/index.json` (unknown CIK folder) | 404 | `text/html; charset=utf-8` | HTML, "Directory listing is Not Available Yet" | R43 |
| Apple's 10-K document under Amazon's CIK (`/1018724/000032019326000026/aapl-20260926.htm`) | 404 | `application/xml` | `NoSuchKey` XML | R43 |
| Apple's 10-K `index.json` under Amazon's CIK | **200** | `application/json` | Apple's file listing, with Amazon's CIK in the paths | F10 |
| `www.sec.gov/files/no-such-file-xyz.json` and `www.sec.gov/no-such-page-xyz` | 404 | `text/html; charset=utf-8` | 53 KB HTML page, "SEC.gov \| Oops! Page Not Found." | R43 |
| No User-Agent (data.sec.gov) or curl's default User-Agent (www.sec.gov) | 403 | `text/html` (gzip) | HTML, "Your Request Originates from an Undeclared Automated Tool" | R40 |

| Finding | Source | Status |
|---|---|---|
| data.sec.gov behaves like a file store: no input validation (letters give 404, not 400), an XML error from the storage layer, and `<Key>` equal to the requested path. | R13, R42 | Verified (data), 7 responses |
| **No error body is JSON.** Errors come as `application/xml` or `text/html`, even for URLs ending in `.json`. | R42, R43 | Verified (data) |
| **A 200 doesn't mean "company".** A filing agent's CIK returns a full submissions JSON with `entityType: "other"`. All six companies have `"operating"` (Q1). | R3, R42 | Verified (data), 1 CIK |
| The archive's "not available yet" pages also appear for an accession number that will never exist, so they mean plain 404. They send `surrogate-control: max-age=300, stale-while-revalidate=120`, so the edge may keep serving a 404 for about 5 minutes, which matters for a filing accepted moments earlier. | R43 | Verified (data). That the edge caches 404s that long: Assumption |
| **A real accession number under the wrong CIK:** its documents return 404, but its `index.json` returns 200 with the paths rewritten to the wrong CIK. So a 200 on `index.json` doesn't prove that a filing belongs to a CIK. | R43, F10 | Verified (data), 1 filing |
| HEAD and GET returned the same status and headers (apart from `date`) in both 404 pairs (data.sec.gov and the archives), and the same request ID, so the HEAD was answered from a cache. For Apple's 10-K document, an earlier HEAD got 200, and a conditional GET got 304 with the same `Last-Modified`. | R42, R43, F1, R41 | Verified (data), 3 URLs |
| Neither host's 404s are JSON, and data.sec.gov 404s carry no `Cache-Control`. The www.sec.gov "Page Not Found" page sends `cache-control: public, max-age=60`. | R42, R43 | Verified (data) |

### Q20. How often does the data change?

**Answer:** **It depends on the resource.** The **submissions JSON** changes with every filing, in real time [D1], so in bursts on business days, mostly between 09:00 and 22:00 ET. Goldman's changes every few minutes during the day (about 66 filings per business day). The other five companies' files change on a quarter to just over half of business days. Nothing changes at weekends or on holidays, apart from rare exceptions. **Archive documents** are written once, within a minute of acceptance. The **daily index** is written once per business day at about 10 p.m. ET. The **full index** for the current quarter is rewritten nightly, and older quarters weekly early on Saturday. The **bulk ZIPs** are rebuilt nightly. The **ticker files** change "periodically", with no published schedule; the last change was Monday 23 Nov 2026. For caching: the ticker files and archive documents answer `If-Modified-Since` with **304**, but the submissions endpoint sends no validators and ignores it, so the whole file comes back every time.

| Resource | How often it changes | Conditional GET | Source | Status |
|---|---|---|---|---|
| Submissions JSON (`CIK##########.json`) | With each filing, typically under a second after dissemination. In practice in bursts on business days (see the next table). | **No.** No `ETag`, `Last-Modified` or `Cache-Control`. `If-Modified-Since` was ignored (full 200). | D1, R3, R15, R41 | Verified (docs + data) |
| Older submissions pages (`-submissions-NNN.json`) | Not documented, and not tested over time. (Netflix's main file was byte-identical about 80 minutes later, on a Saturday.) | Not tested | R3, R15, R40 | Assumption |
| `company_tickers.json`, `_exchange`, `_mf` | "Periodically", with no schedule. All three were last modified Monday 23 Nov 2026 at about 10:08 ET; `company_tickers.json` was still unchanged on Saturday 28 Nov at 12:18 UTC. They're served with `cache-control: max-age=60`. | **Yes.** `If-Modified-Since` gives 304 with an empty body. There's no `ETag`. | D2, D4, R8, R41 | Verified (docs + data). Cadence unknown: 1 observation |
| `ticker.txt` | Not since 16 Sep 2022. | `If-Modified-Since` gives 304. `If-None-Match` with the ETag the server sends (`"…-gzip"`) gives 200, and the 304 shows a different ETag (no `-gzip` suffix). | R8, R41 | Verified (data) |
| Archive documents | Written once, at dissemination: `Last-Modified` came 15–52 s after acceptance for the 4 recent filings checked. Old filings were rewritten later: two complete-submission files, from 1996 and 2005, carry October 2017 dates. SEC can also correct or remove filings after acceptance. | **Yes.** `If-Modified-Since` gives 304. | F1, F2, F3, F5, F6, F13, D4, R41 | Verified (docs + data) |
| Daily index (`daily-index/YYYY/QTRn/`) | Once per business day, written the same evening between 22:01 and 22:16 ET (39 of 39 days in 2026 Q4). None was rewritten later. No file exists for the holidays (12 Oct, 11 Nov, 26 Nov). | Not tested | D4, R44 | Verified (docs + data) |
| Full index, current quarter (`full-index/2026/QTR4/`) | Nightly: all 28 files were written at 22:02 ET on Friday 27 Nov. Older quarters are rebuilt weekly early on Saturday; 1994 Q1 `master.idx` at 01:00 ET on Saturday 28 Nov. | Not tested | D4, R20 | Verified (docs + data), one night |
| Bulk ZIPs (`submissions.zip`, `companyfacts.zip`) | Nightly. SEC says about 3:00 a.m. ET, but on Friday 27 Nov they were written at **23:21 ET** (`submissions.zip`, 1.58 GB) and **23:13 ET** (`companyfacts.zip`, 1.43 GB). | Not tested; both send `ETag` and `Last-Modified` | D1, R19, R45 | Verified (docs + data). Time differs from the docs; 1 observation each |
| `cik-lookup-data.txt` | Last modified 23:10 ET on Friday 27 Nov. No published schedule. | Not tested | R10 | Verified (data), 1 observation. Nightly: Assumption |
| XBRL APIs | Typically under a minute after dissemination. | Not tested | D1 | Verified (docs) |

**How often filings arrive** (last 365 days, 28 Nov 2025 – 27 Nov 2026, 250 business days; acceptance time in US Eastern time) [R3, R15]:

| Company | Filings | Per business day (mean / median / max) | Business days with a filing | Accepted at or after 17:30 ET | Busiest hours (ET) |
|---|---|---|---|---|---|
| Apple | 98 | 0.4 / 0 / 7 | 62 | 61% | 18:00–19:00 (59), 16:00–17:00 (27) |
| Meta | 300 | 1.2 / 1 / 20 | 144 | 55% | 16:00–17:00 (95), 18:00–19:00 (92) |
| Alphabet | 329 | 1.3 / 0 / 15 | 118 | 53% | 16:00–17:00 (101), 21:00–22:00 (64) |
| Amazon | 174 | 0.7 / 0 / 7 | 80 | 19% | 16:00–17:00 (74), 17:00–18:00 (31) |
| Netflix | 288 | 1.2 / 0 / 17 | 82 | 43% | 16:00–17:00 (111), 17:00–18:00 (41) |
| Goldman Sachs | 16,635 | 66.5 / 60 / 184 | 248 | 10% | 16:00–17:00 (4,183), 15:00–16:00 (2,788), 17:00–18:00 (2,038) |
| **All six** | **17,824** | 71.3 / 64 / 187 | 248 | 12.5% | 16:00–17:00 (4,591) |

| Finding | Source | Status |
|---|---|---|
| **Goldman files on every business day** (248 of 250). The two exceptions are 24 and 26 Dec 2025, when none of the six filed. 93% of its filings are `424B2` prospectuses. The median gap between consecutive filings on the same day is 3.1 minutes, and 62% of gaps are under 5 minutes. So Goldman's submissions JSON changes every few minutes from mid-morning to evening. | R3, R15 | Verified (data) |
| **Goldman's volume keeps growing:** 2,249 filings in 2016, 10,114 in 2025 and 15,712 in 2026 up to 27 Nov. It already has 39 older pages (Q11). | R3, R15 | Verified (data) |
| The other five companies file on 25–58% of business days. Their peaks are 16:00–18:00 ET (Forms 144 and 4 and 8-Ks, after the market closes) and 18:00–22:00 ET. 483 of their 557 filings accepted at or after 17:30 ET are Form 4s, whose cut-off is 10 p.m. | R3, D4 | Verified (docs + data) |
| **No filing in the last 365 days was accepted on a weekend or holiday.** Only 3 of 17,824 were accepted outside EDGAR's hours (06:00–22:00 ET): an SEC effectiveness notice at 00:15, and two Goldman 424B2s at 22:01 and 22:35. Over the whole history, 12 of 112,526 filings with real acceptance times fell on a weekend (in 2009 and 2019). | D4, R3, R15 | Verified (docs + data) |
| The weekdays on which none of the six filed are exactly the window's 11 federal holidays, plus 24 and 26 Dec 2025. | R3, R15 | Verified (data). That EDGAR was closed on 24 and 26 Dec: Assumption |
| 12.5% of filings are accepted at or after 17:30 ET and dated the next business day (Q13). Whether the JSON shows them at once or only the next morning couldn't be seen in this snapshot: Friday's latest filing was accepted at 17:05 ET, and no filing was dated after 27 Nov. A Form 4 accepted at 18:30 ET reached the archive within 15 s, but Form 4s have a 10 p.m. cut-off, so that doesn't settle it. | D4, R3, F3 | Assumption, not observed |
| **data.sec.gov goes through an edge cache.** Two pairs of responses had the same `x-amzn-requestid`, 11 s apart (two GETs) and 1 s apart (a GET and a HEAD). So "real time" means "within seconds". | R40, R42 | Verified (data). Cache lifetime: Assumption |
| SEC's directory listings and 404 pages show US Eastern time: a 404 at 12:20:10 UTC printed 07:20:10. The index times above are read that way. | R43, R44 | Verified (data) |

---

## Follow-up: amendments and who files what

### Q21. What are amendments? Should a `10-K` filter also match `10-K/A`?

**Answer:** An amendment changes a filing that's already on EDGAR. SEC marks it by adding `/A` to the original's form type, so `10-K/A` amends a `10-K` [D7]. In the six companies' full histories, 2,043 filings (1.8%) are amendments, across 22 `/A` form types [R3, R15]. Most aren't corrections to reports. They're updates to ownership schedules (`SC 13G/A`, `SC 13D/A`), where a holder reports a change in its stake. Annual and quarterly report amendments are rare: 13 `10-K/A` and 4 `10-Q/A`. **The two 10-K/As I read are partial.** Each restates only one piece of the original and says it must be read together with it [F14, F15]. So a `10-K/A` usually complements its `10-K` rather than replacing it. Whether a `10-K` filter should also return `10-K/A` stays a design choice (open question 1). Note that the submissions data doesn't link an amendment to the filing it amends.

| Amendment form | Filings | Original form in the same histories | What it is |
|---|---|---|---|
| `SC 13G/A` | 1,110 | `SC 13G`: 554 | Change to a passive 5% holder's report |
| `SC 13D/A` | 346 | `SC 13D`: 64 | Change to an active 5% holder's report |
| `SCHEDULE 13G/A` | 219 | `SCHEDULE 13G`: 209 | The same form under its newer name (Q2) |
| `4/A` | 118 | `4`: 15,313 | Correction to an insider's transaction report |
| `13F-HR/A` | 75 | `13F-HR`: 186 | Change to an institutional manager's holdings report |
| `3/A` | 36 | `3`: 424 | Correction to an insider's initial holdings report |
| `8-K/A` | 22 | `8-K`: 1,526 | Change to a current report |
| `10-K/A` | 13 | `10-K`: 131 | Change to an annual report |
| `10-Q/A` | 4 | `10-Q`: 422 | Change to a quarterly report |
| 13 other `/A` types | 100 | | e.g. `S-1/A`, `144/A`, `S-3/A`, `SC TO-I/A` |

Sources: D7, R3, R15. Status: the counts are Verified (data); the "What it is" column follows SEC's form names (D7, D8) and is otherwise an Assumption.

| Finding | Source | Status |
|---|---|---|
| A `/A` suffix marks an amendment: `10-K/A` amends a `10-K`. | D7 | Verified (docs) |
| **No field links an amendment to its original.** Matching on company, base form and `reportDate` found the original 10-K for all 13 `10-K/A`s, and the original 10-Q for 3 of 4 `10-Q/A`s. The fourth, Apple's from 1997, has a `reportDate` equal to its filing date and no primary document. | R3, R15 | Verified (data); matching this way is an inference |
| 10-K/As came between 1 day and 3 months after the original. Alphabet's 2018 10-K/A was filed the day after its 10-K; Meta's 2015 one three months after. | R3, R15 | Verified (data) |
| **Alphabet's 10-K/A** (`0001193125-19-028757`) re-files only the auditor's consent (Exhibit 23.01), because a signature was missing. It says it doesn't change the financial statements or any other disclosure. | F14 | Verified (data), 1 filing |
| **Meta's 10-K/A** (`0001326801-16-000063`) adds only Part III (Items 10–14: directors, executive pay, ownership, related transactions). That part was left out of the 10-K, to be taken from the proxy statement. It restates those items and changes nothing else. | F15 | Verified (data), 1 filing |
| The `primaryDocDescription` of a 10-K/A is either `"10-K/A"` or `"AMENDMENT NO. 1 TO FORM 10-K"`, so it isn't a reliable way to spot amendments; the form type is. | R3, R15 | Verified (data) |
| **Prefix matching catches more than amendments.** `startsWith("10-K")` would also match `10-K405`: 7 filings, an annual-report variant used until the early 2000s. `startsWith("8-K")` would also match `8-K12B` (1). | R3, R15 | Verified (data); what `10-K405` is: Assumption |
| **Some amendments don't use `/A`.** `POS AM` (11), `S-8 POS` (26), `POSASR` (25) and `POS EX` (9) appear to be post-effective amendments to registration statements; `DEFR14A` and `PRER14A` revised proxy statements. Conversely, `DEFA14A` (137) and `DFAN14A` (16) end in "A" but are additional proxy materials, not amendments. | R3, R15 | Verified (data) for the counts; what the forms mean: Assumption (SEC's forms index doesn't list these EDGAR codes) |
| Amendments of the 5% schedules sometimes amend an original filed under the old name: there are 4 `SCHEDULE 13D/A` but no `SCHEDULE 13D`. | R3, R15 | Verified (data) |

### Q22. Can we tell the different types of filings apart, and who filed each one?

**Answer:** **By type, yes; by filer, only partly.** The form type puts every filing in a group, and SEC's research guide says who files each group: companies file reports, proxies and offerings, insiders file Forms 3, 4 and 5, and anyone crossing 5% ownership files a 13D or 13G [D7, D8]. **Who submitted a particular filing isn't a field** in the submissions row (Q14, Q16). It's in the filing's header, which costs one request per filing. But the company's own `fileNumber` gives a reliable hint for the ownership forms. In the 7 saved headers, a company's row always carries the `FILE-NUMBER` from its own block in the header, and `""` when its block has none (12 of 12 company-filing pairs) [R3, R15, F2–F5, F10, F12, F13]:

| The company's role in the header | Its row's `fileNumber` | Example |
|---|---|---|
| `FILER`: its own filing | Its own number (`001-`, `000-`, `333-`) | Apple 10-K: `001-36743` [F10] |
| `ISSUER` of an insider's Form 3/4/5 | `""` | Apple, for an insider's Form 4 [F3] |
| `REPORTING-OWNER`: it's the insider | The issuer's number | Goldman's Form 4 about Facebook: `001-35551` [F12] |
| `SUBJECT-COMPANY` of someone's 13D/13G | A `005-` number | Apple, for Vanguard's 13G/A: `005-33632` [F4] |
| `FILED-BY`: it filed the 13D/13G | `""` | Goldman's 13G about Netflix [F13] |

Applying that rule to all 113,738 filings shows how much of each company's list was filed by others [R3, R15]:

| Company | Filings | Insiders' Forms 3/4/5 about it | Holders' 144s | 5% holders' 13D/13G about it | Filed by the company as holder or insider | Everything else (mostly its own filings) |
|---|---|---|---|---|---|---|
| Apple | 2,286 | 1,411 (62%) | 54 (2%) | 84 (4%) | 8 | 729 (32%) |
| Meta | 4,260 | 3,156 (74%) | 595 (14%) | 51 (1%) | 0 | 458 (11%) |
| Alphabet | 2,742 | 1,822 (66%) | 287 (10%) | 71 (3%) | 105 (4%) | 457 (17%) |
| Amazon | 3,162 | 1,824 (58%) | 226 (7%) | 101 (3%) | 102 (3%) | 909 (29%) |
| Netflix | 6,212 | 5,314 (86%) | 214 (3%) | 158 (3%) | 16 | 510 (8%) |
| Goldman Sachs | 95,076 | 1,459 (2%) | 77 | 159 | 2,652 (3%) | 90,729 (95%) |

| Finding | Source | Status |
|---|---|---|
| SEC's research guide groups form types by purpose and says who files them: companies (10-K, 10-Q, 8-K, proxies, offerings), corporate insiders (3, 4, 5), and any party passing 5% ownership (SC 13D, SC 13G). Institutional managers file 13F-HR. | D7 | Verified (docs) |
| SEC's forms index tags each form with its audience, e.g. 10-K and 10-Q "Public Companies", 144 "Investors". | D8 | Verified (docs) |
| **For five of the six companies, most listed filings were filed by others about them:** 68–92% in total (Apple 68%, Amazon 68%, Alphabet 80%, Meta 89%, Netflix 92%). Insiders' Forms 3/4/5 alone are 58–86%; the rest are holders' 144s and 13D/13Gs. Goldman is the exception: 95% are its own, mostly 424B2 prospectus supplements. | R3, R15 | Verified (data), using the rule above |
| A company's own `fileNumber` follows its role in the header (table above). 12 of 12 (company, filing) pairs matched across 7 filings. | R3, R15, F2–F5, F10, F12, F13 | Verified (data), 7 filings |
| That the `fileNumber` rule holds for every filing, including old ones. SEC doesn't document it; the EDGAR PDS Technical Specification that defines the header (D2) wasn't read. | none | Assumption |
| The same form type can go either way. Goldman's 13G about Netflix is Goldman's own filing in Goldman's list, and a third party's filing in Netflix's list (F13). So filtering by form type alone can't separate "own" from "about". | F13, R15 | Verified (data) |
| "Everything else" isn't purely the company's own: it also holds SEC-issued records (`UPLOAD` 168, `NO ACT` 85, `EFFECT` 15) and forms others may file (`425` 30, `DFAN14A` 16, `SC TO-T` 3). `13F-HR` (261) is the company's own as an institutional manager (Amazon, Alphabet, Goldman). | R3, R15 | Verified (data) for the counts; who filed each: Assumption |
| The exact filer and roles for one filing come from its `.hdr.sgml` or `-index.html` (Q14), one request per filing. | F2–F5, F10–F13 | Verified (data) |

### Q23. Should Alphabet's history include Google Inc.'s filings from before 2015? What would it take? (re-check of Q8)

**Answer:** **It's an edge case:** Alphabet is the only one of the six with a predecessor CIK. Supporting it is possible, but SEC's data doesn't link the two CIKs, so the link would have to be maintained by hand, together with several extra rules. Alphabet's `8-K12B` of 2 Oct 2015 says Alphabet became Google's **successor issuer** through a holding-company reorganization [F17], but nothing in either company's submissions data points to the other [R3, R12]. Google Inc.'s CIK holds 6,370 filings from before Alphabet existed, including 11 annual reports [R12, R26]. It doesn't stop at a clean date: Google kept filing after the reorganization, and some filings are listed under both CIKs.

| Finding | Source | Status |
|---|---|---|
| Alphabet's `8-K12B` (2015-10-02) says that, after a holding-company reorganization, Alphabet became the successor issuer to Google under Rule 12g-3(a). | F17 | Verified (data) |
| SEC's data doesn't link the two CIKs: neither has `formerNames`, and Google Inc.'s `tickers` is empty. The link exists only in the 8-K12B's text. | R3, R12, F17 | Verified (data) |
| Among the six histories, Alphabet's `8-K12B` is the only successor-issuer form (`8-K12B`, `8-K12G3`). The other five filed from their early public years under their current CIK. | R3, R15 | Verified (data). That none of the others has a predecessor CIK: Assumption, since a predecessor without such a form wasn't searched for |
| **What including Google would add:** 6,370 filings dated before 2015-10-02 (from 2001-03-12), including 11 `10-K`s (2005–2015), 34 `10-Q`s, 137 `8-K`s and 11 `DEF 14A`s. Most of the rest are 5,677 insider Form 4s. | R12, R26 | Verified (data) |
| **No clean cut-off date.** Google filed 37 more times after 2015-10-02. That includes the **Q3 2015 `10-Q`** (2015-10-29), which is only in Google's list, so Alphabet's own list has no 10-Q for that quarter. The rest are `8-K`s, `S-8 POS`, Forms 15 (deregistration), and Forms 3/4 in which Google is a holder of other companies; the latest is from 2026. | R12, R26 | Verified (data) |
| **Overlap:** 6 accession numbers are in both lists: the FY2015 `10-K` and its `10-K/A`, filed jointly, and 4 Forms 3/4 from 2016–2017. A merged list would need de-duplication. | R3, R12, R15, R26 | Verified (data) |
| **Links:** Google's 2014 10-K loads under Google's CIK (200) but returns 404 under Alphabet's. A merged list would need each filing's own CIK for its document link, and the accession-number lookup would have to cover Google's filings too. | F16 | Verified (data), 1 filing |

**Trade-offs** (inference from the findings above):

| | Alphabet's current CIK only | Include Google Inc.'s history |
|---|---|---|
| What customers get | Exactly what EDGAR lists for Alphabet's CIK. History starts 2015-10-02, and there's no 10-Q for Q3 2015 | A continuous history back to 2001, including Google's 10-Ks for 2004–2014 |
| Implicit behaviour | None, with the limitation documented | Mixes two legal entities in one list. Customers may not expect Google Inc.'s filings, or its insiders' Form 4s, under Alphabet |
| Extra work | None: the same code path as the other five | A hand-maintained predecessor map, a rule for which Google filings belong (a date cut-off alone misses the Q3 2015 10-Q), de-duplication, a per-filing CIK for links and lookups, 4 more SEC requests, and tests |
| Can it be added later? | Yes, as an explicit option, without changing the default | — |

---

## Access rules for the SEC APIs

| Finding | Source | Status |
|---|---|---|
| data.sec.gov needs no authentication or API key. | D1 | Verified (docs) |
| **A declared User-Agent is required:** SEC's sample is `Sample Company Name AdminContact@<sample company domain>.com`. A generic name or an empty User-Agent got **HTTP 403**; with a name and email, requests succeeded. Re-checked in Q17: a generic tool name got a cached 200 from data.sec.gov and a 403 from www.sec.gov. | D2, D10, R40 | Verified (docs + data) |
| The 403 page is titled "Request Rate Threshold Exceeded", but the very first request of the session already got it, so the title doesn't mean a rate limit was hit. | D10 | Verified (data) |
| The limit is **10 requests per second per user**, counted across all machines. SEC may block IP addresses that send too many. | D2, D3 | Verified (docs) |
| Behaviour above the rate limit: SEC's policy says the IP may be limited until its rate has stayed below 10 per second for 10 minutes (Q18). The status code and body of a rate-limited response weren't tested on purpose. | D13 | Verified (docs); the response itself: Assumption |
| The submissions data updates in real time, typically less than a second after a filing is published. A nightly `submissions.zip` (around 3:00 a.m. ET) holds all filers. | D1 | Verified (docs) |
| data.sec.gov doesn't support CORS. That only matters for browsers, not for a server-side API. | D1 | Verified (docs) |
| Responses are gzip-compressed JSON. The submissions response had no `Cache-Control`, `ETag`, `Last-Modified` or rate-limit headers. Archive documents do send `Last-Modified`. | R5, F1 | Verified (data), 1 response each |
| SEC doesn't provide technical support for scripted downloading. | D1, D2 | Verified (docs) |
| A 404 from data.sec.gov has an XML body (`NoSuchKey`), not JSON. | R13 | Verified (data) |
| EDGAR accepts filings Monday to Friday, 6 a.m. to 10 p.m. ET. Submissions after 5:30 p.m. ET (10 p.m. for Forms 3, 4 and 5) are disseminated, and dated, the next business day. | D4 | Verified (docs); the date rule is also seen in the data (Q13) |
| The large archive files support HTTP Range requests (`accept-ranges: bytes`, `206 Partial Content`). | R10 | Verified (data) |

## Open questions (not answered yet)

Items marked **Decided** record the choice made on 28 Nov 2026 and stay in place, so the numbers don't change. The guiding rule: return what SEC returns, literally, add no behaviour that customers wouldn't expect, and add more later if needed.

1. **Decided:** exact match. `form=10-K` returns only `10-K`; amendments come back only when asked for (`form=10-K/A`). No prefix matching (Q21). Original question: should the form-type filter include amendments? Should `10-K` also match `10-K/A`? This is an API design choice; the data treats them as different strings. Q21 has the facts: amendments are usually partial patches, nothing links them to their original, and prefix matching would also catch `10-K405`.
2. **Decided:** everything SEC lists under the company's CIK, unfiltered: the filings the company submitted itself and those others filed about it (insiders, 5% holders). Document that the list includes both (Q22). Original question: which filings should "a company's filings" mean: everything EDGAR lists under the CIK (including insider Form 4s and third-party 13Gs) or only filings the company submitted itself? The JSON doesn't say who filed; that's only in each filing's header. Q22 has the facts: for five of the six companies, 68–92% of listed filings were filed by others, and form type plus the company's own `fileNumber` can separate the groups without extra requests.
3. **Decided:** yes, the full history, including all older pages, with cursor-based pagination. Caching will be designed when coding starts. Original question: should the API load all older pages? For all six companies that's 48 extra requests, 113,738 filings and 18.8 MB uncompressed; Goldman alone is 39 pages and 95,076 filings (Q11).
4. **Decided:** yes. Every ticker that SEC maps to a supported CIK resolves to that company, so `GOOG`, `GOOGL`, `GOOGM` and `GOOGN` all return Alphabet (Q6). Original question: should looking up `GOOGM`, `METAM` or `GS-PA` (a preferred share, not common stock) return the company? Should the response say which security matched? (`GOOGM`, `GOOGN` and `METAM` are now identified in Q6; `GSCE` still isn't.)
5. **Decided:** the date range filters on `filingDate`. It's populated for all 113,738 filings, it's EDGAR's official filing date (the "Date Filed" of SEC's daily index), and it's a plain calendar date. `reportDate` is empty for 84% of filings. `acceptanceDateTime` isn't exposed for now. It stays internal as the second sort key, and can be added later as a new, non-breaking field (Q13). It's easy to pass through (100% populated, one format, identical in shared filings) and is used internally as the second sort key. But the brief doesn't require it, 1,212 old filings carry a midnight placeholder, and its day differs from `filingDate` in 14,074 filings, so it would need those caveats documented. Adding it later is non-breaking. Original question: should the date-range filter use `filingDate`, which is always set, or `reportDate`, which is empty for 84% of filings? Should the response expose `acceptanceDateTime`, given its time is only a placeholder for 1994–2002 filings? (Q13)
6. **Decided:** 404. There's no lookup at SEC for accession numbers outside the six companies' lists, so the undocumented routes aren't used (Q14). Original question: what should the API return for an accession number that exists on EDGAR but isn't in any of the six companies' lists: a 404, or a lookup at SEC? A lookup would rely on efts or the any-CIK index pages, which are undocumented (Q14). Is it stable that those index pages are served under any CIK?
7. **Decided:** only current SEC tickers are supported. A retired ticker like `FB` isn't, and that goes in the README (Q7). Original question: what should the API return for an old ticker like `FB`, which SEC no longer maps: 404, or a redirect to META? Supporting old tickers would need a source SEC doesn't provide.
8. **Decided:** trim whitespace, convert to uppercase, then match exactly against SEC's tickers. No alternative spellings (Q5, Q6). Original question: should the API accept other spellings of share-class tickers, such as `GS.PA`, `GS PrA` or `BRK.B`, or only SEC's dash form?
9. **Decided:** only the six required companies are supported, with their CIKs in configuration. A ticker is accepted only if it resolves to one of those CIKs. How often to refresh the ticker data is still open; see 11 and 19. Original question: how often should the API refresh SEC's ticker map, and should it pin the six CIKs in config instead of trusting a map SEC doesn't guarantee?
10. **Decided:** current CIK only. Alphabet means CIK `1652044`, so its history starts on 2 Oct 2015, without Google Inc.'s filings (and without the Q3 2015 10-Q, which Google Inc. filed). This keeps the list literal and avoids mixing two legal entities; it goes in the README, and Google's history can be added later as an explicit option (Q23). Original question: should Alphabet's filing list include Google Inc.'s filings from before 2015 (a different CIK)?
11. How should the API pick up new filings, and the corrections or deletions SEC can make after acceptance? `recent` changes in real time; older pages presumably don't, but that wasn't tested over time (Q11).
12. **Decided:** keep SEC's value and meaning. `reportDate` is SEC's "period of report", passed through without reinterpreting it per form, and documented as varying by form (Q13). A missing value (SEC's `""`, 84% of filings) is returned as `null`, documented as "SEC gives no report date for this filing". Original question: how should the API represent `reportDate` when it isn't a period end, as with a proxy statement's date after filing? (Q13)
13. **Decided:** option A now, option D later. `GET /filings/{accessionNumber}` returns one filing with a `companies` array: always an array, with one entry normally and two for the 4 shared filings. It has filing-wide fields only, and `act`, `fileNumber` and `filmNumber` aren't exposed. The document link uses a fixed, documented CIK rule; suggested: lowest CIK first, to settle when coding. Later (D): a company-scoped `GET /companies/{ticker}/filings/{accessionNumber}`, returning that company's copy, and 404 when the filing isn't in that company's list. Adding it won't change A (Q15, Q16). Original question: should looking up a shared accession number return one filing listing both companies, or one result per company? `act`, `fileNumber` and `filmNumber` differ between the two copies (Q15). If it's one filing, the document link needs a fixed rule for which company's CIK goes in the URL. Both work, but a rule like "lowest CIK first" keeps the link the same on every response (Q16).
14. Should the filing response include the parties and their roles? That costs one `.hdr.sgml` request per filing, because submissions doesn't carry them (Q14).
15. **Decided:** only the dashed form, `##########-##-######`, is accepted: 10 digits, 2 digits and 6 digits. All 113,738 saved accession numbers have that form (Q15). A malformed value gets a **400**; a well-formed number that isn't one of the six companies' filings gets a **404** (see 6). The 18-digit form without dashes isn't accepted. Original question: should the API also accept the 18-digit accession form without dashes used in archive paths?
16. Two unexplained cases: why `0000950170-24-141703` has `YY` = 24 although it was accepted on 2 Jan 2025 (Q15), and why Netflix's copy of `0000769993-05-000151.hdr.sgml` returned 502 twice while its `.txt` worked (Q16).
17. Whether data.sec.gov's origin accepts a generic tool name: the one 200 came from the edge cache, while www.sec.gov refused it. Two more undeclared User-Agent tests that would have narrowed it down were refused by a permission check and not run (Q17).
18. What a rate-limited response looks like (status, body, any `Retry-After`). Deliberately not tested (Q18).
19. How often the ticker files change: only one `Last-Modified` was seen. A daily `If-Modified-Since` check costs one small 304 (Q20).
20. Do older submissions pages ever change, e.g. when `recent` overflows into a new page or after a correction? Do filings accepted after 5:30 p.m. ET appear in the submissions JSON at once, or only the next business day? (Q20)
21. How long data.sec.gov's edge cache keeps a response, and whether an archive 404 for a just-accepted filing can stay cached for up to 5 minutes (Q19, Q20).
22. The bulk ZIPs were written around 23:15 ET, not the documented 3 a.m. Is that the normal time? (Q20)
23. How should the API retry transient upstream errors such as the one 502 seen, within the 10 requests per second budget? (Q18)
24. **Partly decided:** pagination uses a cursor (see 3). Still open: the default and maximum page size, and what the cursor encodes. For stable pages, the sort is `filingDate` desc, `acceptanceDateTime` desc, `accessionNumber` desc, because 766 filings tie on the first two (Q12).
25. **Decided:** `null`. There's no substitute link to the filing's index page, which matches the `null` for a missing `reportDate` (12). Original question: what should the primary-document link be for the 661 filings (1994–2000) that have no `primaryDocument`? (Q2, Q11)

## What this suggests for the three endpoints

These are inferences from the findings above, not decisions.

- **Look up a company by ticker:** go from ticker to CIK using `company_tickers.json` (not `ticker.txt`, which is stale since 2022), then load the company's details from submissions. Accept any of a company's tickers (`GOOG` and `GOOGL` both mean Alphabet), ignore case, and treat the CIK, not the ticker, as the company's identity. Store the CIK in one canonical form and pad it to 10 digits only when calling data.sec.gov. A ticker means "this company now", not forever, so an unknown or retired ticker should get a clear 404.
- **List filings:** combine `recent` with the older pages listed in `filings.files`, and pivot SEC's column arrays into one object per filing. SEC can't filter or page, so do all of that in the API: filter on `form`, use `filingDate` for the date range, and paginate the result. Sort explicitly by `filingDate` descending, then `acceptanceDateTime` descending, then `accessionNumber` descending; that reproduces SEC's undocumented order exactly, including the 766 ties. Return `reportDate` as `null` when SEC sends `""`. Build the document URL from the company's CIK, and handle an empty `primaryDocument`.
- **Get a filing by accession number:** SEC has no documented lookup, so build an index from accession number to filing out of the six companies' full histories, the same data requirement 2 needs. Allow one accession number to map to more than one company, since 4 do, and don't derive the company or the year from the number. Take filing-wide fields from the submissions row. Fetch `.hdr.sgml` only if the response needs parties and roles. Treat efts and the any-CIK index pages as undocumented.
- **Calling SEC:** take the User-Agent, in SEC's declared format, from config, never from code. Throttle yourself under 10 requests per second, since SEC sends no rate-limit headers. Branch on the status code only: error bodies are XML or HTML, never JSON. Map SEC's 404 to your own JSON 404, treat a 403 as "blocked or undeclared" (not necessarily a rate limit), and retry 5xx with backoff. Send `Accept-Encoding: gzip`. Use `If-Modified-Since` for the ticker files. Submissions have no validators, so whatever cache you keep has to be time-based (Q17–Q20).

## Sources

Local paths are relative to `investigation/`. Fetch time, status and size for each file are in [`sec/sources.tsv`](sec/sources.tsv).

| ID | What | URL | Saved as |
|---|---|---|---|
| D1 | EDGAR Application Programming Interfaces (official API page) | https://www.sec.gov/search-filings/edgar-application-programming-interfaces | `sec/docs/edgar-application-programming-interfaces.html` |
| D2 | Webmaster FAQ, Developers section (User-Agent, rate limit, ticker files) | https://www.sec.gov/os/webmaster-faq | `sec/docs/webmaster-faq.html` |
| D3 | Developer Resources, Fair Access | https://www.sec.gov/developer (redirects to `/about/developer-resources`) | `sec/docs/developer-resources.html` |
| D4 | Accessing EDGAR Data (CIK, accession number, archive paths, ticker files) | https://www.sec.gov/os/accessing-edgar-data (redirects to `/search-filings/edgar-search-assistance/accessing-edgar-data`) | `sec/docs/accessing-edgar-data.html` |
| D5 | CIK Lookup | https://www.sec.gov/search-filings/cik-lookup | `sec/docs/cik-lookup.html` |
| D6 | How Do I Use EDGAR | https://www.sec.gov/search-filings/edgar-search-assistance/how-do-i-use-edgar | `sec/docs/how-do-i-use-edgar.html` |
| D7 | Using EDGAR to Research Investments (form types, `/A` amendments) | https://www.sec.gov/search-filings/edgar-search-assistance/using-edgar-research-investments | `sec/docs/using-edgar-research-investments.html` |
| D8 | Forms index (official form titles, e.g. Form 15) | https://www.sec.gov/submit-filings/forms-index | `sec/docs/forms-index.html` |
| D9 | Investor.gov glossary, "ticker symbol" (no definition text in the HTML; fetched with a generic User-Agent) | https://www.investor.gov/introduction-investing/investing-basics/glossary/ticker-symbol | `sec/docs/investor-gov-ticker-symbol.html` |
| D10 | 403 block page returned for a generic User-Agent | https://www.sec.gov/search-filings/edgar-application-programming-interfaces | `sec/docs/blocked-403-generic-user-agent.html` |
| D11 | EDGAR Search Assistance (navigation only; used to find D6 and D7) | https://www.sec.gov/search-filings/edgar-search-assistance | `sec/docs/edgar-search-assistance.html` |
| D12 | EDGAR Company Search page ("name or ticker symbol") | https://www.sec.gov/edgar/searchedgar/companysearch | `sec/docs/company-search.html` |
| D13 | SEC Privacy and Security Policy, Internet Security Policy section (10 requests per second, the 10-minute rule) | https://www.sec.gov/privacy.htm | `sec/upstream/docs/privacy.html` |
| R1 | Ticker to CIK map | https://www.sec.gov/files/company_tickers.json | `sec/api/company_tickers.json` |
| R2 | Ticker to CIK map with exchange | https://www.sec.gov/files/company_tickers_exchange.json | `sec/api/company_tickers_exchange.json` |
| R3 | Submissions for the six CIKs | https://data.sec.gov/submissions/CIK##########.json | `sec/api/submissions/CIK0000320193.json`, `CIK0001326801.json`, `CIK0001652044.json`, `CIK0001018724.json`, `CIK0001065280.json`, `CIK0000886982.json` |
| R4 | Older submissions pages (Apple, Goldman Sachs) | https://data.sec.gov/submissions/CIK##########-submissions-001.json | `sec/api/submissions/CIK0000320193-submissions-001.json`, `CIK0000886982-submissions-001.json` |
| R5 | Submissions response headers (HEAD request) | https://data.sec.gov/submissions/CIK0000320193.json | `sec/api/submissions/CIK0000320193.headers.txt` |
| R6 | `ticker.txt`, the older ticker to CIK file | https://www.sec.gov/include/ticker.txt | `sec/api/ticker.txt` |
| R7 | Fund ticker map | https://www.sec.gov/files/company_tickers_mf.json | `sec/api/company_tickers_mf.json` |
| R8 | Ticker-file headers, for `Last-Modified` (HEAD requests) | the R1, R2, R6 and R7 URLs | `sec/api/company_tickers.headers.txt`, `company_tickers_exchange.headers.txt`, `ticker.headers.txt`, `company_tickers_mf.headers.txt` |
| R9 | EDGAR Company Search as Atom, queried by ticker and by CIK | https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&type=&dateb=&owner=include&count=10&output=atom&CIK=AAPL (also `GOOG`, `FB`, `0000320193`) | `sec/api/browse-edgar/` |
| R10 | Full CIK to name list: headers, plus the first part of the file via an HTTP Range request | https://www.sec.gov/Archives/edgar/cik-lookup-data.txt | `sec/api/cik-lookup-data.headers.txt`, `cik-lookup-data.first-20000-bytes.txt` |
| R11 | Submissions for the two companies behind ticker AAC | https://data.sec.gov/submissions/CIK0002128115.json, https://data.sec.gov/submissions/CIK0001829432.json | `sec/api/submissions/CIK0002128115.json`, `CIK0001829432.json` |
| R12 | Submissions for Google Inc. | https://data.sec.gov/submissions/CIK0001288776.json | `sec/api/submissions/CIK0001288776.json` |
| R13 | CIK padding tests (all 404) | https://data.sec.gov/submissions/CIK320193.json, https://data.sec.gov/submissions/CIK0320193.json, https://data.sec.gov/api/xbrl/companyconcept/CIK320193/dei/EntityCommonStockSharesOutstanding.json | `sec/api/submissions/unpadded-CIK320193.json`, `partly-padded-CIK0320193.json`, `sec/api/xbrl/companyconcept-unpadded-CIK320193.json` |
| R14 | XBRL `companyconcept` (Apple) and `frames` (the docs' own example) | https://data.sec.gov/api/xbrl/companyconcept/CIK0000320193/dei/EntityCommonStockSharesOutstanding.json, https://data.sec.gov/api/xbrl/frames/us-gaap/AccountsPayableCurrent/USD/CY2019Q1I.json | `sec/api/xbrl/` |
| R15 | All 48 older submissions pages for the six companies (includes R4); downloaded together with an unchanged check of R3 | https://data.sec.gov/submissions/CIK##########-submissions-NNN.json | `sec/api/submissions/*-submissions-*.json` |
| R16 | SEC daily master index for 27 Nov 2026 | https://www.sec.gov/Archives/edgar/daily-index/2026/QTR4/master.20261127.idx | `sec/api/daily-index/master.20261127.idx` |
| R17 | Submissions request with query parameters (ignored) | https://data.sec.gov/submissions/CIK0000320193.json?form=10-K&dateFrom=2025-01-01&page=2 | `sec/api/submissions/query-params-CIK0000320193.json` |
| R18 | Company Search (Atom) for Apple with `type=10-K`, plus `start=10`, plus `dateb=20100101` | https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=0000320193&owner=include&output=atom&type=10-K&dateb=&count=10 (and the variants) | `sec/api/browse-edgar/cik-0000320193-type-10-K*.atom.xml` |
| R19 | Bulk `submissions.zip` headers (HEAD request) | https://www.sec.gov/Archives/edgar/daily-index/bulkdata/submissions.zip | `sec/api/bulk/submissions.zip.headers.txt` |
| R20 | Quarterly index files: 1994 Q1 `master.idx` headers, and the 2026 Q4 directory listing | https://www.sec.gov/Archives/edgar/full-index/1994/QTR1/master.idx, https://www.sec.gov/Archives/edgar/full-index/2026/QTR4/index.json | `sec/api/full-index/` |
| R21 | EDGAR full-text search queried by accession number (efts.sec.gov; **undocumented** API) | https://efts.sec.gov/LATEST/search-index?q=%220001140361-26-042798%22, https://efts.sec.gov/LATEST/search-index?q=%220000769993-12-000343%22 | `sec/api/efts/q-0001140361-26-042798.json`, `q-0000769993-12-000343.json` |
| R22 | Submissions for the reporting owner of Apple's Form 4 (CIK 1780525) | https://data.sec.gov/submissions/CIK0001780525.json | `sec/api/submissions/CIK0001780525.json` |
| R23 | Submissions for Goldman Sachs & Co. LLC (CIK 769993), with its one older page | https://data.sec.gov/submissions/CIK0000769993.json, https://data.sec.gov/submissions/CIK0000769993-submissions-001.json | `sec/api/submissions/CIK0000769993.json`, `CIK0000769993-submissions-001.json` |
| R24 | Submissions for the filing agent CIK 1140361 (EDGARFILINGS LTD) | https://data.sec.gov/submissions/CIK0001140361.json | `sec/api/submissions/CIK0001140361.json` |
| R25 | Submissions for Vanguard Group (CIK 102909); `recent` only, its 14 older pages not fetched | https://data.sec.gov/submissions/CIK0000102909.json | `sec/api/submissions/CIK0000102909.json` |
| R26 | Google Inc.'s 3 older submissions pages (CIK 1288776) | https://data.sec.gov/submissions/CIK0001288776-submissions-001.json (to `-003`) | `sec/api/submissions/CIK0001288776-submissions-00*.json` |
| R40 | Header variants: Netflix submissions with the declared User-Agent and gzip, without `Accept-Encoding`, with no User-Agent, and with a generic tool name; Apple 10-K header with curl's default User-Agent | https://data.sec.gov/submissions/CIK0001065280.json, https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/0000320193-26-000026.hdr.sgml | `sec/upstream/headers/` |
| R41 | Conditional requests: `If-Modified-Since` on `company_tickers.json`, `ticker.txt`, Netflix submissions and Apple's 10-K document; `If-None-Match` on `ticker.txt` | https://www.sec.gov/files/company_tickers.json, https://www.sec.gov/include/ticker.txt, https://data.sec.gov/submissions/CIK0001065280.json, https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/aapl-20260926.htm | `sec/upstream/conditional/` |
| R42 | data.sec.gov errors: unknown CIK (GET and HEAD), a CIK with letters, an unknown older page, an unknown XBRL concept, and a filing agent's CIK | https://data.sec.gov/submissions/CIK9999999999.json, …/CIK000000AAPL.json, …/CIK0000320193-submissions-999.json, …/CIK0001140361.json, https://data.sec.gov/api/xbrl/companyconcept/CIK0000320193/us-gaap/NoSuchConceptXyz.json | `sec/upstream/errors/data-*` |
| R43 | Archive and www.sec.gov errors: made-up accession (`index.json`, `-index.html`, `.txt` GET and HEAD), Apple's 10-K document under Amazon's CIK, an unknown CIK folder, unknown `/files/` and page paths | https://www.sec.gov/Archives/edgar/data/320193/000032019399999999/ (and the other URLs in `probes.tsv`) | `sec/upstream/errors/archive-*`, `sec/upstream/errors/www-*` |
| R44 | Daily-index directory listing for 2026 Q4, with each file's modification time | https://www.sec.gov/Archives/edgar/daily-index/2026/QTR4/index.json | `sec/upstream/daily-index-2026-QTR4-index.json` |
| R45 | `companyfacts.zip` headers (HEAD request) | https://www.sec.gov/Archives/edgar/daily-index/xbrl/companyfacts.zip | `sec/upstream/bulk/companyfacts.zip.headers.txt` |
| F1 | Apple 10-K `0000320193-26-000026` (submitted by Apple itself) | https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/ | `sec/archives/apple-10k-0000320193-26-000026/` |
| F2 | Apple 8-K `0001140361-26-042798` (submitted by an agent) | https://www.sec.gov/Archives/edgar/data/320193/000114036126042798/ | `sec/archives/apple-8k-0001140361-26-042798/` |
| F3 | Apple Form 4 `0001140361-26-045775` (insider filing, XSL path) | https://www.sec.gov/Archives/edgar/data/320193/000114036126045775/ | `sec/archives/apple-form4-0001140361-26-045775/` |
| F4 | Schedule 13G/A `0000102909-26-000630` (Vanguard about Apple) | https://www.sec.gov/Archives/edgar/data/320193/000010290926000630/ | `sec/archives/apple-13ga-0000102909-26-000630/` |
| F5 | Goldman Sachs 424B2 `0001193125-26-480347` | https://www.sec.gov/Archives/edgar/data/886982/000119312526480347/ | `sec/archives/gs-424b2-0001193125-26-480347/` |
| F6 | Apple 1996 10-K `0000320193-96-000023` (empty `primaryDocument`) | https://www.sec.gov/Archives/edgar/data/320193/000032019396000023/ | `sec/archives/apple-10k-0000320193-96-000023/` |
| F7 | Alphabet 8-K `0001193125-26-475973`, cover page with the securities table | https://www.sec.gov/Archives/edgar/data/1652044/000119312526475973/d91615d8k.htm | `sec/archives/alphabet-8k-0001193125-26-475973/primary-doc.htm` |
| F8 | Meta 8-K `0001628280-26-075541`, cover page | https://www.sec.gov/Archives/edgar/data/1326801/000162828026075541/meta-20261118.htm | `sec/archives/meta-8k-0001628280-26-075541/primary-doc.htm` |
| F9 | Goldman Sachs 8-K `0001193125-26-460732`, cover page | https://www.sec.gov/Archives/edgar/data/886982/000119312526460732/d187542d8k.htm | `sec/archives/gs-8k-0001193125-26-460732/primary-doc.htm` |
| F10 | Apple 10-K `0000320193-26-000026`: the remaining per-filing URLs (`index.xml`, `-index.html`, `-index-headers.html`, `.hdr.sgml`, `.txt` HEAD), the folder-less `-index.htm`, and tests under Amazon's CIK | https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/, https://www.sec.gov/Archives/edgar/data/320193/0000320193-26-000026-index.htm, https://www.sec.gov/Archives/edgar/data/1018724/000032019326000026/ | `sec/archives/apple-10k-0000320193-26-000026/` (`index.xml`, `filing-index.html`, `filing-index-headers.html`, `header.hdr.sgml`, `full-submission.headers.txt`, `filing-index-root-path.htm`, `*-under-unrelated-cik-1018724.*`) |
| F11 | Apple 8-K `0001140361-26-042798`: the remaining per-filing URLs, and tests under the agent's CIK and Meta's CIK | https://www.sec.gov/Archives/edgar/data/320193/000114036126042798/, https://www.sec.gov/Archives/edgar/data/1140361/000114036126042798/, https://www.sec.gov/Archives/edgar/data/1326801/000114036126042798/index.json | `sec/archives/apple-8k-0001140361-26-042798/` (`index.xml`, `filing-index.html`, `filing-index-headers.html`, `full-submission.headers.txt`, `filing-index-under-agent-cik.html`, `header-under-agent-cik.hdr.sgml`, `index-under-unrelated-cik-1326801.json`) |
| F12 | Form 4 `0000769993-12-000343` (Goldman Sachs on Facebook): header under three CIKs, the filing index page, and the primary document under Meta's and Goldman's CIKs (HEAD) | https://www.sec.gov/Archives/edgar/data/1326801/000076999312000343/0000769993-12-000343.hdr.sgml (also under `/data/886982/` and `/data/769993/`), https://www.sec.gov/Archives/edgar/data/1326801/000076999312000343/0000769993-12-000343-index.html | `sec/archives/meta-gs-form4-0000769993-12-000343/` |
| F13 | Schedule 13G `0000769993-05-000151` (Goldman Sachs on Netflix): header under three CIKs, and `.txt` HEAD under Netflix's | https://www.sec.gov/Archives/edgar/data/886982/000076999305000151/0000769993-05-000151.hdr.sgml (also under `/data/1065280/` and `/data/769993/`), https://www.sec.gov/Archives/edgar/data/1065280/000076999305000151/0000769993-05-000151.txt | `sec/archives/netflix-gs-sc13g-0000769993-05-000151/`; `header-under-cik-1065280.hdr.sgml` holds the 502 error page, not a header |
| F14 | Alphabet 10-K/A `0001193125-19-028757` (re-filed auditor's consent) | https://www.sec.gov/Archives/edgar/data/1652044/000119312519028757/d705307d10ka.htm | `sec/archives/alphabet-10ka-0001193125-19-028757/primary-doc.htm` |
| F15 | Meta 10-K/A `0001326801-16-000063` (Part III added) | https://www.sec.gov/Archives/edgar/data/1326801/000132680116000063/a1231201510-ka.htm | `sec/archives/meta-10ka-0001326801-16-000063/primary-doc.htm` |
| F16 | Google Inc.'s 2014 10-K `0001288776-15-000008`: primary document under Google's CIK and under Alphabet's (HEAD requests) | https://www.sec.gov/Archives/edgar/data/1288776/000128877615000008/goog2014123110-k.htm, https://www.sec.gov/Archives/edgar/data/1652044/000128877615000008/goog2014123110-k.htm | `sec/archives/google-10k-0001288776-15-000008/` |
| F17 | Alphabet's 8-K12B `0001193125-15-336577` (successor issuer to Google) | https://www.sec.gov/Archives/edgar/data/1652044/000119312515336577/d82837d8k12b.htm | `sec/archives/alphabet-8k12b-0001193125-15-336577/primary-doc.htm` |

**About the saved files**

- **The six companies' 54 submissions files in `sec/api/submissions/` are a frozen snapshot of 28 Nov 2026.** The API's tests read them through `test/fakes/saved-sec-data.ts`, and `test/fixtures/sec/snapshot.sha256` holds their SHA-256 checksums, so a changed file fails the tests. Never re-fetch them in place: fetch into a new folder (see "How to reproduce").
- Files ending `.headers.txt` hold only the response headers of a HEAD request. They were used for filing documents (Apple's 10-K filing is about 10 MB in total), so each URL could be checked without downloading it.
- SEC's short-lived bot-management `Set-Cookie` headers were removed from those files; all other files are exactly as received.
- R40–R43 were made with [`scripts/probe-upstream.sh`](scripts/probe-upstream.sh), because they needed headers `fetch.sh` doesn't send. They're listed in a second manifest, [`sec/upstream/probes.tsv`](sec/upstream/probes.tsv), with the same columns as `sources.tsv`. Each body has its response headers next to it in `<file>.headers.txt` (minus `Set-Cookie`). Files ending `.head` are HEAD requests and have only a headers file. Bodies are saved decoded, except the `declared-no-gzip` probe, which is saved as received.
- `cik-lookup-data.first-20000-bytes.txt` is a partial download. The server applied the Range request to the gzip-compressed bytes, so after decompression the file holds about 57 KB of text, and its last line may be cut off.
- Counts in this document come from [`scripts/inspect-submissions.sh`](scripts/inspect-submissions.sh) and [`scripts/inspect-tickers.sh`](scripts/inspect-tickers.sh), which read only the saved files.

## How to reproduce

SEC requires a contact in the User-Agent, so set your own first:

```bash
export SEC_USER_AGENT="Your Name you@example.com"
```

Fetch any URL into a new folder under `investigation/sec/` (add `--head` for headers only). Don't write into `api/submissions/`: it's the frozen snapshot that the tests read, and `test/fixtures/sec/snapshot.sha256` checks it.

```bash
investigation/scripts/fetch.sh "https://data.sec.gov/submissions/CIK0000320193.json" api/refetch/CIK0000320193.json
```

Re-print every count used above from the saved files:

```bash
investigation/scripts/inspect-submissions.sh
```

```bash
investigation/scripts/inspect-tickers.sh
```

```bash
python3 -I investigation/scripts/inspect-filing-history.py
```

```bash
python3 -I investigation/scripts/inspect-accessions.py
```

```bash
python3 -I investigation/scripts/inspect-upstream.py
```

```bash
python3 -I investigation/scripts/inspect-amendments.py
```

```bash
python3 -I investigation/scripts/inspect-filing-roles.py
```

```bash
python3 -I investigation/scripts/inspect-predecessor.py
```

`scripts/probe-upstream.sh` re-runs the header, conditional-request and error probes. Note that two of its requests deliberately leave out the declared User-Agent.

Download every older submissions page listed in the main files of a folder. Fetch the six companies' main files into that folder first; then it's 48 requests. The script refuses to write into the frozen snapshot, `api/submissions/`.

```bash
investigation/scripts/fetch-submission-pages.sh api/refetch
```
