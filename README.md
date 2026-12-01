# Filings API

A read-only REST API over SEC EDGAR filings for six companies: Apple, Meta, Alphabet, Amazon, Netflix and Goldman Sachs. It's built with TypeScript and NestJS.

- Look up a company by ticker.
- List a company's filings newest first, filtered by form type and filing date, with cursor pagination.
- Get one filing by accession number.

The app loads SEC's data into memory when it starts. Filings that SEC adds later appear after a restart.

## Quick start

You need Node 26 and npm. Check your version first:

```bash
node --version
```

If you use [nvm](https://github.com/nvm-sh/nvm), `nvm install` reads `.nvmrc` and installs Node 26.

1. Install the dependencies:

   ```bash
   npm ci
   ```

2. Create your `.env`:

   ```bash
   cp .env.example .env
   ```

   Then replace the placeholder in `SEC_USER_AGENT` with your name and email address, such as `Name email@domain.com`. SEC asks every client for a contact. The placeholder passes the app's format check, so the app can't tell if you forget to replace it.

3. Start the app:

   ```bash
   npm start
   ```

   The app first loads the six companies' filings from SEC: 54 files at 5 requests per second, which takes about 12 s. The server is ready when the log shows "Loaded the filings". If a file still fails after its retries, the app logs which company and file failed, and exits with code 1.

4. Try it:

   ```bash
   curl -s http://localhost:3000/v1/companies/AAPL
   ```

   The Swagger UI at http://localhost:3000/docs lists every endpoint and lets you send requests.

## API at a glance

| Endpoint | Returns |
|---|---|
| `GET /v1/companies/{ticker}` | One company, found by any of its tickers. |
| `GET /v1/companies/{ticker}/filings` | The company's filings, newest first. Filters: `form`, `filingDateFrom` and `filingDateTo`. Pages: `limit` and `cursor`. |
| `GET /v1/filings/{accessionNumber}` | One filing, and the supported companies that list it. |

The OpenAPI document describes every parameter, response and error code. `http://localhost:3000/docs` shows it in the Swagger UI, and `http://localhost:3000/docs-json` returns it as JSON, for example to generate a client. Both live outside `/v1`.

[postman/filings-api.postman_collection.json](postman/filings-api.postman_collection.json) is a Postman collection with a request for every endpoint and every error a client can trigger. Import it, start the app, and run the collection in order, because "First page" saves the cursor that "Next page" uses. Its `baseUrl` variable is `http://localhost:3000`. Each request checks its status, and its problem `code` if it's an error. An e2e test sends the same requests to the app, so the collection stays in step with the API.

The examples below show SEC's data on 28 Nov 2026. A running app returns the data it loaded at startup.

### Look up a company

```bash
curl -s http://localhost:3000/v1/companies/AAPL   # 200
```

```json
{ "data": { "cik": "320193", "name": "Apple Inc.", "tickers": ["AAPL"] } }
```

### List a company's filings

```bash
curl -s 'http://localhost:3000/v1/companies/AAPL/filings?limit=2'   # 200
```

```json
{
  "data": [
    {
      "accessionNumber": "0001950047-26-011560",
      "form": "144",
      "filingDate": "2026-11-27",
      "reportDate": null,
      "primaryDocumentUrl": "https://www.sec.gov/Archives/edgar/data/320193/000195004726011560/xsl144X01/primary_doc.xml"
    },
    {
      "accessionNumber": "0001140361-26-045775",
      "form": "4",
      "filingDate": "2026-11-25",
      "reportDate": "2026-11-24",
      "primaryDocumentUrl": "https://www.sec.gov/Archives/edgar/data/320193/000114036126045775/xslF345X06/form4.xml"
    }
  ],
  "page": { "limit": 2, "nextCursor": "eyJ2ZXJzaW9uIjox…" }
}
```

More examples with filters:

```bash
curl -s 'http://localhost:3000/v1/companies/AAPL/filings?form=10-K'
curl -s 'http://localhost:3000/v1/companies/AAPL/filings?form=DEF%2014A'
curl -s 'http://localhost:3000/v1/companies/AAPL/filings?filingDateFrom=2026-01-01&filingDateTo=2026-06-30'
```

### Get a filing

```bash
curl -s http://localhost:3000/v1/filings/0000769993-05-000151   # 200
```

```json
{
  "data": {
    "accessionNumber": "0000769993-05-000151",
    "form": "SC 13G",
    "filingDate": "2005-02-08",
    "reportDate": null,
    "primaryDocumentUrl": "https://www.sec.gov/Archives/edgar/data/886982/000076999305000151/netflixinc.txt",
    "companies": [
      { "cik": "886982", "name": "GOLDMAN SACHS GROUP INC" },
      { "cik": "1065280", "name": "NETFLIX INC" }
    ]
  }
}
```

This SC 13G is Goldman Sachs's filing about Netflix, so both companies list it.

## Behaviour worth knowing

**Tickers**

- A ticker is trimmed and uppercased, then matched exactly against the tickers SEC lists for the six companies. So `aapl` finds Apple.
- Every current ticker of a company works, such as `GOOGM` for Alphabet or `GS-PA` for Goldman Sachs. A retired ticker, such as Meta's old `FB`, gets a 404.
- `name` is SEC's name for the company, exactly as SEC sends it, such as `NETFLIX INC`.

**Lists of filings**

- Filings come newest first: by `filingDate`, then by SEC's acceptance time, then by `accessionNumber`, all descending. That's the order SEC lists them in.
- A company's list holds every filing SEC lists under its CIK. That includes filings that others made about it, such as insiders' Form 4s and investors' SC 13Gs.
- `form` is trimmed, uppercased and matched exactly. `10-K` doesn't match the amendment `10-K/A` or the older `10-K405`. Each request takes one `form`, and a form type with a space must be URL-encoded, as in `DEF%2014A`.
- `filingDateFrom` and `filingDateTo` filter on `filingDate` and include both ends. Each must be a real date in `YYYY-MM-DD` format, and `filingDateTo` can't be before `filingDateFrom`.
- `limit` is a whole number from 1 to 100, and the default is 20. It may change between pages.
- For the next page, send the previous page's `nextCursor` as `cursor`, with the first page's filters. A cursor with other filters gets a 400 that lists the filters it expects. `nextCursor` is `null` on the last page.
- A walk through the pages never repeats or skips a filing, even when the data changes, because a cursor holds the position of the last filing, not an offset. A cursor from before a restart still returns the next page.

**Filings**

- `reportDate` is SEC's "period of report", passed through as SEC sends it. For a 10-K, it's the end of the fiscal year. SEC gives none for most filings, such as a 424B2 or a Form 144, and the API then returns `null`.
- `primaryDocumentUrl` is `null` when SEC names no primary document. That's the case for 661 filings from 1994 to 2000.
- 4 filings are listed under two of the six companies. Each has one `primaryDocumentUrl` everywhere, built with the lower CIK, which is Goldman Sachs's in all 4.
- Alphabet's history starts on 2015-10-02, when Alphabet got its own CIK. Google Inc.'s earlier filings are under another CIK, 1288776, which isn't one of the six.

**Requests**

- The two lookups take no query parameters. Any parameter gets a 400 `INVALID_QUERY` problem.
- The API reads only paths and queries, so a request body is ignored.
- Every response has an `X-Request-Id` header: a UUID that the server creates. The server ignores any `X-Request-Id` that the client sends.

## Errors

Every error is a JSON problem (RFC 9457) with the content type `application/problem+json`:

```json
{
  "type": "about:blank",
  "title": "Not Found",
  "status": 404,
  "detail": "No endpoint matches this method and path.",
  "instance": "/v1/unknown",
  "code": "ROUTE_NOT_FOUND",
  "requestId": "5b0c7a4e-…"
}
```

- **`code` names the error,** so a client can handle errors without parsing `detail`. Treat a code you don't know like its HTTP `status`: new codes may be added, but existing codes never change.
- **`requestId` equals the response's `X-Request-Id` header.**
- **A validation error adds `errors`,** with one `{ parameter, message }` entry per problem.

| `code` | Status | When |
|---|---|---|
| `INVALID_QUERY` | 400 | A query parameter is unknown, empty or invalid. |
| `INVALID_ACCESSION_NUMBER` | 400 | The accession number in the path isn't in the `##########-##-######` format. |
| `INVALID_PATH` | 400 | The path can't be decoded, such as a malformed `%` escape. |
| `TICKER_NOT_FOUND` | 404 | No supported company has the ticker. |
| `FILING_NOT_FOUND` | 404 | None of the six companies lists the accession number. |
| `ROUTE_NOT_FOUND` | 404 | No endpoint matches the method and path. |
| `INTERNAL_ERROR` | 500 | An unexpected error. Its `detail` never reveals internals. |

The Postman collection has a request that triggers each error, except `INTERNAL_ERROR`.

## How it works

At startup, the app downloads the six companies' submissions files from SEC: 54 files, one at a time, through a rate limiter, with up to 3 attempts each. It turns them into one read-only snapshot in memory, indexed by ticker, by company and by accession number. Requests read only that snapshot and never call SEC. If a file still fails after its retries, the app doesn't start.

## Limitations and next steps

- **The data is as of startup.** Refreshing it on a schedule is the next story, S27 in [PLAN.md](PLAN.md).
- **The rate limit applies to one process.** Several copies of the API share SEC's limit. PLAN.md's "Later" section describes downloading the data once and sharing it.
- **The API has no authentication.**

[DECISIONS.md](DECISIONS.md) explains the main decisions, what's skipped and why.

## Configuration

The app reads these environment variables at startup. It loads `.env` when the file exists, and a variable already set in your shell wins over the file.

| Variable | Required | Default | What it sets |
|---|---|---|---|
| `SEC_USER_AGENT` | Yes | | The contact in the User-Agent of every request to SEC: your name and email address, such as `Name email@domain.com`. |
| `SEC_MAX_REQUESTS_PER_SECOND` | No | `5` | The most requests per second the app sends to SEC: a whole number from 1 to 10. |
| `PORT` | No | `3000` | The HTTP port: a whole number from 1 to 65535. |

If a variable is missing or invalid, the app lists every problem and exits with code 1.

SEC allows 10 requests per second per user, counted across all of the user's machines. `SEC_MAX_REQUESTS_PER_SECOND` limits one process, so two processes at 5 each use all of it. Retries count toward the limit too.

## Logs

The app writes one JSON object per line to standard output, and errors to standard error. Each request gets an entry whose `requestId` matches the response's `X-Request-Id`.

## Development

```bash
npm run lint
```

```bash
npm run format:check
```

```bash
npm run typecheck
```

```bash
npm test
```

```bash
npm run build
```

`npm test` runs the unit and end-to-end tests. No test can reach the network: `test/setup/no-network.ts` makes `fetch` fail in every test.

Tests that need SEC data read the responses saved on 28 Nov 2026 in `investigation/sec/api/submissions/`. Those files are a frozen snapshot, and a checksum test fails if one changes. To fetch fresh data, follow "How to reproduce" in [the findings](investigation/sec-edgar-findings.md#how-to-reproduce), which writes to a new folder.

GitHub Actions runs these five checks on every push to `main` and on every pull request (`.github/workflows/ci.yml`). The workflow needs no secrets.

## Documents

- [PLAN.md](PLAN.md): the stories, their acceptance criteria and their tests.
- [DECISIONS.md](DECISIONS.md): what's built, the main decisions with their reasons, what's skipped and what's next.
- [investigation/sec-edgar-findings.md](investigation/sec-edgar-findings.md): how SEC EDGAR behaves, with sources.
- [investigation/implementation-quirks.md](investigation/implementation-quirks.md): the SEC quirks the code handles, with examples.
- [PROMPT_LOG.md](PROMPT_LOG.md): the AI conversation behind the project, from the first prompt, with the tool calls the assistant made.
