# Filings API: implementation plan

This plan splits the Filings API into small stories. Each story adds one piece of behaviour and the tests that prove it. Work on one story at a time, in order. Tick a story's box when its tests pass.

The reasoning behind the plan lives in two documents. `investigation/sec-edgar-findings.md` holds questions Q1–Q23 and the "Open questions" items, cited here as #1–#25. `investigation/implementation-quirks.md` holds quirks K1–K45. `DECISIONS.md` starts as a stub in S01, grows with each story, and S26 completes it.

## Details this plan fixes

No other document fixes these details. All eleven are confirmed.

| # | Proposal | Status | Used in |
|---|---|---|---|
| P1 | Field names. A company has `cik`, `name` and `tickers`. A filing has `accessionNumber`, `form`, `filingDate`, `reportDate` and `primaryDocumentUrl`. The lookup by accession number adds `companies: [{ cik, name }]`. | Confirmed | S17, S20, S23 |
| P2 | A CIK is a string of digits without padding, such as `"320193"`. Archive URLs use this form (K2, K23). | Confirmed | S09, S17 |
| P3 | Every successful response has a `data` envelope. A single resource comes as `{ data }`, and a list as `{ data, page }`. Metadata added later goes in a sibling key such as `meta`, never in headers. Errors keep the RFC 9457 shape, without `data`. | Confirmed | S17, S20, S23 |
| P4 | A company's `name` is SEC's conformed name exactly as SEC sends it, such as `"NETFLIX INC"` (K37). The API doesn't change its case or spelling, because any normalisation could produce a wrong name. | Confirmed | S17 |
| P5 | `PORT` sets the HTTP port. The default is 3000. | Confirmed | S04 |
| P6 | The fixture SEC client reads the saved responses in `investigation/sec/api/submissions/` directly. Copying those 20 MB into `test/fixtures/` would duplicate them. `test/fixtures/sec/` holds only error bodies and the snapshot's checksums. The saved responses are a frozen snapshot, and tests read only the six companies' files. | Confirmed | S08 |
| P7 | A problem response has `type: "about:blank"`. Its `title` is the HTTP status text. Its `instance` is the request path without the query string. A `code` member names the error, such as `TICKER_NOT_FOUND`. | Confirmed. `type` stays `about:blank` for simplicity, with `code` and the codes in S06. | S06 |
| P8 | Every log entry is one JSON object per line, ready for a log platform in production. That covers requests, errors and startup. A request entry has `requestId`, `method`, `path`, `query`, `status` and `durationMs`. An error entry adds `code` and `error: { name, message, stack }`. The logger is Nest's built-in `ConsoleLogger` with JSON output, so there's no new dependency. | Confirmed | S07 |
| P9 | The README documents a curl example for each endpoint and each kind of error, with its expected status and a shortened response. No automated test runs the README's examples; the e2e tests cover the same endpoints. | Confirmed | S25 |
| P10 | `limit` isn't a filter, so it may change between the pages of one walk. For example, the first page uses 20 and the next ones 100. A request without `limit` gets the default, 20, on any page. | Confirmed | S19, S20 |
| P11 | A path that can't be decoded, such as a malformed `%` escape, gets a 400 with its own code, `INVALID_PATH`. That makes seven codes. | Confirmed | S06, S17 |

## Contract at a glance

| Endpoint | Returns | Errors |
|---|---|---|
| `GET /v1/companies/{ticker}` | One company | 404 for an unknown ticker |
| `GET /v1/companies/{ticker}/filings` | One page of the company's filings, newest first | 400 for an invalid query, 404 for an unknown ticker |
| `GET /v1/filings/{accessionNumber}` | One filing and the supported companies that list it | 400 for a malformed accession number, 404 for an unknown one |
| `GET /docs` | The OpenAPI UI. The JSON document is at `/docs-json`. | |

- **Companies:** Apple (CIK 320193), Meta (1326801), Alphabet (1652044), Amazon (1018724), Netflix (1065280) and Goldman Sachs (886982). The CIKs live in configuration (#9).
- **Tickers:** the API trims and uppercases the ticker. It then matches it exactly against the `tickers` in the six companies' submissions files (#4, #7, #8).
- **Filters:**
  - `form` is trimmed, uppercased and matched exactly, one value per request (#1).
  - `filingDateFrom` and `filingDateTo` are inclusive `YYYY-MM-DD` dates on `filingDate` (#5).
  - On every endpoint, a query parameter the endpoint doesn't declare gets a 400 `INVALID_QUERY`. That includes the two lookups, which declare none.
  - An empty value, such as `form=` or `limit=`, gets a 400 `INVALID_QUERY`.
- **Responses:** every successful response wraps its result in `data` (P3).
  - One company or one filing comes as `{ "data": {...} }`.
  - A list comes as `{ "data": [...], "page": {...} }`. An empty list is a 200 with `data: []`.
  - Errors are RFC 9457 problems without `data`.
- **Pagination:**
  - `limit` is a whole number from 1 to 100. Each request may use a different `limit`, and a request without one gets 20 (P10).
  - `cursor` is an opaque string. A request for the next page repeats the first page's filters, plus `cursor`.
  - A list response is `{ "data": [...], "page": { "limit": 20, "nextCursor": "…" } }`, and `nextCursor` is `null` on the last page.
- **Order:** `filingDate` descending, then `acceptanceDateTime` descending, then `accessionNumber` descending (Q12, K30, K31).
- **Values:**
  - Dates stay `YYYY-MM-DD`, as SEC sends them, which is ISO 8601.
  - `reportDate` is `null` when SEC sends `""` (#12).
  - `primaryDocumentUrl` is `null` when SEC gives no primary document (#25).
  - `acceptanceDateTime` isn't exposed (#5).
- **Document URL:** it uses the lowest CIK, compared as numbers, among the supported companies that list the filing. So a filing has the same URL in every endpoint (#13). This rule affects 4 filings.
- **Errors:**
  - Every error is an RFC 9457 problem (`application/problem+json`) with a `code` member that names the error, such as `TICKER_NOT_FOUND`, and a `requestId` member. S06 lists the codes.
  - A validation error adds `errors: [{ parameter, message }]`.
  - Every response carries an `X-Request-Id` header, including `/docs` and `/docs-json`.
- **Data:** the app loads the full history of the six companies at startup and serves every request from memory. No request calls SEC.

## Code layout

```
src/
  main.ts                       calls bootstrap(process.env)
  bootstrap.ts                  validates the config, creates the app, sets exit code 1 on failure
  logger.ts                     createLogger() and errorFields(): the JSON logger that bootstrap and the tests share
  app.module.ts                 AppModule.forRoot(config)
  app.setup.ts                  APP_OPTIONS and configureApp(): middleware, /v1 prefix, pipes, filter, /docs
  config/
    config.ts                   AppConfig and parseConfig(): typed, validated settings
    config.module.ts            AppConfigModule: provides AppConfig everywhere
    env-file.ts                 loadEnvFile(): .env without overriding the shell
    supported-companies.ts      the six CIKs
  common/                       only code that two or more modules use
    problem-details/            problem body, codes, error classes, exception filter
    request-id/                 X-Request-Id middleware and the request log
    request-url.ts              pathOf() and queryOf(): the full path and the query of a request
  sec/
    sec-client.ts               abstract SecClient: the contract and the injection token
    http-sec-client.ts          the real client: URLs, User-Agent, status handling, retries
    rate-limiter.ts             paces requests under SEC's limit
    sec-errors.ts
    submissions-mapper.ts       SEC's JSON → typed rows
  store/
    filing-store.ts             abstract FilingStore: current() returns the snapshot endpoints read
    in-memory-filing-store.ts   loads at startup and keeps the snapshot
    snapshot.ts                 builds the sorted lists and the indexes
    filing-order.ts             the sort comparator
    document-url.ts             the document URL and the lowest-CIK rule
  companies/
    companies.controller.ts     GET /v1/companies/{ticker}
    companies.service.ts
    ticker.ts                   ticker normalisation
  filings/
    filings.controller.ts       GET /v1/companies/{ticker}/filings
    filing-lookup.controller.ts GET /v1/filings/{accessionNumber}
    filings.service.ts
    filing-filters.ts           form and date-range filters
    cursor.ts                   cursor encoding and decoding
    paginate.ts                 the page after a cursor
test/
  setup/no-network.ts           test setup: fetch rejects
  fakes/saved-sec-data.ts       the only code that reads investigation/sec; six CIKs only
  fakes/fixture-sec-client.ts   a SecClient built on saved-sec-data.ts
  fixtures/sec/                 error bodies and the snapshot's SHA-256 checksums
  e2e/create-test-app.ts        starts the app with fixed settings for e2e tests
  e2e/                          HTTP tests per endpoint
  docs/                         README.md and DECISIONS.md checks
```

- **Dependencies go one way:** `sec` → `store` → `companies` and `filings`. The store sorts the filings and builds the document URLs at load time, so it owns `filing-order.ts` and `document-url.ts`.
- **`common/` holds only code that two or more modules use.**
- **Plain functions with no Nest imports:** the mapper, the order, the document URL, snapshot building, ticker normalisation, the filters, the cursor and pagination.

## How tests work

- **Unit tests** are `*.spec.ts` files next to the code. **End-to-end tests** are `test/e2e/*.e2e-spec.ts`. They start the whole app through `createTestApp()` and send HTTP requests with supertest.
- **Test runner:** Jest with ts-jest. S01's spike showed that NestJS 12 needs `--experimental-vm-modules` and `isolatedModules: true`, and the `test` script sets both. ts-jest doesn't type-check in that mode, so `npm run typecheck` does.
- **No network:** `test/setup/no-network.ts` replaces the global `fetch` with one that rejects with a plain `Error`. `fetch` is the only HTTP API the code uses, so a test that tries to reach SEC fails.
- **SEC data:**
  - `test/fakes/saved-sec-data.ts` reads the saved responses of 28 Nov 2026 (P6), so expected values are fixed. It's the only code that reads `investigation/sec/`. It accepts only the six companies' CIKs, and parses each file once per test worker.
  - **Those saved responses are a frozen snapshot.** A checksum test fails if any of the 54 files changes. New SEC data goes into new files.
  - `HttpSecClient` tests inject a fake `fetch` that returns saved status codes and bodies.
- **Configuration:** tests pass settings explicitly and never read `SEC_USER_AGENT` or `.env`. Test values are placeholders such as `Test Client test@example.com`.
- **No personal data in fixtures:** tests use only the six companies' files. They never use the files of individual filers in `investigation/sec/api/submissions/`.
- **Commands:** `npm test` runs the unit and e2e tests. `npm run lint`, `npm run format:check`, `npm run typecheck` and `npm run build` complete the checks.

## Definition of done for every story

- The acceptance criteria hold, and the named tests exist and pass.
- `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test` and `npm run build` pass.
- Every new environment variable is in `.env.example`, with a placeholder value.
- No real person's name or email address appears in code, tests or fixtures.
- **The project runs from a fresh clone after every story.** Each pull request leaves it in a state anyone can run by following the README.
- The README covers how to run the project and every behaviour a user can see so far. Each story updates it.
- `DECISIONS.md` records any decision the story makes.
- The story is committed with the commit skill (`.agents/skills/commit/SKILL.md`) when the developer asks.

## Checklist

**M1. Project setup**
- [x] [S01. Scaffold the NestJS project](#s01-scaffold-the-nestjs-project)
- [x] [S02. Block network access in tests](#s02-block-network-access-in-tests)
- [x] [S03. Run lint, tests and build in CI](#s03-run-lint-tests-and-build-in-ci)

**M2. Configuration and HTTP behaviour**
- [x] [S04. Read and validate the configuration at startup](#s04-read-and-validate-the-configuration-at-startup)
- [x] [S05. Add a request id to every response](#s05-add-a-request-id-to-every-response)
- [x] [S06. Return one problem shape for every error](#s06-return-one-problem-shape-for-every-error)
- [x] [S07. Log in JSON with the request id](#s07-log-in-json-with-the-request-id)

**M3. SEC access**
- [x] [S08. Define the SEC client contract and its fixture fake](#s08-define-the-sec-client-contract-and-its-fixture-fake)
- [x] [S09. Turn SEC's column arrays into typed rows](#s09-turn-secs-column-arrays-into-typed-rows)
- [x] [S10. Call SEC over HTTP the way SEC requires](#s10-call-sec-over-http-the-way-sec-requires)
- [x] [S11. Pace requests under SEC's rate limit](#s11-pace-requests-under-secs-rate-limit)
- [x] [S12. Retry transient SEC failures](#s12-retry-transient-sec-failures)

**M4. Data in memory**
- [x] [S13. Sort filings in SEC's order](#s13-sort-filings-in-secs-order)
- [x] [S14. Build one document URL per filing](#s14-build-one-document-url-per-filing)
- [x] [S15. Build the snapshot](#s15-build-the-snapshot)
- [x] [S16. Load the six companies at startup](#s16-load-the-six-companies-at-startup)

**M5. Endpoints**
- [x] [S17. Look up a company by ticker](#s17-look-up-a-company-by-ticker)
- [x] [S18. Validate query parameters](#s18-validate-query-parameters)
- [x] [S19. Encode cursors and select pages](#s19-encode-cursors-and-select-pages)
- [x] [S20. List a company's filings, page by page](#s20-list-a-companys-filings-page-by-page)
- [x] [S21. Filter by form type](#s21-filter-by-form-type)
- [x] [S22. Filter by filing date range](#s22-filter-by-filing-date-range)
- [x] [S23. Get a filing by accession number](#s23-get-a-filing-by-accession-number)

**M6. Documentation**
- [x] [S24. Publish the OpenAPI document at /docs](#s24-publish-the-openapi-document-at-docs)
- [x] [S25. Complete the README](#s25-complete-the-readme)
- [x] [S26. Complete the decisions note](#s26-complete-the-decisions-note)

**M7. After the first version**
- [ ] [S27. Refresh the data periodically](#s27-refresh-the-data-periodically)

## M1. Project setup

### S01. Scaffold the NestJS project

As a developer, I want a NestJS project with the agreed tooling, so that every later story starts from the same setup.

**Spike first, before any project file.** NestJS 12 packages are ESM-only (`"type": "module"` on npm). Jest loads ESM-only packages from CommonJS tests only through `require(esm)`, which Jest 30.4 supports on Node 24.9 and later. Jest's release notes say it still needs `--experimental-vm-modules`, and ts-jest supports `module: NodeNext` only with `isolatedModules: true`.
1. In a scratch folder outside the repo, generate a CommonJS NestJS 12 project with the Nest CLI, and run one Jest e2e test on Node 26.
2. Record what it needs: the Node flag, `isolatedModules`, and any other setting. Write the result under "Spike result" below.
3. **If it needs no more than those two settings, keep Jest:**
   - `package.json` has no `"type": "module"`;
   - `jest` is 30.4 or later;
   - the `test` script uses the flag the spike proves;
   - CI runs `tsc --noEmit` over the tests (S03), because ts-jest doesn't type-check with `isolatedModules: true`.
4. **If Jest needs more,** stop and ask the developer before switching to Vitest, Nest's default for ESM projects.

**Spike result** (Node 26.13.0, Nest CLI 12.0.15 with `--type cjs`, which generates Jest 30.5.2, ts-jest 29.4.15 and TypeScript 6.0.3):
- With `node --experimental-vm-modules` and `isolatedModules: true`, the generated unit and e2e tests pass.
- Without the flag, the e2e test fails with Jest's `require` of ES module error. The flag is needed.
- With `isolatedModules: false`, ts-jest warns that `module: nodenext` is unsupported (TS151002). `isolatedModules: true` is needed.
- With `isolatedModules: true`, a type error in a test still passes, and `tsc --noEmit` catches it. So the project adds a `typecheck` script, and CI runs it (S03).
- The build writes `dist/main.js`, and the server answers on Node 26 through `require(esm)`.
- The generator sets up oxlint for linting. This project keeps ESLint with typescript-eslint, the agreed tool.

**Decision:** keep Jest. Nothing beyond the two expected settings is needed.

**Acceptance criteria**
- The spike result above is filled in, and the project follows it.
- `.nvmrc` holds `26`, and `package.json` has `"engines": { "node": ">=26" }`.
- **Dependencies:** NestJS 12; TypeScript 6.0.x, not 7; Jest 30.4 or later with ts-jest and supertest; ESLint 10 with typescript-eslint's type-checked config; Prettier 3 with `eslint-config-prettier`. `package-lock.json` is committed.
- **`tsconfig.json`:**
  - sets `strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, `experimentalDecorators` and `emitDecoratorMetadata`;
  - sets `module` and `moduleResolution` to `nodenext`, and `target` to `ES2024`;
  - sets `types` to `["node", "jest"]`, because TypeScript 6.0 defaults `types` to `[]`.
- **`tsconfig.build.json`** leaves tests out, and sets `rootDir` to `src` and `outDir` to `dist`, so the build writes `dist/main.js`. TypeScript 6.0 defaults `rootDir` to the tsconfig's folder.
- **ESLint** never turns a class that Nest injects into an `import type`. That would remove the runtime metadata Nest needs, so `consistent-type-imports` is off or configured to leave those imports alone.
- **Scripts:** `start`, `start:dev`, `build`, `lint`, `format`, `format:check`, `typecheck` and `test`.
- **`configureApp(app)`** in `src/app.setup.ts` sets the `/v1` prefix. `main.ts` and the e2e tests both call it, so tests run the production setup.
- **`createTestApp()`** in `test/e2e/create-test-app.ts` starts the app through `configureApp()`. It accepts extra test-only modules, such as a controller that throws, for the error and log tests. Later stories add fixed settings (S04) and `FixtureSecClient` (S16).
- **A stub `README.md`** says what the project is and how to run it so far:
  - `nvm install`, which reads `.nvmrc` and installs Node 26 if needed;
  - `npm ci`;
  - `npm test`;
  - `npm start`.

  Each later story extends it.
- **A stub `DECISIONS.md`** records the decisions made so far, starting with the spike result. Each later story extends it.
- From a fresh clone, `npm ci && npm run lint && npm run typecheck && npm test && npm run build` passes.

**Tests**
- `test/e2e/app.e2e-spec.ts` › `GET /v1/unknown returns 404`
- `test/docs/markdown-links.spec.ts` › `every relative link in README.md and DECISIONS.md points to an existing file`
- Manual: the spike's e2e test runs on Node 26 with the recorded settings.
- Manual: on a fresh clone, follow the stub README, and run the five commands above.

### S02. Block network access in tests

As a developer, I want any network call in a test to fail, so that no test reaches SEC.

**Acceptance criteria**
- The test runner's setup file, `test/setup/no-network.ts`, runs for unit and e2e tests.
- The setup replaces `globalThis.fetch` with a function whose promise rejects, like a failed `fetch`: `Tests must not call the network. Use FixtureSecClient or a fake fetch.`
- It rejects with a plain `Error`, not the `TypeError` that `fetch` uses for network failures. S12 retries only network failures and timeouts, so its retries never hide this message.

**Tests**
- `test/setup/no-network.spec.ts` › `fetch rejects with a plain Error in tests`. It requests an `.invalid` host, so even without the guard it can't reach a real server.

### S03. Run lint, tests and build in CI

As a reviewer, I want every push and pull request checked, so that a broken change can't be merged unnoticed.

**Acceptance criteria**
- `.github/workflows/ci.yml` runs on pushes to `main` and on every pull request.
- **Steps:**
  1. Check out the code.
  2. Set up Node from `.nvmrc`, with the npm cache.
  3. Run `npm ci`, `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test` and `npm run build`. `typecheck` catches type errors in tests, which ts-jest skips (S01's spike).
- CI needs no secrets, because tests never call SEC or read `SEC_USER_AGENT`.

**Tests**
- Manual: the workflow run on this story's pull request passes and shows each step.

## M2. Configuration and HTTP behaviour

### S04. Read and validate the configuration at startup

As someone running the API, I want the app to refuse to start with a missing or invalid setting, so that I see the problem at once and not at the first request.

**Acceptance criteria**
- **Configuration has three steps, each with one owner.** There's no `@nestjs/config`.
  1. **Load:** `loadEnvFile()` in `src/config/env-file.ts` reads `.env` with Node's `util.parseEnv` when the file exists. It copies only the variables that aren't already set, so the shell's environment wins. No library is involved. `main.ts` calls it, so it works for both `npm start` and `npm run start:dev`. It takes the target object as a parameter, because Jest gives each test file its own `process.env`, and a test couldn't see what `process.loadEnvFile()` writes.
  2. **Validate:** `parseConfig(env)` in `src/config/config.ts` is a plain function. It returns a typed `AppConfig`, or throws one error that lists every invalid variable. It reads no file and no `process.env`.
  3. **Provide:** `AppModule.forRoot(config)` imports `AppConfigModule.forRoot(config)`, a global module that provides `AppConfig`. Modules inject the typed `AppConfig`, an abstract class used as the injection token.
- **`main.ts` calls `loadEnvFile()`, then `bootstrap(process.env)`.**
  - `bootstrap(env)` in `src/bootstrap.ts` validates the config, then creates the app with `abortOnError: false`. If validation or startup fails, it logs the error and sets `process.exitCode = 1`.
  - `bootstrap()` doesn't load `.env` itself, so its tests never read a developer's real `.env`.
- **Tests never load `.env`.** `createTestApp()` passes fixed settings to `AppModule.forRoot()`, so local runs and CI behave the same.
- **`SEC_USER_AGENT` is required.**
  - An empty or whitespace-only value counts as missing.
  - The value must contain something shaped like an email address (`local@domain.tld`). The address isn't checked any further.
  - The error names the variable and shows the expected form, `Name email@domain.com` (K40).
- **`SEC_MAX_REQUESTS_PER_SECOND` is optional:** a whole number from 1 to 10, with a default of 5.
- **`PORT` is optional:** a whole number from 1 to 65535, with a default of 3000 (P5).
- **`.env` stays in `.gitignore`.** `.env.example` lists every variable with a placeholder, such as `SEC_USER_AGENT="Your Name your.email@example.com"`.
- **The README adds the configuration steps:** run `cp .env.example .env`, then set `SEC_USER_AGENT`. It also has a table of the variables.
- **`src/config/supported-companies.ts`** lists the six CIKs (#9).

**Tests**
- `src/config/config.spec.ts`:
  - `rejects a missing SEC_USER_AGENT`
  - `treats a whitespace-only SEC_USER_AGENT as missing`
  - `rejects a SEC_USER_AGENT without an email address`
  - `accepts "Name email@domain.com"`
  - `defaults SEC_MAX_REQUESTS_PER_SECOND to 5`
  - `rejects SEC_MAX_REQUESTS_PER_SECOND values 0, 11 and 2.5`
  - `defaults PORT to 3000`
  - `rejects PORT values 0, 65536 and abc`
  - `lists every invalid variable in one error`
- `src/config/env-example.spec.ts` › `.env.example lists every variable parseConfig reads`
- `src/config/env-loading.spec.ts`, with a temporary `.env` file and a plain object as the environment:
  - `a variable already in the environment wins over .env`
  - `does nothing when the file does not exist`
- `src/bootstrap.spec.ts` › `sets exit code 1 and logs the error when the config is invalid`
- `src/app.module.spec.ts` › `provides the config passed to AppModule.forRoot`
- Manual: `SEC_USER_AGENT= npm start` exits with code 1 and prints the error. From S07 on, the error is a JSON log entry.

### S05. Add a request id to every response

As someone operating the API, I want every response to carry a request id, so that I can find a failed request in the logs.

**Acceptance criteria**
- Middleware in `src/common/request-id/` generates a UUID with `crypto.randomUUID()` for every request and sets the `X-Request-Id` response header.
- **`configureApp()` registers it with `app.use()`,** before anything else. So it covers every route, including unknown routes, errors, and the `/docs` routes that S24 adds.
- It ignores any `X-Request-Id` the client sends.
- **The response header is where the id lives for the rest of the request.** S06's problems and S07's logs read it back from there, and their tests check that it matches the header.

**Tests**
- `test/e2e/request-id.e2e-spec.ts`:
  - `sets a UUID X-Request-Id on a 404`
  - `ignores the X-Request-Id sent by the client`
  - `gives each request a different id`

### S06. Return one problem shape for every error

As an API client, I want every error in the same JSON shape, so that I can handle errors in one place.

**Acceptance criteria**
- **A global exception filter** in `src/common/problem-details/` returns `application/problem+json` with `type`, `title`, `status`, `detail`, `instance`, `code` and `requestId` (P7). `requestId` equals the `X-Request-Id` header.
- **`code` names the error,** so clients can tell errors apart without parsing `detail`. The codes:

  | `code` | Status | When |
  |---|---|---|
  | `INVALID_QUERY` | 400 | One or more query parameters are unknown, empty or invalid, including `limit` and `cursor`. `errors[]` lists each one. |
  | `INVALID_ACCESSION_NUMBER` | 400 | The accession number in the path isn't in the `##########-##-######` format. |
  | `INVALID_PATH` | 400 | The path can't be decoded, such as a malformed `%` escape (P11). |
  | `TICKER_NOT_FOUND` | 404 | No supported company has the ticker. |
  | `FILING_NOT_FOUND` | 404 | None of the six companies lists the accession number. |
  | `ROUTE_NOT_FOUND` | 404 | No endpoint matches the method and path, such as `POST /v1/companies/AAPL`. |
  | `INTERNAL_ERROR` | 500 | An unexpected error. |

  No endpoint calls SEC while the data loads at startup, so there's no 502 and no code for SEC failures. One is added together with the first loading strategy that lets a request reach SEC.

- **The codes are part of the contract.** Renaming a code would break clients, but adding one doesn't. The README tells clients to treat an unknown code like its HTTP status.
- A validation error adds `errors: [{ parameter, message }]`.
- An unexpected exception gets a 500 problem, whose `detail` doesn't reveal internals.
- **Errors that Express raises before Nest's routing also become problem responses.** One example is a malformed `%` escape in the path.
  - Nest's Express adapter wraps such errors in a `BadRequestException`, with the original as its `cause`. So the global filter catches them, and no separate Express handler is needed.
  - `toProblem()` maps a `BadRequestException` caused by a `URIError` to `INVALID_PATH`.
- **The app doesn't parse request bodies** (`bodyParser: false` in `APP_OPTIONS`, which `bootstrap()` and `createTestApp()` share).
  - Every endpoint is a GET. With parsing on, a malformed JSON body became a 500 `INTERNAL_ERROR`.
  - A future POST endpoint turns parsing back on with `app.useBodyParser('json')`, and adds a 400 code for a malformed body (the developer's decision, 2026-11-29).
- **`instance` is the request's full path from `originalUrl`, without the query.** Express's `request.path` misses the `/v1` prefix.
- **`src/common/problem-details/problem-codes.ts`** holds the codes as one TypeScript union, so the compiler rejects a code that isn't in the list.
- **The modules use two error classes:** `BadRequestProblem` and `NotFoundProblem`. Each accepts only its own codes, and `PROBLEM_STATUS` defines each code's status.
- **`toProblem()`** is a plain function that maps an exception to a problem.

**Tests**
- `src/common/problem-details/to-problem.spec.ts`:
  - `maps a NotFoundProblem to a 404 problem with its code`
  - `adds errors[] and INVALID_QUERY for a validation error`
  - `maps an unknown error to a 500 INTERNAL_ERROR without its message`
  - `maps Nest's NotFoundException for an unknown route to ROUTE_NOT_FOUND`
  - `maps a BadRequestException caused by a URIError to INVALID_PATH`
  - `leaves out errors when there are none`
- `test/e2e/errors.e2e-spec.ts`:
  - `GET /v1/unknown returns a 404 ROUTE_NOT_FOUND problem whose requestId equals X-Request-Id`. The request has a query, and `instance` leaves it out.
  - `an unexpected exception returns a 500 INTERNAL_ERROR problem`. A test-only route throws it.
  - `ignores a malformed JSON body, because the app parses no bodies`
  - `a malformed % escape in the path returns a 400 INVALID_PATH problem`, through a test-only route with a path parameter.

### S07. Log in JSON with the request id

As someone operating the API, I want structured JSON logs with the request id, so that a log platform can index them and a request id from a response leads to its entries.

**Acceptance criteria**
- **All logs are JSON, one object per line** (P8).
  - `createLogger()` in `src/logger.ts` builds Nest's built-in `ConsoleLogger` with `json`, `structuredParams` and `flattenParams` set.
  - `bootstrap()` and `createTestApp()` both use it, so the tests check the production logger. `createTestApp()` prints only warnings and errors by default, and the log tests turn every level on.
  - `bootstrap()` installs it with `Logger.overrideLogger()` before parsing the configuration, so a configuration error is JSON too.
  - The startup messages, the request entries and the errors all go through it.
- **After each response,** the app logs one entry with `requestId`, `method`, `path`, `query`, `status` and `durationMs`. Nest adds `level`, `pid`, a numeric `timestamp` and `context`. For example:
  ```json
  {"level":"log","pid":4242,"timestamp":1764412800000,"context":"Request","message":"request completed","requestId":"5b0c7a4e-…","method":"GET","path":"/v1/companies/AAPL/filings","query":"form=10-K","status":200,"durationMs":2}
  ```
  The query string is logged because the API's parameters carry no personal data.
- **A 500 also logs an error entry** with the same `requestId`, the `code` (`INTERNAL_ERROR`) and `error: { name, message, stack }`. The error is nested, so its `message` can't clash with the entry's own `message`.
- **A 4xx is logged only as a request entry,** without a stack, because it's the client's error.
- The request log lives in `src/common/request-id/`, next to the middleware that creates the id.
- **Nest 12's JSON options behave as its docs say,** which a check at the start of the story confirmed, so there's no `nestjs-pino`. The check also confirmed that `flattenParams` drops a field whose name clashes with Nest's own, such as `message`.

**Tests**
- `test/e2e/request-log.e2e-spec.ts`, which captures standard output:
  - `logs one JSON entry per request with the id from the X-Request-Id header`
  - `logs method, path, query, status and durationMs at the top level`
  - `logs a 500 as an error entry with code, error.stack and the same request id`. A test-only route throws the error.
  - `logs a 404 without a stack`

## M3. SEC access

### S08. Define the SEC client contract and its fixture fake

As a developer, I want code to depend on an abstract SEC client, so that tests run on saved responses instead of SEC.

**Acceptance criteria**
- **`abstract class SecClient`** in `src/sec/sec-client.ts` has abstract methods only. It's both the TypeScript type and the Nest injection token.
  - `getSubmissions(cik: string): Promise<unknown>` returns a company's main submissions file.
  - `getSubmissionsPage(fileName: string): Promise<unknown>` returns one older page listed in `filings.files`.
  - Both return parsed JSON as `unknown`, and S09 turns it into typed data.
- **`src/sec/sec-errors.ts`** defines `SecNotFoundError`. S10–S12 add the other SEC errors.
- **`test/fakes/saved-sec-data.ts`** is the only code that reads `investigation/sec/api/submissions/` (P6).
  - **It reads only the six companies' files,** using an allowlist of their CIKs. That folder also holds files of other filers, including individuals, and tests never read those.
  - It parses each file once per test file and caches it. Jest gives each test file its own modules, so a cache per test worker isn't practical. Parsing all 54 files (18.8 MB) takes about 0.08 s, so that's enough.
  - Every test that needs saved data goes through it, including S13's and S15's.
- **`FixtureSecClient`** in `test/fakes/fixture-sec-client.ts` implements `SecClient` on top of it.
  - An unknown CIK or page throws `SecNotFoundError`, including a CIK or page that has a saved file but isn't one of the six.
  - It records each file it's asked for in `requestedFiles`, so tests can check how many requests a load makes.
- **The snapshot is protected:**
  - `test/fixtures/sec/snapshot.sha256` lists the SHA-256 checksum of each of the 54 files that tests read.
  - `investigation/scripts/fetch-submission-pages.sh` takes an output folder, and the findings' "How to reproduce" section fetches into a new folder. Neither writes into the snapshot.
  - The findings' "About the saved files" section says that tests read the snapshot.
- **`test/fixtures/sec/`** holds copies of the two saved error bodies that S10 uses: SEC's `NoSuchKey` 404 body (`not-found-no-such-key.xml`) and its 403 page (`forbidden-undeclared-user-agent.html`). Prettier skips that folder, so the copies stay exactly as received.

**Tests**
- `test/fakes/fixture-sec-client.spec.ts`:
  - `returns Apple's saved submissions for CIK 320193`
  - `returns an older page by file name`
  - `throws SecNotFoundError for an unknown CIK`
  - `throws SecNotFoundError for CIK 1288776, which has a saved file but isn't one of the six`
  - `throws SecNotFoundError for the page CIK0001288776-submissions-001.json`
  - `records every file it is asked for`
- `test/fakes/saved-sec-data.spec.ts`:
  - `the saved snapshot matches its SHA-256 checksums`
  - `only saved-sec-data.ts mentions investigation/sec among src/ and test/`

### S09. Turn SEC's column arrays into typed rows

As a developer, I want one parser from SEC's JSON to typed rows, so that SEC's quirks stay at the boundary.

**Acceptance criteria**
- **`src/sec/submissions-mapper.ts`** exports two plain functions:
  - `parseSubmissions(json: unknown, fileName: string): CompanySubmissions` reads `cik`, `name`, `tickers`, `filings.recent` and the page names in `filings.files`.
  - `parseSubmissionsPage(json: unknown, fileName: string): FilingRow[]` reads an older page, whose columns sit at the top level (K12).
  - Both take the file name, so a parse error can name the file.
- **A parse error is a `SecResponseError`** (in `src/sec/sec-errors.ts`). It names the file and the field. S10 throws the same error for a body that isn't JSON.
- **Columns become one row per filing** (K11). If the columns have different lengths, parsing fails with an error that names the file.
- **Each row has** `accessionNumber`, `form`, `filingDate`, `reportDate`, `acceptanceDateTime` and `primaryDocument`.
  - `""` becomes `null` for `reportDate` and `primaryDocument` (K20, K21, K25).
  - A missing or wrongly typed field fails parsing with a clear error, rather than producing `undefined`.
- **CIKs** become strings of digits without padding. SEC sends `"0000320193"`, and the mapper returns `"320193"` (K2, P2).
- **Page file names** must match `CIK##########-submissions-###.json`. S10 builds URLs only from names that match.

**Tests**
- `src/sec/submissions-mapper.spec.ts`:
  - `pivots Apple's recent columns into 1,008 rows`
  - `keeps each row's fields together`: `0001140361-26-045775` keeps form `4` and filing date `2026-11-25` (K11).
  - `parses Apple's page 001 into 1,278 rows` (K12)
  - `maps an empty reportDate to null`: Apple's newest filing, a Form 144 (K20).
  - `maps an empty primaryDocument to null`: Apple's 1996 10-K `0000320193-96-000023` (K25).
  - `removes the padding from the CIK "0000320193"`
  - `fails on columns of different lengths`
  - `fails with a clear error when a field is missing or has the wrong type`
  - `reads Alphabet's tickers GOOGL, GOOG, GOOGM and GOOGN`
  - `lists Apple's older page by file name`
  - `rejects a page file name that doesn't match the pattern`
- Manual: a throwaway test parses all 54 saved files of the six companies without an error, and counts 113,738 filings.

### S10. Call SEC over HTTP the way SEC requires

As someone running the API, I want the app to call SEC with a declared contact and the right URLs, so that SEC serves it and doesn't block it.

**Acceptance criteria**
- **`HttpSecClient`** in `src/sec/http-sec-client.ts` implements `SecClient`.
  - It gets `fetch` through an explicit injection token, `FETCH`, because a function can't be its own token.
  - The SEC module (`src/sec/sec.module.ts`) binds `SecClient` to `HttpSecClient`, and `FETCH` to a wrapper that calls Node's global `fetch` on each call, so the test setup's no-network guard applies to it too.
  - `AppModule` imports the SEC module from S16 on, when the store first needs SEC data.
- **URLs:**
  - A main file is `https://data.sec.gov/submissions/CIK##########.json`, with the CIK padded to 10 digits (K1).
  - A page is `https://data.sec.gov/submissions/{fileName}`.
- **Headers:** `User-Agent` comes from `SEC_USER_AGENT` (K40). The client asks for gzip.
- **Responses are handled by status code only, never by body** (K42):
  - 200: the parsed JSON, or `SecResponseError` if the body isn't JSON;
  - 404: `SecNotFoundError`;
  - 403: `SecForbiddenError`, meaning blocked or undeclared;
  - any other status: `SecRequestError`, which carries the status.

**Tests**
- `src/sec/http-sec-client.spec.ts`:
  - `requests the 10-digit padded URL for CIK 320193`
  - `sends the configured User-Agent and asks for gzip`
  - `returns the parsed body of a 200`
  - `maps a 404 with SEC's XML body to SecNotFoundError`, with the `NoSuchKey` body from `test/fixtures/sec/`.
  - `maps a 403 to SecForbiddenError`, with the 403 page from `test/fixtures/sec/`.
  - `maps a non-JSON 200 to SecResponseError`
  - `requests an older page by its file name`
  - `maps any other status to SecRequestError, which carries the status`
- `src/sec/sec.module.spec.ts`:
  - `binds SecClient to HttpSecClient`, with `FETCH` replaced by a fake.
  - `calls the global fetch, so the no-network guard blocks it in tests`

### S11. Pace requests under SEC's rate limit

As someone running the API, I want the app to stay under SEC's 10 requests per second, so that SEC doesn't limit my IP address.

**Acceptance criteria**
- **`src/sec/rate-limiter.ts`** starts at most N requests in any second, where N is `SEC_MAX_REQUESTS_PER_SECOND` (default 5). It does that by starting requests at least 1000/N ms apart.
  - It takes a `Clock`, with `now()` and `sleep()`, so tests run on fake time with `test/fakes/fake-clock.ts`.
  - The SEC module builds it from `AppConfig`, and `HttpSecClient` receives it.
- Waiting requests start in arrival order.
- `HttpSecClient` sends every request through the limiter.
- The limit applies to one process. S25 documents that two processes share SEC's budget (K41).

**Tests**
- `src/sec/rate-limiter.spec.ts`:
  - `starts at most 5 requests in any second by default`
  - `uses the configured limit`
  - `keeps arrival order`
  - `keeps pacing after a request fails`
- `src/sec/http-sec-client.spec.ts` › `sends each request through the limiter`
- Manual: with the spacing set to 0, four of these tests fail.

### S12. Retry transient SEC failures

As someone running the API, I want short SEC failures retried, so that one bad response doesn't stop the app from starting.

**Acceptance criteria**
- **Retryable failures** (K41):
  - a network failure, which `fetch` reports as a `TypeError`;
  - a timeout of 10 s per attempt, which `AbortSignal.timeout` reports as a `TimeoutError`;
  - a 5xx status.
- **Any other thrown error passes through unchanged and isn't retried.** That includes the no-network guard's error from S02.
- **Transient errors are recognised by `name`,** not `instanceof`: under Jest, errors from Node's internals come from another realm and fail `instanceof` (checked with a throwaway test).
- **The waits use the injected `Clock`** (the `CLOCK` token), the same one the limiter uses.
- **Attempts:** 3 in total. The client waits 1 s before the second attempt and 2 s before the third.
- **Every attempt goes through the limiter,** so retries count toward the rate limit.
- **403 and 404 are never retried.**
- **After the last failed attempt,** the client throws `SecUnavailableError`, with the URL, the number of attempts and the last cause.
- `SecUnavailableError` only reaches the startup load, which then fails (S16). No endpoint maps it to a response, so the API has no 502 yet (S06, S24).

**Tests**
- `src/sec/http-sec-client.spec.ts`:
  - `succeeds on attempt 3 after two 503s`
  - `throws SecUnavailableError after 3 failed attempts`
  - `SecUnavailableError carries the URL, the attempts and the last cause`
  - `retries a network TypeError`
  - `retries a TimeoutError`. The fake `fetch` rejects with one, because `AbortSignal.timeout` may not follow fake timers.
  - `does not retry another thrown error, such as the no-network guard's`
  - `does not retry a 403 or a 404`
  - `waits 1 s, then 2 s`
  - `counts retries toward the rate limit`
  - `gives each attempt its own timeout signal`
- The S10 test for "any other status" uses a 429, because a 503 is now retried.

## M4. Data in memory

### S13. Sort filings in SEC's order

As an API client, I want filings newest first in a stable order, so that pages never shuffle.

**Acceptance criteria**
- **`compareFilings(a, b)`** in `src/store/filing-order.ts` sorts by `filingDate` descending, then `acceptanceDateTime` descending, then `accessionNumber` descending (K30, K31).
- The result doesn't depend on the input order.
- It compares a `FilingSortKey`, the three fields alone, so the cursor (S19) can use it too.
- `test/fakes/saved-filings.ts` gives a company's full saved history in SEC's order, for this and later tests.

**Tests**
- `src/store/filing-order.spec.ts`:
  - `orders by filingDate, then acceptanceDateTime, then accessionNumber, all descending`
  - `reproduces SEC's order for all 113,738 saved filings of the six companies`. This includes the 766 ties (Q12).
  - `gives the same result for shuffled input`
- Manual: without the accession-number key, two of these tests fail.

### S14. Build one document URL per filing

As an API client, I want a working link to each filing's primary document, the same in every endpoint, so that I can open it and compare responses.

**Acceptance criteria**
- **`documentUrl(cik, accessionNumber, primaryDocument)`** in `src/store/document-url.ts` returns `https://www.sec.gov/Archives/edgar/data/{cik}/{accession number without dashes}/{primaryDocument}`.
  - It uses the unpadded CIK (K22, K23).
  - It encodes each path segment of `primaryDocument` separately and keeps the `/` between them (K24).
  - It returns `null` when `primaryDocument` is `null` (#25).
- **`linkCik(ciks)`** returns the lowest CIK among the supported companies that list the filing (#13). It compares CIKs as numbers.

**Tests**
- `src/store/document-url.spec.ts`:
  - `builds https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/aapl-20260926.htm for Apple's 10-K` (K22)
  - `keeps the rendering folder in xslF345X06/form4.xml` (K24)
  - `returns null without a primary document`
  - `picks 886982 for a filing listed under 1065280 and 886982`
  - `compares CIKs as numbers, not strings`
  - `encodes each path segment on its own`
  - `returns the only CIK of a filing listed once`
- Manual: both example URLs appear in `investigation/sec/sources.tsv` with status 200.

### S15. Build the snapshot

As a developer, I want one immutable snapshot of all six companies, so that every request reads consistent data.

**Acceptance criteria**
- **`buildSnapshot(companies)`** in `src/store/snapshot.ts` is a plain function. It takes the parsed submissions of the six companies and builds:
  - each company's filings, sorted with `compareFilings`;
  - a ticker index, from the `tickers` in the six submissions files;
  - an accession index across the six companies, where each filing lists its companies sorted by CIK as numbers;
  - each filing's document URL, from `linkCik`.
- The snapshot is read-only after it's built.

**Tests**
- `src/store/snapshot.spec.ts`:
  - `holds 113,738 filings for the six companies` (Q11)
  - `indexes the 14 tickers of the six companies`
  - `lists 0000769993-05-000151 under Goldman Sachs and Netflix` (K34)
  - `sorts the companies of a shared filing by CIK as numbers: 886982, then 1065280`
  - `gives the 4 shared filings Goldman Sachs's CIK in their document URL`

### S16. Load the six companies at startup

As an API client, I want every request served from memory, so that responses are fast and never wait for SEC.

**Acceptance criteria**
- **`abstract class FilingStore`** in `src/store/filing-store.ts` is the only way endpoints read data. Its `current()` returns the snapshot. A request calls it once and reads everything from that snapshot, so a later refresh (S27) can't mix old and new data. `InMemoryFilingStore` implements it.
- **Before the server listens,** the store loads each supported company's main file and every page in its `filings.files`, then calls `buildSnapshot()`. For the saved data that's 54 requests (6 + 48).
- **If any request still fails after its retries,** startup fails with an error that names the company and the file. `bootstrap()` logs it and sets exit code 1. The store never loads a company partly.
- **After loading,** the app logs the number of companies and filings, and how long the load took.
- **`createTestApp()`** now binds `FixtureSecClient`, so every e2e suite starts with the saved data.

**Tests**
- `src/store/in-memory-filing-store.spec.ts`:
  - `requests each company's main file and all 48 older pages`
  - `fails when one page is missing`
  - `current() returns the same snapshot until it's replaced`
- `test/e2e/startup.e2e-spec.ts`:
  - `the app does not start when a page is missing`
  - `logs the number of companies and filings after loading`

## M5. Endpoints

### S17. Look up a company by ticker

As an API client, I want to find a company by any of its tickers, so that I can get its CIK and name.

**Acceptance criteria**
- **`GET /v1/companies/{ticker}`** returns `{ "data": { "cik": "320193", "name": "Apple Inc.", "tickers": ["AAPL"] } }` (P1–P4).
- **Matching:**
  - The API trims and uppercases the ticker, then matches it exactly against the six companies' tickers (#8, K3).
  - Every ticker of a company works (#4, K5).
  - There's no format check.
- **An unknown ticker gets a 404 problem with the code `TICKER_NOT_FOUND`.** That includes a retired ticker such as `FB` (#7, K6) and the ticker of a company outside the six.
- **`normalizeTicker()`** in `src/companies/ticker.ts` is a plain function.

**Tests**
- `src/companies/ticker.spec.ts`:
  - `trims and uppercases " aapl "`
  - `keeps the dash in GS-PA`
- `test/e2e/companies.e2e-spec.ts`:
  - `GET /v1/companies/AAPL returns Apple inside data`
  - `GET /v1/companies/aapl returns Apple`
  - `GOOG, GOOGL, GOOGM and GOOGN all return Alphabet`
  - `GS-PA returns Goldman Sachs`
  - `NFLX returns the name exactly as SEC sends it, "NETFLIX INC"` (P4)
  - `FB returns a 404 TICKER_NOT_FOUND problem`
  - `MSFT returns a 404 TICKER_NOT_FOUND problem`
  - `sets X-Request-Id on a 200`
  - `POST /v1/companies/AAPL returns a 404 ROUTE_NOT_FOUND problem`
  - `GET /v1/companies/%E0%A4%A returns a 400 INVALID_PATH problem` (P11)

### S18. Validate query parameters

As an API client, I want a typo in a parameter name to fail, so that I never mistake an unfiltered result for a filtered one.

**Acceptance criteria**
- **A global validation pipe** validates each query DTO with class-validator. It rejects any parameter the DTO doesn't declare.
- **Every endpoint has a query DTO,** so the rule covers all of them. The company lookup from S17 gets an empty DTO in this story. S20 and S23 declare their own.
- The 400 problem has the code `INVALID_QUERY`, and one `errors[]` entry per problem, with the parameter name and a message.

**Tests**
- `test/e2e/companies.e2e-spec.ts`:
  - `GET /v1/companies/AAPL?x=1 returns 400 INVALID_QUERY naming x`
  - `two unknown parameters return two entries in errors[]`

### S19. Encode cursors and select pages

As a developer, I want the cursor and the page selection as plain functions, so that the list endpoint can return a real `nextCursor` from its first version.

**Acceptance criteria**
- **`src/filings/cursor.ts`** encodes and decodes an opaque base64url cursor. It holds a format version, the CIK, the filters and the last filing's sort key (`filingDate`, `acceptanceDateTime`, `accessionNumber`). `limit` isn't part of it (P10).
- **Decoding rejects:**
  - a malformed cursor, or an unknown version;
  - a cursor made for another company;
  - a cursor whose filters differ from the request's, including a filter that's missing or added. The error says which filters the cursor expects.
- **`src/filings/paginate.ts`** returns the page after a cursor's key, found by binary search on the sorted list, not by offset.
  - It looks one filing ahead, so `nextCursor` is `null` on the last page, including a last page with exactly `limit` filings.
  - Paging forward never repeats or skips a filing that existed for the whole walk. That holds even when filings are added at the top, or when the cursor's own filing is removed.

**Tests**
- `src/filings/cursor.spec.ts`:
  - `round-trips a cursor`
  - `rejects a malformed cursor`
  - `rejects an unknown version`
  - `rejects a cursor made for another company`
  - `rejects a cursor made for other filters`
- `src/filings/paginate.spec.ts`:
  - `returns the filings after the cursor's key`
  - `returns nextCursor null on the last page`
  - `returns nextCursor null when the last page has exactly limit filings`
  - `does not repeat filings when new ones are added at the top`
  - `still works when the cursor's filing is removed`

### S20. List a company's filings, page by page

As an API client, I want a company's filings newest first, one page at a time, so that I can read its whole history without sorting or gaps.

**Acceptance criteria**
- **`GET /v1/companies/{ticker}/filings`** returns `{ data, page: { limit, nextCursor } }`, using S19's functions.
- **Each item has** `accessionNumber`, `form`, `filingDate`, `reportDate` and `primaryDocumentUrl` (P1). `acceptanceDateTime` isn't exposed (#5).
- **The list includes every filing SEC lists under the company,** including filings that others made about it (#2, K36).
- **`limit`** is a whole number from 1 to 100. Any other value, or an empty `limit=`, gets a 400 `INVALID_QUERY`, with no clamping.
  - **It may change between pages** (P10). The cursor doesn't record it, so the next page starts right after the last filing, whatever its size.
  - **A request without `limit` gets 20,** on the first page and on every later one. `page.limit` in each response shows the size used.
- **`cursor`** comes from the previous page's `nextCursor`. The client repeats the first page's filters with it. A malformed or empty `cursor`, or one that doesn't match the request, gets a 400 `INVALID_QUERY` whose `errors[]` entry names `cursor`.
- An unknown ticker gets a 404 problem with the code `TICKER_NOT_FOUND`.
- **An empty list is a 200:** `{ "data": [], "page": { "limit": 20, "nextCursor": null } }`.
- The query DTO declares `limit` and `cursor`. S21 and S22 add the filters.

**Tests**
- `test/e2e/filings-list.e2e-spec.ts`:
  - `returns Apple's 20 newest filings in SEC's order`
  - `starts with 0001950047-26-011560, a Form 144 filed on 2026-11-27`
  - `returns reportDate null for that Form 144`
  - `walking Apple's filings with limit=100 returns all 2,286 once, in order`
  - `limit=0, limit=101 and limit=2.5 return 400`
  - `an empty limit= or cursor= returns 400`
  - `a cursor from Apple's list returns 400 on Netflix's list`
  - `a first page of 20, then the cursor with limit=100, returns the next 100 filings`
  - `the cursor without limit returns 20 filings, after a first page with limit=100`
  - `?forms=10-K returns 400 naming forms`
  - `returns a 404 TICKER_NOT_FOUND problem for FB`

### S21. Filter by form type

As an API client, I want only the filings of one form type, so that I can find, for example, every annual report.

**Acceptance criteria**
- **`form`** is trimmed, uppercased and matched exactly (#1, K32). `10-K` doesn't match `10-K/A` or `10-K405`.
- **A form with spaces works when URL-encoded,** for example `form=DEF%2014A`.
- **One `form` per request.** A repeated `form` gets a 400.
- **An empty or whitespace-only `form`,** such as `form=` or `form=%20`, gets a 400 with the code `INVALID_QUERY`.
- **The next page repeats the `form`.** A cursor sent without it, or with another filter, gets a 400 (S19).
- **`matchesForm()`** in `src/filings/filing-filters.ts` is a plain function.

**Tests**
- `src/filings/filing-filters.spec.ts`:
  - `matches 10-K exactly`
  - `does not match 10-K/A for 10-K`
  - `trims and uppercases " 10-k "`
- `test/e2e/filings-form-filter.e2e-spec.ts`:
  - `form=10-K returns only Apple's 10-K filings`
  - `form=10-K/A returns only amendments`
  - `form=DEF%2014A returns Apple's proxy statements`
  - `two form parameters return 400`
  - `form= and form=%20 return 400`
  - `form=10-K&limit=31 returns all 31 of Apple's 10-K filings with nextCursor null`
  - `a cursor sent with the same form returns the next page, with only that form`
  - `a cursor sent without its form filter returns 400 naming cursor`
  - `a cursor sent with an extra filter returns 400 naming cursor`

### S22. Filter by filing date range

As an API client, I want the filings of a date range, so that I can see what a company filed in a given period.

**Acceptance criteria**
- **`filingDateFrom` and `filingDateTo`** filter on `filingDate` and include both ends (#5).
  - They must be real calendar dates in `YYYY-MM-DD` format. `2026-02-30` and `2026-2-3` get a 400.
  - A `filingDateFrom` after the `filingDateTo` gets a 400.
- Either parameter works alone, and both work together with `form`.
- **An empty `filingDateFrom=` or `filingDateTo=`** gets a 400 with the code `INVALID_QUERY`.
- **A range with no filings** returns the empty list from S20.

**Tests**
- `src/filings/filing-filters.spec.ts`:
  - `includes both ends of the range`
  - `rejects 2026-02-30`
  - `rejects 2026-2-3`
- `test/e2e/filings-date-filter.e2e-spec.ts`:
  - `form=SC%2013G with both dates 2005-02-08 returns Netflix's SC 13G with Goldman Sachs's document URL` (#13)
  - `filingDateFrom after filingDateTo returns 400`
  - `filingDateFrom alone returns only filings on or after that date`
  - `filingDateTo alone returns only filings on or before that date`
  - `an empty filingDateFrom= returns 400`
  - `Alphabet with filingDateTo=2015-10-01 returns 200 with data [] and nextCursor null`. Alphabet's history starts on 2015-10-02 (#10).

### S23. Get a filing by accession number

As an API client, I want a filing by its accession number, so that I can resolve a reference without knowing the company.

**Acceptance criteria**
- **`GET /v1/filings/{accessionNumber}`** returns `{ "data": {...} }` (P3). `data` holds the filing's fields plus `companies: [{ cik, name }]`, sorted by CIK as numbers (#13, K34).
- **Only the format `##########-##-######` is accepted.** Anything else gets a 400 with the code `INVALID_ACCESSION_NUMBER`, including the 18-digit form without dashes (#15, K9).
- **A well-formed number that none of the six companies lists gets a 404 with the code `FILING_NOT_FOUND`** (#6).
- `primaryDocumentUrl` equals the URL in the companies' lists (#13).
- **The endpoint declares no query parameters.** Any query parameter gets a 400 with the code `INVALID_QUERY` (S18).

**Tests**
- `test/e2e/filing-lookup.e2e-spec.ts`:
  - `returns 0000769993-05-000151 with Goldman Sachs, then Netflix, in companies`
  - `returns the same primaryDocumentUrl as Netflix's list`
  - `returns Apple's 10-K 0000320193-26-000026 with one company`
  - `returns a 400 INVALID_ACCESSION_NUMBER problem for 000076999305000151`
  - `returns a 400 INVALID_QUERY problem for ?x=1`
  - `returns a 404 FILING_NOT_FOUND problem for 0001288776-15-000008`, Google Inc.'s 2014 10-K. Its CIK, 1288776, isn't one of the six (#10, F16).

## M6. Documentation

### S24. Publish the OpenAPI document at /docs

As an API client, I want a machine-readable description of the API, so that I can explore it and generate a client.

**Acceptance criteria**
- **`@nestjs/swagger`** serves the UI at `/docs` and the JSON document at `/docs-json`, outside `/v1`.
- **It documents** the three endpoints, every parameter, and the response and problem schemas, including the `data` envelope.
- **Field formats:** `filingDate` and `reportDate` have `format: date`. `reportDate` and `primaryDocumentUrl` are nullable.
- **Errors:** it documents the 400, 404 and 500 problems, and each endpoint's possible `code` values. It doesn't list 502, because no endpoint reaches SEC.
- **The list endpoint's description** explains the pagination behaviour: pages show the latest data, the next page repeats the filters, a walk never repeats or skips a filing, and new filings appear from the first page.
- The `/docs` routes carry `X-Request-Id`, like every other response (S05).

**Tests**
- `test/e2e/openapi.e2e-spec.ts`:
  - `GET /docs-json lists the three /v1 paths`
  - `declares format date for filingDate and reportDate`
  - `marks reportDate and primaryDocumentUrl as nullable`
  - `documents application/problem+json responses`
  - `lists each endpoint's code values`
  - `describes the pagination behaviour on the list endpoint`
  - `does not document 502`
  - `GET /docs-json carries an X-Request-Id header`

### S25. Complete the README

As a first-time user, I want to run the API and try every endpoint by following one page, so that I need nothing else.

**Acceptance criteria**
- **The README has grown with each story since S01.** This story completes it, and reviews it as a whole.
- **Run steps for a fresh clone:**
  1. Run `nvm install`, which reads `.nvmrc` and installs Node 26 if needed.
  2. Run `npm ci`.
  3. Run `cp .env.example .env` and set `SEC_USER_AGENT`.
  4. Run `npm start`, and wait for the log entry that reports the loaded filings (S16). That took 12 s in a run against SEC at the default rate.
- **Curl examples** for each endpoint and each kind of error, each with its expected status and a shortened response (P9).
- **Behaviour a user needs to know:**
  - the data is as of startup (until S27);
  - a company's list includes filings that others made about it (#2);
  - retired tickers such as `FB` aren't supported (#7), and Alphabet's history starts on 2015-10-02 (#10);
  - what `reportDate` means, and when it's `null` (#12), and when `primaryDocumentUrl` is `null` (#25);
  - the document URL rule for the 4 shared filings (#13);
  - how pages behave when the data changes, and that the next page repeats the filters;
  - how clients should treat an error code they don't know (S06);
  - the rate limit applies to one process, and processes on the same IP address share SEC's 10 requests per second.
- **A table of environment variables** that matches `.env.example`.
- **The commands** for lint, tests and build.

**Tests**
- `test/docs/markdown-links.spec.ts`, from S01.
- Manual: follow the README on a fresh clone, run each curl example against the real app, and check that each status matches the README.

### S26. Complete the decisions note

As a reviewer, I want a short note on what was built, what was skipped and what comes next, so that I can judge the trade-offs quickly.

**Acceptance criteria**
- **`DECISIONS.md` has grown with each story since S01.** This story completes it, and reviews it as a whole.
- It's about two pages at most, with four parts: what's built; the main decisions, each with one reason and a link to the findings; what's skipped; and what's next.
- **It covers at least:**
  - data in memory, loaded at startup;
  - literal SEC data: `null` for missing values, exact matching, no ticker aliases;
  - one document URL per filing;
  - cursor pagination, the repeated filters, and the behaviour when data changes;
  - problem details, the error codes and the request id;
  - the rate limit and the retries;
  - Node 26, TypeScript 6.0, the spike result and the configuration without `@nestjs/config`.

**Tests**
- `test/docs/markdown-links.spec.ts`, from S01.
- Manual: a review of the note against this list.

## M7. After the first version

### S27. Refresh the data periodically

As an API client, I want new filings to appear without a restart, so that the data stays current.

**Acceptance criteria**
- **`REFRESH_INTERVAL_MINUTES`** sets the interval. Its default is chosen at the start of this story (60 is proposed), and it goes into `.env.example`.
- **A timer in a service** reloads each company, with its main file and all its pages, through the same SEC client, limiter and retries.
- **A company's new data replaces the old only when its reload is complete.** If a reload fails, the old data stays, and the app logs a warning with the error.
- **After each reload,** the store builds a new snapshot with `buildSnapshot()`, which rebuilds the accession index and the document URLs (#13). `current()` then returns the new snapshot.
- **A request reads one snapshot** through `current()` (S16), so a page never mixes old and new data.
- Cursors from before a refresh keep working (S19).
- The README and `DECISIONS.md` describe the refresh, and how old the data can be.

**Tests**
- `src/store/refresh.spec.ts`, with fake timers:
  - `reloads after the interval`
  - `keeps the old data when a reload fails`
  - `swaps a company only after all its pages load`
  - `rebuilds document URLs after a swap`
- `test/e2e/refresh.e2e-spec.ts` › `a cursor from before a refresh still returns the next page`

## Later

These ideas are for future work. Apps that use the API today could keep using it as they do now.

### Download SEC data once and share it

Today, the API downloads 54 files from the SEC before it can answer requests. Suppose we start the same API on a second server to handle more traffic. That server has its own memory, so it downloads the same 54 files again.

This creates three problems.

- **We download the same data twice.** Starting the API on two servers takes 108 requests. Both servers share the SEC's limit of 10 requests per second.
- **Starting the API depends on the SEC.** If the SEC is down, a server that already has the data can keep answering requests. But starting the API on another server, deploying new code, or restarting after a crash fails until the SEC is back.
- **The servers can give different answers.** Suppose the SEC publishes a filing between the two downloads. A customer who reaches the first server sees the older list. A customer who reaches the second sees the new filing. The same can happen if each server updates its data on its own schedule, as proposed in S27.

Instead, one task would download the SEC files on a schedule. After checking every file, it would combine their data into one shared file. If any download or check failed, the previous file would stay available.

Each server would read that shared file when it starts and check for updates while it runs. So a new server could start even when the SEC is down, using the data already saved. One server might see an update a little earlier than another, but both read the same file, so they end up with the same data.

For six companies, one file is enough. The data fits in memory, and the task replaces the whole file at once. The file could live in a service such as Amazon S3. A database would become useful if we added many more companies, updated one filing at a time, or needed more complex searches.

The endpoints already get their data through `FilingStore.current()`. We could replace `InMemoryFilingStore` with a store that reads the shared file. Clients would keep using the same API addresses and getting the same response format.

### Smaller additions to the API

- Let clients look up a filing as it appears under a particular company with `GET /v1/companies/{ticker}/filings/{accessionNumber}` (#13). A client could then check in one call whether a filing belongs to that company.
- Add `acceptanceDateTime` to show when the SEC accepted a filing (#5). `filingDate` gives only the day, so clients can't tell which of two filings from the same day came first.
- Let clients request several `form` values at once, such as `10-K` and `10-Q`. Today a client needs one request for each form.
