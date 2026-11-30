# Decisions

What the Filings API is, the main decisions behind it, what it leaves out, and what comes next. Each decision links to its evidence:

- K-numbers point to [the implementation quirks](investigation/implementation-quirks.md).
- Q-numbers and decided questions such as #13 point to [the SEC EDGAR findings](investigation/sec-edgar-findings.md).
- P-numbers point to the contract details in [PLAN.md](PLAN.md), which also has every story with its acceptance criteria.

## What's built

- **Three read-only endpoints under `/v1`:** a company by ticker, a company's filings with form and date filters and cursor pagination, and a filing by accession number. The OpenAPI document is at `/docs`.
- **The full history of six companies,** Apple, Meta, Alphabet, Amazon, Netflix and Goldman Sachs: 113,738 filings from 54 SEC files, loaded into memory at startup in about 12 s.
- **RFC 9457 problems with seven codes,** an `X-Request-Id` on every response, and JSON logs.
- **198 unit and e2e tests** on SEC responses saved on 28 Nov 2026. No test reaches the network. CI runs lint, the format check, typecheck, the tests and the build.

## Main decisions

### Data

- **Everything is in memory, loaded before the server listens.** SEC has no filtering, sorting or paging ([K28](investigation/implementation-quirks.md#k28-sec-does-no-filtering-sorting-or-paging-and-silently-ignores-query-parameters)), so the API does all three, and no request waits for SEC ([#3](investigation/sec-edgar-findings.md#open-questions-not-answered-yet)). If a file still fails after its retries, the app doesn't start, so it never serves part of a company.
- **The data stays literal.** Names, form types and dates come as SEC sends them. SEC's `""` becomes `null` for `reportDate` and `primaryDocumentUrl` ([K20](investigation/implementation-quirks.md#k20-reportdate-is-an-empty-string-not-null-for-most-filings), [K25](investigation/implementation-quirks.md#k25-primarydocument-is-empty-for-661-filings-from-19942000)). Any normalisation could produce wrong data, and behaviour such as aliases can be added later without breaking clients.
- **Tickers and forms are trimmed, uppercased and matched exactly** ([K3](investigation/implementation-quirks.md#k3-ticker-case-differs-between-sec-files-and-users-type-any-case), [K32](investigation/implementation-quirks.md#k32-form-types-are-free-text-amendments-and-variants-are-separate-values)). So `aapl` finds Apple, but `FB`, `GS.PA` and `10-K/A` for `10-K` don't match ([#1](investigation/sec-edgar-findings.md#open-questions-not-answered-yet), [#7](investigation/sec-edgar-findings.md#open-questions-not-answered-yet), [#8](investigation/sec-edgar-findings.md#open-questions-not-answered-yet)). Exact rules are predictable, and an alias table would be the API's own taxonomy to maintain.
- **A company's list holds everything SEC lists under its CIK,** including filings others made about it ([#2](investigation/sec-edgar-findings.md#open-questions-not-answered-yet), [K36](investigation/implementation-quirks.md#k36-a-companys-list-includes-filings-others-made-about-it-and-the-row-doesnt-say-who-filed)). The JSON doesn't say who filed, so a split would need each filing's header.
- **The sort is explicit:** `filingDate`, then `acceptanceDateTime`, then `accessionNumber`, all descending. SEC doesn't document its order, and 766 pairs tie on the first two keys ([K30](investigation/implementation-quirks.md#k30-the-filing-order-is-undocumented-and-sorting-by-acceptance-time-alone-is-wrong), [K31](investigation/implementation-quirks.md#k31-many-filings-tie-on-date-and-acceptance-time-a-third-sort-key-is-needed)). A test shows the sort reproduces SEC's order for all 113,738 filings.
- **Each filing has one document URL, built with the lowest supported CIK, compared as numbers** ([#13](investigation/sec-edgar-findings.md#open-questions-not-answered-yet), [K34](investigation/implementation-quirks.md#k34-one-accession-number-can-be-in-two-of-the-six-companies-lists)). 4 filings are listed under two companies, and a fixed rule gives them the same URL in every endpoint. The URL uses the unpadded CIK ([K23](investigation/implementation-quirks.md#k23-the-cik-in-an-archive-path-must-be-a-partys-cik-and-wrong-ciks-can-still-return-200)) and is `null` without a primary document ([#25](investigation/sec-edgar-findings.md#open-questions-not-answered-yet)).
- **A request reads one snapshot.** Endpoints call `FilingStore.current()` once, so a later refresh can't mix old and new data in one response.

### API

- **Pagination uses a cursor that holds a sort key, not an offset.** The cursor holds a version, the CIK, the filters and the last filing's key, and the next page starts after that key. So a walk never repeats or skips a filing when data changes, and a cursor still works after a restart ([#24](investigation/sec-edgar-findings.md#open-questions-not-answered-yet)).
- **The client repeats the first page's filters with the cursor.** The URL then shows what the page holds. A cursor that doesn't fit gets a 400 that names the filters it expects. `limit` is 1 to 100, 20 by default, and may change between pages ([P10](PLAN.md#details-this-plan-fixes)).
- **Invalid input fails with a 400 instead of being guessed at.** An unknown query parameter fails on every endpoint, so a typo never returns an unfiltered list. `limit` must be a plain whole number, dates must be real calendar dates, and an accession number must have its dashes ([#15](investigation/sec-edgar-findings.md#open-questions-not-answered-yet), [K9](investigation/implementation-quirks.md#k9-accession-numbers-appear-with-and-without-dashes)).
- **Every error is an RFC 9457 problem with a `code` and a `requestId`.** The seven codes are part of the contract, so codes are only ever added. `type` stays `about:blank`, and `code` tells errors apart ([P7](PLAN.md#details-this-plan-fixes), [P11](PLAN.md#details-this-plan-fixes)). There's no 502, because no endpoint reaches SEC.
- **The server creates the `X-Request-Id`, and ignores the client's.** The same id is in the response, the problem body and the logs, and a client can't inject values into the logs ([P8](PLAN.md#details-this-plan-fixes)).
- **Every success response has a `data` envelope,** so metadata can be added later as a sibling key without breaking clients ([P3](PLAN.md#details-this-plan-fixes)).

### SEC access

- **The User-Agent comes from `SEC_USER_AGENT`, which is required at startup** ([K40](investigation/implementation-quirks.md#k40-a-declared-user-agent-is-required-and-enforcement-differs-by-host)). SEC blocks undeclared clients, and the contact never appears in the code.
- **One limiter starts requests at least 1000/N ms apart,** where N is `SEC_MAX_REQUESTS_PER_SECOND` (5 by default, 10 at most). SEC allows 10 per second per IP address and sends no rate-limit headers ([K41](investigation/implementation-quirks.md#k41-10-requests-per-second-across-all-machines-no-rate-limit-headers-and-transient-5xx)). The limit applies to one process.
- **Short failures are retried:** 3 attempts, with waits of 1 s and 2 s and a 10 s timeout each, for network errors, timeouts and 5xx answers ([#23](investigation/sec-edgar-findings.md#open-questions-not-answered-yet), [K41](investigation/implementation-quirks.md#k41-10-requests-per-second-across-all-machines-no-rate-limit-headers-and-transient-5xx), [K42](investigation/implementation-quirks.md#k42-secs-error-responses-arent-json-and-a-200-doesnt-mean-company)). Retries go through the limiter, so they count toward the limit. A 403 or 404 isn't retried.

### Tooling and configuration

- **Node 26,** the Active LTS line until 2027-10-20, and **TypeScript 6.0, not 7.** The Nest CLI, `@nestjs/swagger`, ts-jest and typescript-eslint accept nothing newer than 6.0.
- **NestJS 12 as CommonJS, tested with Jest.** A spike showed that Jest 30.5 loads Nest 12's ESM-only packages with `--experimental-vm-modules`. ts-jest needs `isolatedModules`, which skips type-checking, so `npm run typecheck` runs `tsc`.
- **No `@nestjs/config`.** Its `forRoot()` validates on import and reads `.env` from the working directory, so tests couldn't skip it, and a developer's `.env` would leak into tests. Instead, `loadEnvFile()` lets the shell win, `parseConfig()` reports every problem at once, and `AppModule.forRoot(config)` takes the result.
- **Tests read the SEC responses saved during the investigation, through one helper.** The files are frozen and checked by checksum, and the helper reads only the six companies' files. A setup file makes `fetch` fail in every test.

## What's skipped

- **Refreshing the data while the app runs.** The data is as of startup.
- **A database or a persistent cache.** The data fits in memory, and a restart reloads it in about 12 s.
- **Serving requests before the load finishes,** and the 502 that a request reaching SEC would then need.
- **Google Inc.'s filings before 2015 in Alphabet's history** ([Q23](investigation/sec-edgar-findings.md#q23-should-alphabets-history-include-google-incs-filings-from-before-2015-what-would-it-take-re-check-of-q8)). SEC doesn't link the two CIKs, and Google's 2014 10-K, for one, loads only under Google's CIK.
- **Aliases and looser matching:** ticker aliases such as `GS.PA`, several `form` values per request, and amendments included with their form.
- **More fields:** `acceptanceDateTime`, each filing's parties and their roles ([#14](investigation/sec-edgar-findings.md#open-questions-not-answered-yet)), and a company's own copy of a shared filing.
- **The 18-digit accession number without dashes,** and signed cursors. A forged cursor can only choose where a page of the same public list starts.

## What's next

1. **Refresh the data periodically (S27).** PLAN.md holds a draft of it, but it isn't defined yet. Its details, including the interval's default, are still to be decided.
2. **Then, from the ideas in PLAN.md's "Later" section,** each of which adds to the API without breaking clients:
   - a database or a persistent cache behind `FilingStore`;
   - `GET /v1/companies/{ticker}/filings/{accessionNumber}` for one company's copy of a filing ([#13](investigation/sec-edgar-findings.md#open-questions-not-answered-yet));
   - `acceptanceDateTime` as a response field ([#5](investigation/sec-edgar-findings.md#open-questions-not-answered-yet));
   - several `form` values in one request;
   - starting to listen before the load finishes, with a 502 code such as `SEC_UNAVAILABLE`.
