# SEC EDGAR: findings before building the Filings API

Investigation date: 28 Nov 2026. This was read-only exploration: no application code was written.

Every response used is saved under [`sec/`](sec/). [`sec/sources.tsv`](sec/sources.tsv) lists each saved file with its source URL, final URL after redirects, HTTP status, size and fetch time. The IDs in brackets ([D1], [R3], …) point to the [Sources](#sources) table at the end.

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

---

## Q1. What is a company?

**Answer:** In EDGAR, a "company" is a filer (SEC also uses "entity"). Every filer gets a **Central Index Key (CIK)** when it signs up to file. CIKs are unique and never reused [D4]. Corporations, funds and individual people all get CIKs [D4, D5, D6]. The submissions API returns one JSON document per CIK, with the entity's current name, former names, tickers and exchanges [D1].

| Finding | Source | Status |
|---|---|---|
| A CIK is assigned when a filer signs up, stays with that filer, and is never recycled. | D4 | Verified (docs) |
| People and funds have CIKs too, not only companies. | D4, D5, D6 | Verified (docs) |
| The six companies and their CIKs: Apple `320193`, Meta `1326801`, Alphabet `1652044`, Amazon `1018724`, Netflix `1065280`, Goldman Sachs `886982`. All six have `entityType: "operating"`. | R1, R2, R3 | Verified (data) |
| A company's details come from `https://data.sec.gov/submissions/CIK##########.json`, where the CIK is padded to 10 digits with leading zeros. | D1, R3 | Verified (docs + data) |
| Names change but the CIK does not. Meta's `formerNames` includes "Facebook Inc"; Apple's includes "APPLE COMPUTER INC". The CIK is the stable key; the name and ticker are not. | D4, R3 | Verified (docs + data) |
| Names are "EDGAR conformed" and inconsistent in case, e.g. "Apple Inc." versus "AMAZON COM INC" and "GOLDMAN SACHS GROUP INC". | D2, R1, R3 | Verified (docs + data) |
| The CIK's type changes between files: a zero-padded **string** in submissions (`"cik": "0000320193"`), an **integer** in `company_tickers.json` (the field is `cik_str`, but holds a number) and in `company_tickers_exchange.json`. | R1, R2, R3 | Verified (data) |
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
| Older pages have the same column arrays as `recent`, as top-level keys (no `filings` wrapper). Checked for Apple and Goldman page 001. | R4 | Verified (data), 2 of 48 pages checked |
| No filing appeared in both `recent` and page 001 (Apple, Goldman). | R4 | Verified (data), 2 pages checked |
| `filingTo` in `filings.files` is not exact: Goldman page 001 says `2025-11-24` but contains 128 filings dated `2025-11-25`. | R3, R4 | Verified (data), 1 page |
| Rows are ordered newest `filingDate` first. Rows on the same day are ordered newest `acceptanceDateTime` first. True in all six `recent` arrays and both older pages. SEC doesn't document this ordering. | R3, R4 | Verified (data) |
| **A company's filing list includes filings made by other parties about it.** Apple's list includes a Form 4 filed by an insider (header: `REPORTING-OWNER` is the insider, `ISSUER` is Apple) and a Schedule 13G/A filed by Vanguard (header: `FILED-BY` Vanguard, `SUBJECT-COMPANY` Apple). | F3, F4 | Verified (data) |
| So most of each list is not 10-K/10-Q/8-K. Insider forms `4` and `144` dominate Apple, Amazon, Netflix, Meta and Alphabet. For Goldman, 15,468 of 16,719 are `424B2` prospectus supplements. | R3 | Verified (data) |
| `reportDate` is `""` (empty, not `null`) for many forms, e.g. `424B2`, `144`, `FWP`, `S-8`, `SCHEDULE 13G`, `8-A12B`. It was always set for `10-K`, `10-Q`, `8-K`, `8-K/A`, `3`, `4` and `5`. `DEF 14A` had both. | R3 | Verified (data) |
| Form type names changed over time and both versions appear, e.g. `SC 13G/A` (older) and `SCHEDULE 13G/A` (newer). | R3 | Verified (data) |
| `primaryDocument` was set for every recent filing, but **empty for 109 of Apple's 1,278 older filings**, including its 1994–1996 10-Ks. | R3, R4 | Verified (data) |
| **Primary document link:** `https://www.sec.gov/Archives/edgar/data/{CIK}/{accession number without dashes}/{primaryDocument}`. This returned HTTP 200 for a 10-K, an 8-K, a Form 4, a 13G/A and a 424B2. The CIK can be unpadded or padded. | D4, F1–F5 | Verified (docs + data) |
| The CIK in that link must be the **company's** CIK. The same 8-K under the filing agent's CIK (`1140361`) returned **404**. | F2 | Verified (data) |
| For forms filed as XML, `primaryDocument` includes a rendering folder, e.g. `xslF345X06/form4.xml`. That path returns a readable HTML page; without the folder you get the raw XML. | R3, F3 | Verified (data) |
| When `primaryDocument` is empty (old filings), the filing index page `.../{CIK}/{accession}-index.html` and the full text `.../{CIK}/{accession}.txt` still work (both 200 for Apple's 1996 10-K). | D4, F6 | Verified (docs + data), 1 filing |
| `acceptanceDateTime` in the JSON is UTC. The 8-K header says `20261109163040` (US Eastern time), and the JSON says `2026-11-09T21:30:40.000Z`. | R3, F2 | Verified (data), 1 example |
| `filingDate` is a calendar date with no time zone; presumably US Eastern. | R3 | Assumption |
| Each filing folder has an `index.json` listing its documents. | D4, F1, F2, F6 | Verified (docs + data) |
| Other fields per filing: `act`, `fileNumber`, `filmNumber`, `items` (8-K item codes such as `"8.01,9.01"`), `core_type`, `size`, `isXBRL`, `isInlineXBRL`, `isXBRLNumeric` and `primaryDocDescription`. | R3, F2 | Verified (data) |

## Q3. What is a ticker?

**Answer:** A ticker is the short symbol a **security** trades under on an exchange (e.g. `AAPL` on Nasdaq). None of the SEC pages I fetched define it. They only tell users to search EDGAR by "name or ticker symbol" [D7]. SEC's investor glossary page returned no definition in its HTML [D9]. So this general definition is an **assumption** (common market knowledge). How EDGAR maps tickers to companies is verified:

| Finding | Source | Status |
|---|---|---|
| SEC publishes `company_tickers.json` (ticker, CIK, name) and `company_tickers_exchange.json` (CIK, name, ticker, exchange). SEC updates them periodically but **does not guarantee accuracy or scope**. | D2, D4, R1, R2 | Verified (docs + data) |
| `company_tickers.json` is an object keyed `"0"`, `"1"`, …, holding `{cik_str, ticker, title}`. `company_tickers_exchange.json` is `{fields, data}`, where `data` is a list of rows. Both have 10,400 rows. | R1, R2 | Verified (data) |
| **A ticker belongs to a security, not a company, so one CIK can have several:** Alphabet has `GOOGL, GOOG, GOOGM, GOOGN`, Meta `META, METAM` and Goldman `GS, GSCE, GS-PA, GS-PC, GS-PD`. Across the map, 1,435 CIKs have more than one ticker. | R2, R3 | Verified (data) |
| No ticker in the map points to more than one CIK. | R2 | Verified (data) |
| Tickers are uppercase. 533 contain characters other than letters, using a dash for share classes and series, e.g. `BRK-B`, `GS-PA`. | R2 | Verified (data) |
| Tickers change: Meta's former name is "Facebook Inc", and the old ticker `FB` is no longer in the map. | R2, R3 | Verified (data) |
| The submissions JSON has its own `tickers` and `exchanges` arrays, and they matched the ticker map for all six companies. | R2, R3 | Verified (data) |
| Some exchange values are `null` (157 rows); others include `OTC` and `CBOE`. | R2 | Verified (data) |
| What `GOOGM`, `GOOGN`, `METAM` and `GSCE` are (probably notes or other non-common-stock securities). | none | Assumption, not checked |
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
| **SEC has no documented endpoint to fetch a filing by accession number alone.** The data.sec.gov APIs are per CIK (submissions) plus XBRL data [D1], and archive paths need a CIK [D4]. | D1, D4 | Verified (docs) |
| No accession number is shared between the six companies' recent lists. | R3 | Verified (data), recent only |
| A filing with several parties could be listed under more than one of the six companies (e.g. co-registrants, or one of the six filing a 13G on another). This wasn't seen, and older pages weren't checked. | none | Assumption |

---

## Access rules for the SEC APIs

| Finding | Source | Status |
|---|---|---|
| data.sec.gov needs no authentication or API key. | D1 | Verified (docs) |
| **A declared User-Agent is required:** SEC's sample is `Sample Company Name AdminContact@<sample company domain>.com`. A generic name or an empty User-Agent got **HTTP 403**; with a name and email, requests succeeded. | D2, D10 | Verified (docs + data) |
| The 403 page is titled "Request Rate Threshold Exceeded", but the very first request of the session already got it, so the title doesn't mean a rate limit was hit. | D10 | Verified (data) |
| The limit is **10 requests per second per user**, counted across all machines. SEC may block IP addresses that send too many. | D2, D3 | Verified (docs) |
| Behaviour above the rate limit (status code, block duration) | none | Assumption, deliberately not tested |
| The submissions data updates in real time, typically less than a second after a filing is published. A nightly `submissions.zip` (around 3:00 a.m. ET) holds all filers. | D1 | Verified (docs) |
| data.sec.gov doesn't support CORS. That only matters for browsers, not for a server-side API. | D1 | Verified (docs) |
| Responses are gzip-compressed JSON. The submissions response had no `Cache-Control`, `ETag`, `Last-Modified` or rate-limit headers. Archive documents do send `Last-Modified`. | R5, F1 | Verified (data), 1 response each |
| SEC doesn't provide technical support for scripted downloading. | D1, D2 | Verified (docs) |

## Open questions (not answered yet)

1. Should the form-type filter include amendments? Should `10-K` also match `10-K/A`? This is an API design choice; the data treats them as different strings.
2. Which filings should "a company's filings" mean: everything EDGAR lists under the CIK (including insider Form 4s and third-party 13Gs) or only filings the company submitted itself? The JSON doesn't say who filed; that's only in each filing's header.
3. Should the API load all older pages? For Goldman that's 39 extra requests and about 95k filings.
4. What are `GOOGM`, `GOOGN`, `METAM` and `GSCE`, and should looking them up return the company?
5. Are the 46 unchecked older pages shaped like the 2 that were checked?
6. EDGAR full-text search (`efts.sec.gov`) isn't on SEC's API page and wasn't explored as a way to look up an accession number.

## What this suggests for the three endpoints

These are inferences from the findings above, not decisions.

- **Look up a company by ticker:** go from ticker to CIK using `company_tickers.json`, then load the company's details from submissions. Accept any of a company's tickers (`GOOG` and `GOOGL` both mean Alphabet), ignore case, and treat the CIK, not the ticker, as the company's identity.
- **List filings:** combine `recent` with the older pages. Filter on `form` and on `filingDate` for the date range. Return `reportDate` as `null` when SEC sends `""`. Build the document URL from the company's CIK, and handle an empty `primaryDocument`. Sort explicitly rather than relying on SEC's undocumented order.
- **Get a filing by accession number:** SEC has no upstream lookup, so the API needs its own index from accession number to filing, built from the data it loads. The accession number can't tell you which company the filing belongs to.
- **Calling SEC:** take the User-Agent from config, never from code. Stay under 10 requests per second. Treat a 403 as "blocked or undeclared", not necessarily a rate limit.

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
| D8 | Forms index (official form titles; not cited above) | https://www.sec.gov/submit-filings/forms-index | `sec/docs/forms-index.html` |
| D9 | Investor.gov glossary, "ticker symbol" (no definition text in the HTML; fetched with a generic User-Agent) | https://www.investor.gov/introduction-investing/investing-basics/glossary/ticker-symbol | `sec/docs/investor-gov-ticker-symbol.html` |
| D10 | 403 block page returned for a generic User-Agent | https://www.sec.gov/search-filings/edgar-application-programming-interfaces | `sec/docs/blocked-403-generic-user-agent.html` |
| D11 | EDGAR Search Assistance (navigation only; used to find D6 and D7) | https://www.sec.gov/search-filings/edgar-search-assistance | `sec/docs/edgar-search-assistance.html` |
| R1 | Ticker to CIK map | https://www.sec.gov/files/company_tickers.json | `sec/api/company_tickers.json` |
| R2 | Ticker to CIK map with exchange | https://www.sec.gov/files/company_tickers_exchange.json | `sec/api/company_tickers_exchange.json` |
| R3 | Submissions for the six CIKs | https://data.sec.gov/submissions/CIK##########.json | `sec/api/submissions/CIK0000320193.json`, `CIK0001326801.json`, `CIK0001652044.json`, `CIK0001018724.json`, `CIK0001065280.json`, `CIK0000886982.json` |
| R4 | Older submissions pages (Apple, Goldman Sachs) | https://data.sec.gov/submissions/CIK##########-submissions-001.json | `sec/api/submissions/CIK0000320193-submissions-001.json`, `CIK0000886982-submissions-001.json` |
| R5 | Submissions response headers (HEAD request) | https://data.sec.gov/submissions/CIK0000320193.json | `sec/api/submissions/CIK0000320193.headers.txt` |
| F1 | Apple 10-K `0000320193-26-000026` (submitted by Apple itself) | https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/ | `sec/archives/apple-10k-0000320193-26-000026/` |
| F2 | Apple 8-K `0001140361-26-042798` (submitted by an agent) | https://www.sec.gov/Archives/edgar/data/320193/000114036126042798/ | `sec/archives/apple-8k-0001140361-26-042798/` |
| F3 | Apple Form 4 `0001140361-26-045775` (insider filing, XSL path) | https://www.sec.gov/Archives/edgar/data/320193/000114036126045775/ | `sec/archives/apple-form4-0001140361-26-045775/` |
| F4 | Schedule 13G/A `0000102909-26-000630` (Vanguard about Apple) | https://www.sec.gov/Archives/edgar/data/320193/000010290926000630/ | `sec/archives/apple-13ga-0000102909-26-000630/` |
| F5 | Goldman Sachs 424B2 `0001193125-26-480347` | https://www.sec.gov/Archives/edgar/data/886982/000119312526480347/ | `sec/archives/gs-424b2-0001193125-26-480347/` |
| F6 | Apple 1996 10-K `0000320193-96-000023` (empty `primaryDocument`) | https://www.sec.gov/Archives/edgar/data/320193/000032019396000023/ | `sec/archives/apple-10k-0000320193-96-000023/` |

**About the saved files**

- Files ending `.headers.txt` hold only the response headers of a HEAD request. They were used for filing documents (Apple's 10-K filing is about 10 MB in total), so each URL could be checked without downloading it.
- SEC's short-lived bot-management `Set-Cookie` headers were removed from those files; all other files are exactly as received.
- Counts in this document come from [`scripts/inspect-submissions.sh`](scripts/inspect-submissions.sh), which reads only the saved files.

## How to reproduce

SEC requires a contact in the User-Agent, so set your own first:

```bash
export SEC_USER_AGENT="Your Name you@example.com"
```

Fetch any URL into `investigation/sec/` (add `--head` for headers only):

```bash
investigation/scripts/fetch.sh "https://data.sec.gov/submissions/CIK0000320193.json" api/submissions/CIK0000320193.json
```

Re-print every count used above from the saved files:

```bash
investigation/scripts/inspect-submissions.sh
```
