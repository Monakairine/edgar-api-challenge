# Decisions

This note records the decisions behind the Filings API, each with its reason. It grows with each story. Story S26 in [PLAN.md](PLAN.md) completes it with what's built, what's skipped and what's next.

How SEC EDGAR behaves, and the API contract that follows from it, are in [investigation/sec-edgar-findings.md](investigation/sec-edgar-findings.md).

## Tooling

- **Node 26.** It's the Active LTS line until 2027-10-20.
- **NestJS 12 as CommonJS, tested with Jest.**
  - NestJS 12 publishes its packages as ESM only. A CommonJS project loads them through Node's `require(esm)`.
  - A spike on Node 26.13 showed what Jest 30.5 needs to load them in tests: the flag `--experimental-vm-modules`. Without it, the e2e test fails with Jest's "require of ES module" error.
  - The `test` script passes that flag and hides Node's warning about it.
- **ts-jest with `isolatedModules: true`.**
  - ts-jest supports `module: nodenext` only in that mode. With `isolatedModules: false`, it warns that the setup is unsupported (TS151002).
  - In that mode ts-jest doesn't type-check, so a type error in a test still passes. The spike confirmed this.
  - `npm run typecheck` runs `tsc --noEmit` over `src/` and `test/` to catch those errors.
- **TypeScript 6.0, not 7.** The Nest CLI pins TypeScript `~6.0.2`, and `@nestjs/swagger`, ts-jest and typescript-eslint accept nothing newer than 6.0.
- **ESLint with typescript-eslint's type-checked rules.**
  - The rules include `no-floating-promises` and `no-unsafe-*`. NestJS 12's project generator sets up oxlint instead, and this project keeps ESLint.
  - `consistent-type-imports` stays off. Nest reads constructor parameter types at runtime, and an `import type` would erase them.
  - `no-unused-vars` allows an argument whose name starts with `_`. A handler declares its query DTO so the validation pipe checks the query, even when it reads no parameter.
- **Scarf's install analytics are off** (`"scarfSettings": { "enabled": false }` in `package.json`). `@nestjs/swagger` depends on `swagger-ui-dist`, which depends on `@scarf/scarf`. Its install script reports each install to Scarf. The setting stops it for anyone who installs the project. npm's `allowScripts` check also holds the script back, but not every npm version has that check.
- **Prettier** formats code and JSON. Markdown is excluded, because Prettier would realign every table in the documents.

## Configuration

- **Three steps, each with one owner:**
  1. `loadEnvFile()` reads `.env` with Node's `util.parseEnv` and copies only the variables that aren't already set. So the shell's environment wins, as with Node's `--env-file`.
  2. `parseConfig()` validates every variable and returns a typed `AppConfig`. If any is wrong, it throws one error that lists them all.
  3. `AppModule.forRoot(config)` provides that `AppConfig` to every module.
- **No `@nestjs/config`.**
  - Its `forRoot()` validates as soon as `app.module.ts` is imported, and reads `.env` from the working directory. So tests couldn't skip it, CI without `SEC_USER_AGENT` would fail, and a developer's real `.env` would leak into tests.
  - Here, tests pass a fixed `AppConfig` and never read `.env`.
- **The loader's precedence is the app's own code, not Node's `process.loadEnvFile()`.** Jest gives each test file its own `process.env`, so a test couldn't observe what `process.loadEnvFile()` writes. Taking the target object as a parameter makes the precedence rule testable.
- **`bootstrap()` creates the app with `abortOnError: false`.** By default, Nest calls `process.abort()` when startup fails, which ends the process with exit code 134. With the option off, `bootstrap()` logs the error and sets exit code 1.
- **`SEC_USER_AGENT` must contain something shaped like an email address,** because SEC asks for a contact. The app doesn't check that the address is real.
- **An empty optional variable, such as `PORT=`, means "use the default",** the same as leaving it out.
- **`AppConfig` is an abstract class,** so Nest can use it as the injection token without `@Inject()`. `SecClient` (S08) follows the same pattern.

## Requests

- **Every response carries an `X-Request-Id`, a UUID the server creates.**
  - It ignores any id the client sends. A client's value would go into the logs unchecked, and two clients could send the same one.
  - The response header is the only place the id is kept. Later code, such as error responses and logs, reads it back from there.
  - `configureApp()` registers the middleware with `app.use()` before anything else, so unknown routes and errors get an id too.
- **One global validation pipe checks each endpoint's query DTO** (`src/common/query-validation.ts`). It uses Nest's `ValidationPipe`, with `class-validator` and `class-transformer`.
  - It rejects any parameter the DTO doesn't declare, with a 400 `INVALID_QUERY`. So a typo such as `fom=10-K` fails, instead of returning an unfiltered list.
  - **Every endpoint declares a query DTO,** even one that takes no parameter. The two lookups declare `NoQuery`, an empty DTO in `src/common/no-query.ts`. Without a DTO, the pipe has nothing to check, and unknown parameters pass.
  - **`errors[]` has one entry per broken rule,** with the parameter's name. An unknown parameter gets the message "x isn't a parameter of this endpoint." Other rules keep class-validator's message.
  - The only validated input is a GET's query, so every validation error is an `INVALID_QUERY`.

## Logs

- **Structured JSON, one object per line,** so a log platform can index the logs in production.
  - Nest's built-in `ConsoleLogger` does it with `json`, `structuredParams` and `flattenParams`, so there's no extra dependency. A check on Nest 12 confirmed the options behave as documented.
  - `bootstrap()` installs the logger before it parses the configuration, so even a configuration error is JSON.
- **One entry per request,** with `requestId`, `method`, `path`, `query`, `status` and `durationMs`.
  - It's written when the response finishes.
  - The query is logged in full, because no parameter carries personal data.
- **A 500 adds an error entry with the error nested as `error: { name, message, stack }`.** With `flattenParams`, Nest drops any field whose name clashes with its own, such as `message`. A check confirmed it, so the error can't sit at the top level.
- **A 4xx gets no error entry.** It's the client's mistake, and its request entry already records the status.
- **Tests use the same `createLogger()`.** By default, `createTestApp()` prints only warnings and errors, to keep test output readable. The log tests turn every level on and capture the output.

## SEC data

- **One strict parser turns SEC's JSON into typed rows** (`src/sec/submissions-mapper.ts`).
  - It pivots SEC's column arrays into one row per filing (K11), and reads older pages, whose columns sit at the top level (K12).
  - A missing field, a wrongly typed value, or columns of different lengths fail with a `SecResponseError` that names the file and the field. A row never gets `undefined` values.
  - It accepts all 54 saved files of the six companies, 113,738 filings in all.
- **`""` becomes `null` only for `reportDate` and `primaryDocument`** (K20, K25), the two fields the API returns as nullable. Other fields keep SEC's value.
- **CIKs lose their padding at the boundary.** SEC sends `"0000320193"`, and the app uses `"320193"`, the form archive URLs use (K2).
- **Page file names must match `CIK##########-submissions-###.json`,** because the SEC client builds request URLs from them.
- **`HttpSecClient` calls SEC the way SEC requires** (`src/sec/http-sec-client.ts`).
  - It sends the `User-Agent` from `SEC_USER_AGENT` (K40), and asks for gzip. Node's `fetch` would otherwise send `User-Agent: node`.
  - It pads the CIK to 10 digits for data.sec.gov (K1).
  - It decides by status code only, because SEC's error bodies are XML or HTML (K42):
    - 200 gives the JSON, or a `SecResponseError` if the body isn't JSON;
    - 404 gives a `SecNotFoundError`;
    - 403 gives a `SecForbiddenError`, meaning blocked or undeclared, not necessarily the rate limit;
    - anything else gives a `SecRequestError` with the status.
- **Every request to SEC goes through one `RateLimiter`.**
  - It starts requests at least 1000/N ms apart, where N is `SEC_MAX_REQUESTS_PER_SECOND` (default 5). So no one-second window holds more than N starts. SEC allows 10 per IP address and sends no rate-limit headers (K41).
  - Spacing the starts is simpler than counting a sliding window, and gives the same bound.
  - Requests wait in a queue, so they start in arrival order, and a failed request doesn't break the pacing.
  - The limit applies to one process.
  - The limiter takes a `Clock` (`now` and `sleep`), so its tests run on a fake clock in no time.
- **Short SEC failures are retried (K41).**
  - **What's retried:** network failures (`TypeError`), a 10 s timeout per attempt (`AbortSignal.timeout`, a `TimeoutError`), and 5xx answers.
  - **How:** 3 attempts in total, with waits of 1 s and then 2 s. Every attempt goes through the rate limiter, so retries count toward the limit.
  - **What isn't:** 403 and 404, and any other thrown error, which passes through unchanged. That includes the tests' no-network guard, so its message is never hidden.
  - **When attempts run out:** the client throws a `SecUnavailableError` with the URL, the number of attempts and the last cause. Only the startup load can meet it, and it stops the app, so no endpoint returns a 502.
  - **Transient errors are recognised by `name`, not `instanceof`.** Under Jest, an error created by Node's internals, such as `fetch`'s `TypeError`, comes from another realm and fails `instanceof TypeError`; a throwaway test confirmed it. The name check works in both places.
  - **The waits use the same injected `Clock` as the limiter,** so the tests run on fake time.
- **`fetch` is injected through a `FETCH` token,** so the client's tests use recorded responses. The SEC module binds it to a wrapper that looks up the global `fetch` on each call, so the test setup's no-network guard also blocks the real client.

## Filings in memory

- **Filings are sorted explicitly, newest first:** `filingDate`, then `acceptanceDateTime`, then `accessionNumber`, all descending (`src/store/filing-order.ts`).
  - SEC lists filings in this order, but doesn't document it (Q12), so the app doesn't rely on it.
  - 766 adjacent pairs share both a filing date and an acceptance time, and only the accession number orders them (K31).
  - Sorting all 113,738 saved filings reproduces SEC's order exactly, and a test checks it.
  - All three keys are fixed-width strings, so comparing them as strings is the same as comparing their values.
- **Document URLs are built from three parts:** `https://www.sec.gov/Archives/edgar/data/{CIK}/{accession number without dashes}/{primaryDocument}` (`src/store/document-url.ts`).
  - **CIK:** the unpadded CIK. A padded one only works through a 301 redirect (K23).
  - **Primary document:** each segment of `primaryDocument` is encoded on its own. So the rendering folder of XML forms, such as `xslF345X06/`, stays a folder (K24).
  - **No primary document:** the URL is `null` (#25).
  - The two example URLs in the tests are ones SEC answered with a 200 during the investigation.
- **A filing listed under two supported companies gets one URL: the lowest CIK's** (#13). CIKs are compared as numbers, because as strings `"1326801"` would sort before `"886982"`. This affects 4 filings, which all get Goldman Sachs's CIK.
- **All loaded data sits in one read-only snapshot** (`buildSnapshot()` in `src/store/snapshot.ts`). It holds three indexes: companies by ticker, each company's sorted filings by CIK, and filings by accession number.
  - The types make every map and list read-only. A refresh (S27) builds a new snapshot instead of changing the current one.
  - **A shared filing is one object.** The accession index and both companies' lists hold the same `Filing`, so its URL is the same in every endpoint.
  - **Its two copies agree on every field.** A check of the saved files found the 4 shared filings identical under both companies, so the snapshot keeps the first copy. Two are Meta's and Goldman Sachs's, two are Netflix's and Goldman Sachs's.
  - **Each filing lists its companies sorted by CIK as numbers,** so the first company is the one in the URL.
  - **A ticker listed under two companies makes the build fail.** A lookup would otherwise have to guess the company. The six companies' 14 tickers are all different.

## Startup load

- **The app loads all six companies before the server listens** (`src/store/in-memory-filing-store.ts`). Nest awaits the store's `onModuleInit()`, so no request finds the store empty.
  - The store requests each company's main file, then every page in its `filings.files`: 54 files for the saved data.
  - **The files load one at a time.** The rate limiter paces the requests anyway, so loading them in parallel wouldn't be faster. One at a time, the load stops at the first file that fails, with no requests left in the queue.
  - **A file that still fails after its retries stops the startup.** The error, `CompanyLoadError`, names the CIK, the file and the reason. `bootstrap()` logs it and sets exit code 1.
  - **A new snapshot replaces the current one only once every file has loaded,** so the store never holds part of a company.
  - A run against SEC at the default 5 requests per second loaded 113,738 filings in 12 s.
- **Endpoints read data only through `FilingStore.current()`.** A request calls it once, so a refresh (S27) can't mix old and new data within a response.
  - `findCompany(snapshot, ticker)` takes the snapshot as an argument. So the filings list reads the company and its filings from the same snapshot.
- **`createTestApp()` binds `FixtureSecClient`,** so every e2e suite starts with the saved data. A test can pass its own client, such as one with a missing page.

## Companies

- **A ticker is trimmed and uppercased, then matched exactly** against the `tickers` in the six submissions files (`src/companies/ticker.ts`, #8, K3). SEC lists tickers in uppercase, so `aapl` finds Apple.
  - Every ticker of a company works, such as `GOOGM` or `GS-PA` (#4, K5).
  - There's no format check and no alias, such as `GS.PA` for `GS-PA` (K4). A ticker SEC doesn't list gets a 404 `TICKER_NOT_FOUND`.
  - A retired ticker such as `FB` gets the same 404, because the index holds only the tickers SEC lists now (#7, K6).
- **The response names each field of the company,** so a field added to the snapshot's `Company` doesn't reach the API by accident.

## Pagination

- **A cursor holds a position, not an offset** (`src/filings/cursor.ts`). It's base64url JSON with a format version, the CIK, the filters and the sort key of the page's last filing.
  - `limit` isn't in it, so each page may use another size (P10).
- **The next page starts at the first filing that sorts after that key** (`src/filings/paginate.ts`). A binary search with `compareFilings` finds it.
  - Filings added at the top don't push the old ones into the next page, so nothing repeats.
  - The next page still works when the key's own filing is gone, because the search needs only the order.
- **A page reads one filing past `limit`,** so the last page gets `nextCursor: null`, even when it holds exactly `limit` filings.
- **A cursor only works with the list it came from.** Decoding rejects a malformed cursor, an unknown version, another company's cursor, and a cursor whose filters differ from the request's. The message names the filters the cursor expects.
- **The version lets a later cursor format reject old cursors** with a clear message instead of misreading them.
- **`limit` is checked as text,** with the pattern `^(100|[1-9][0-9]?)$`, before it becomes a number.
  - A conversion to a number first would accept `1e2`, `0x10` or ` 5`.
  - Each bad value gets one `errors[]` entry, and the validation pipe needs no conversion of its own.
- **A request without `limit` gets 20,** on every page.
- **A cursor that doesn't fit the request gets a 400 `INVALID_QUERY`,** whose `errors[]` entry names `cursor` and carries the decoder's message.
- **The cursor isn't signed.** A client can read it, but it holds nothing private, and a forged one can only choose where a page of the same list starts.

## Filing lookup

- **`GET /v1/filings/{accessionNumber}` reads the snapshot's accession index,** across the six companies.
  - `companies` lists every supported company that lists the filing, sorted by CIK as numbers. The first one is the CIK in `primaryDocumentUrl`, so the URL matches the one in each company's list (#13).
- **Only the dashed format `##########-##-######` is accepted** (#15, K9). The 18-digit form without dashes gets a 400 `INVALID_ACCESSION_NUMBER`, like any other shape.
- **A well-formed number that no supported company lists gets a 404 `FILING_NOT_FOUND`** (#6). Google Inc.'s filings, under CIK 1288776, are one example: Alphabet's history doesn't include them (#10).

## Filters

- **`form` is trimmed, uppercased and matched exactly** (`src/filings/filing-filters.ts`, #1, K32). An amendment such as `10-K/A`, or an older variant such as `10-K405`, is another form type.
  - Prefix matching would add amendments nobody asked for. An alias table would be the API's own taxonomy to maintain.
  - The request's form is normalised once, before the filter and the cursor see it. So `form=10-k` on the second page fits a cursor made with `form=10-K`.
- **One rule checks `form`: it must be a string with a non-blank character.** A repeated `form` arrives as an array, and an empty or blank one has no such character, so each case gets one `errors[]` entry.
- **`filingDateFrom` and `filingDateTo` include both ends** (#5). `YYYY-MM-DD` dates compare correctly as strings, so the filter needs no date parsing.
  - **Each must be a real calendar date** (`isCalendarDate()`): the pattern `YYYY-MM-DD`, a month from 1 to 12, and a day that exists in that month, leap years included. `2026-02-30` and `2026-2-3` fail.
  - class-validator's `IsISO8601` isn't used, because it also accepts other ISO forms, such as `2026-02` or `20260203`.
  - **A `filingDateFrom` after the `filingDateTo` gets a 400** whose `errors[]` entry names `filingDateFrom`. The service checks it before it looks up the company, so a bad query is a 400 for any ticker.
- **The filters run before the pagination,** so a page holds `limit` filings that match, and the cursor's key falls inside the filtered list.

## OpenAPI

- **`@nestjs/swagger` serves the UI at `/docs` and the JSON document at `/docs-json`** (`src/openapi.ts`). `configureApp()` sets it up, so the app and the e2e tests serve the same document.
  - The document is built on its first request. By then, `configureApp()` has set the `/v1` prefix, so the paths include it.
  - Version 12.1.3. It brings many fixes to the generated schemas, including nested arrays, which the API uses for `data` and `companies`.
- **The schemas come from decorated classes,** such as `FilingResponse`. The controllers return those types, so a field the document lists is a field the code returns. The project doesn't use the Nest CLI's Swagger plugin, so every documented property has its decorator.
- **Each endpoint lists only the codes it can send** (`ApiProblems()` in `src/common/problem-details/api-problems.ts`). Each status gets one `application/problem+json` response whose `code` is limited to those codes. Every endpoint can also send `INTERNAL_ERROR`.
- **The document has no 502,** because no endpoint reaches SEC.
- **The document uses OpenAPI 3.0,** the library's default. So nullable fields carry `nullable: true`.

## Errors

- **Every error is an RFC 9457 problem with a `code`.**
  - It has `type: "about:blank"`, `title` (the HTTP status text), `status`, `detail`, `instance` (the path without the query), `code` and `requestId`. Validation errors add `errors`.
  - `type` stays `about:blank` for simplicity, and `code` tells errors apart.
  - The seven codes are part of the contract, so codes are only ever added, never renamed.
- **Each code's status is defined next to it** (`PROBLEM_STATUS`), so a code can't be sent with the wrong status. `BadRequestProblem` and `NotFoundProblem` accept only their own codes.
- **There's no 502 and no code for SEC failures.** While the data loads at startup, no request reaches SEC.
- **One global filter maps every exception.**
  - Nest's Express adapter wraps errors that Express raises before routing in a `BadRequestException`, and keeps the original as its `cause`. So an undecodable path parameter, a `URIError`, reaches the same filter and becomes `INVALID_PATH`, with no separate Express handler.
  - Anything unexpected becomes `INTERNAL_ERROR`, without its message.
- **The app doesn't parse request bodies (`bodyParser: false`).**
  - Every endpoint is a GET, and with parsing on, a malformed JSON body became a 500.
  - A future POST endpoint would turn parsing back on with `app.useBodyParser('json')`, and add a 400 code for a malformed body, which doesn't break existing clients.

## Tests

- **No test can reach the network.**
  - A Jest setup file replaces `fetch` in every test with one that rejects. Tests use saved SEC responses, or a fake `fetch`, instead.
  - It rejects with a plain `Error`, not the `TypeError` that `fetch` uses for network failures. The SEC client retries `TypeError`s, and the retries would hide the guard's message.
  - `fetch` is the only HTTP API the code uses, so the guard covers every way a test could call SEC.
- **Tests read the SEC responses saved during the investigation,** not copies.
  - The 54 files of the six companies in `investigation/sec/api/submissions/` hold the full history, 113,738 filings, so tests can check the real data's invariants.
  - Copying them into `test/fixtures/` would duplicate 20 MB.
- **That snapshot is frozen and guarded.**
  - `test/fixtures/sec/snapshot.sha256` holds the checksum of each file, and a test compares them.
  - `fetch-submission-pages.sh` refuses to write into the snapshot, and "How to reproduce" fetches into a new folder.
- **One helper, `test/fakes/saved-sec-data.ts`, is the only code that reads the snapshot,** and a test checks that.
  - It reads only the six companies' files. The folder also holds files of other filers, including an individual's.
  - It caches parsed files for each test file, because Jest gives each test file its own modules. Parsing all 54 files takes under 0.1 s, so that's enough.
- **`FixtureSecClient` implements `SecClient` on top of that helper.** It records each file it's asked for, so tests can count requests. Files passed to its constructor answer as missing, so tests can make one page fail.
- **The two error bodies that the SEC client's tests use are copied into `test/fixtures/sec/`.** Prettier skips that folder, so the copies stay exactly as SEC sent them.
- **CI runs the same checks as the README:** lint, the format check, typecheck, tests and the build, on every push to `main` and every pull request.
  - It reads the Node version from `.nvmrc`, so local runs and CI use the same Node line.
  - It needs no secrets, because no test calls SEC or reads `SEC_USER_AGENT`.
  - It has read-only permissions, and doesn't keep the checkout token, because it never pushes.
