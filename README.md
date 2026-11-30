# Filings API

A read-only REST API, in TypeScript and NestJS, over SEC EDGAR filings for six companies: Apple, Meta, Alphabet, Amazon, Netflix and Goldman Sachs.

The API is built one story at a time. [PLAN.md](PLAN.md) lists the stories, and this README describes what works so far.

## Requirements

- Node 26. With [nvm](https://github.com/nvm-sh/nvm), `nvm install` reads `.nvmrc` and installs Node 26 if needed.
- npm, which comes with Node.

## Run the API

```bash
nvm install
```

```bash
npm ci
```

```bash
cp .env.example .env
```

Then edit `.env` and set `SEC_USER_AGENT` to your name and email address. SEC asks for this contact in every request, so the app doesn't start without it.

```bash
npm start
```

Before the server listens, the app loads the full filing history of the six companies from SEC: 54 files at 5 requests per second. That took 12 s in a run at the default rate. The app logs an entry when the load ends:

```json
{"level":"log","pid":4242,"timestamp":1764412800000,"message":"Loaded the filings","context":"FilingStore","companies":6,"filings":113738,"durationMs":12026}
```

If a file still fails after its retries, the app logs which company and file failed, and exits with code 1.

The server listens on port 3000, and its routes live under `/v1`.

Every response carries an `X-Request-Id` header: a UUID that the server creates for each request. The server ignores any `X-Request-Id` that the client sends.

The API only reads requests' paths and queries. It doesn't parse request bodies, so a body is ignored.

## Endpoints

The OpenAPI document describes every endpoint, parameter, response and error code:

- **`http://localhost:3000/docs`** shows it in the Swagger UI, where you can also send requests.
- **`http://localhost:3000/docs-json`** returns the JSON document, for example to generate a client.

Both live outside `/v1`.

### Look up a company by ticker

```bash
curl -s http://localhost:3000/v1/companies/AAPL   # 200
```

```json
{ "data": { "cik": "320193", "name": "Apple Inc.", "tickers": ["AAPL"] } }
```

- **The ticker is trimmed and uppercased,** then matched exactly against the tickers SEC lists for the six companies. So `aapl` finds Apple.
- **Every ticker of a company works,** such as `GOOGM` for Alphabet or `GS-PA` for Goldman Sachs.
- **`name` is SEC's name for the company, exactly as SEC sends it,** such as `NETFLIX INC`.
- **An unknown ticker gets a 404 `TICKER_NOT_FOUND` problem.** That includes a retired ticker such as `FB`, and the ticker of a company outside the six.
- **The lookup takes no query parameters.** Any parameter gets a 400 `INVALID_QUERY` problem, with one `errors` entry per parameter:

```bash
curl -s 'http://localhost:3000/v1/companies/AAPL?x=1'   # 400
```

```json
{
  "type": "about:blank",
  "title": "Bad Request",
  "status": 400,
  "detail": "One or more query parameters are invalid.",
  "instance": "/v1/companies/AAPL",
  "code": "INVALID_QUERY",
  "requestId": "5b0c7a4e-…",
  "errors": [{ "parameter": "x", "message": "x isn't a parameter of this endpoint." }]
}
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

The values above come from SEC's data on 28 Nov 2026. A running app returns the data it loaded at startup.

- **Filings come newest first:** by `filingDate`, then by SEC's acceptance time, then by `accessionNumber`, all descending. That's the order SEC lists them in.
- **The list holds every filing SEC lists under the company,** including filings that others made about it, such as an investor's SC 13G.
- **`reportDate` is `null`** when SEC gives no report date. **`primaryDocumentUrl` is `null`** when SEC gives no primary document.
- **`limit`** is a whole number from 1 to 100, and the default is 20. Each page may use a different `limit`, and `page.limit` shows the size used.
- **For the next page,** send the previous page's `nextCursor` as `cursor`, with the same filters as the first page. `nextCursor` is `null` on the last page.
- **A bad `limit` or `cursor` gets a 400 `INVALID_QUERY` problem,** whose `errors` entry names the parameter. That includes an empty value, and a cursor from another company's list.

#### Filter by form type

```bash
curl -s 'http://localhost:3000/v1/companies/AAPL/filings?form=10-K'
curl -s 'http://localhost:3000/v1/companies/AAPL/filings?form=DEF%2014A'
```

- **`form` is trimmed, uppercased and matched exactly.** `10-K` doesn't match the amendment `10-K/A` or the older `10-K405`. Ask for each form type on its own.
- **A form type with a space must be URL-encoded,** as in `DEF%2014A`.
- **One `form` per request.** A repeated, empty or blank `form` gets a 400 `INVALID_QUERY`.

#### Filter by filing date

```bash
curl -s 'http://localhost:3000/v1/companies/AAPL/filings?filingDateFrom=2026-01-01&filingDateTo=2026-06-30'
curl -s 'http://localhost:3000/v1/companies/NFLX/filings?form=SC%2013G&filingDateFrom=2005-02-08&filingDateTo=2005-02-08'
```

- **`filingDateFrom` and `filingDateTo` filter on `filingDate`, and include both ends.** Either one works alone, and both work with `form`.
- **Each must be a real date in `YYYY-MM-DD` format.** `2026-02-30`, `2026-2-3` and an empty value get a 400 `INVALID_QUERY`.
- **A `filingDateFrom` after the `filingDateTo` gets a 400.**
- **A range with no filings returns an empty list:** `{ "data": [], "page": { "limit": 20, "nextCursor": null } }`. For example, Alphabet's history starts on 2015-10-02, so `filingDateTo=2015-10-01` finds nothing.

#### The next page needs the same filters

Send `nextCursor` with the first page's `form`, `filingDateFrom` and `filingDateTo`. A cursor sent without one of them, or with a filter the first page didn't have, gets a 400 that names `cursor` and lists the filters it expects.

### Get a filing by accession number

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

- **`companies` lists the supported companies that list the filing,** sorted by CIK as numbers. This SC 13G is Goldman Sachs's filing about Netflix, so both list it.
- **`primaryDocumentUrl` is the same as in each company's list.** It uses the first company's CIK.
- **The accession number must have the format `##########-##-######`.** Any other shape, including the 18-digit form without dashes, gets a 400 `INVALID_ACCESSION_NUMBER` problem.
- **A number that none of the six companies lists gets a 404 `FILING_NOT_FOUND` problem.**
- **The lookup takes no query parameters.** Any parameter gets a 400 `INVALID_QUERY` problem.

## Logs

The app writes one JSON object per line to standard output, and errors to standard error. That covers startup messages, configuration errors and one entry per request:

```json
{"level":"log","pid":4242,"timestamp":1764412800000,"message":"request completed","context":"Request","requestId":"5b0c7a4e-…","method":"GET","path":"/v1/unknown","query":"form=10-K","status":404,"durationMs":2}
```

- `requestId` matches the response's `X-Request-Id`, so a request id from a response leads to its entries.
- A 500 adds an error entry with the same `requestId`, the `code` and `error: { name, message, stack }`. A 4xx is logged only as its request entry.
- The query is logged in full, because the API's parameters carry no personal data.

## Errors

Every error is a JSON problem (RFC 9457) with the content type `application/problem+json`:

```bash
curl -s http://localhost:3000/v1/unknown   # 404
```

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

## Configuration

The app reads these environment variables at startup. It loads `.env` when the file exists, and a variable already set in your shell wins over the file.

| Variable | Required | Default | What it sets |
|---|---|---|---|
| `SEC_USER_AGENT` | Yes | | The contact in the User-Agent of every request to SEC: your name and email address, such as `Name email@domain.com`. |
| `SEC_MAX_REQUESTS_PER_SECOND` | No | `5` | The most requests per second the app sends to SEC: a whole number from 1 to 10. SEC allows 10 per IP address, so the default leaves room for other tools. |
| `PORT` | No | `3000` | The HTTP port: a whole number from 1 to 65535. |

If a variable is missing or invalid, the app lists every problem and exits with code 1.

## Check the code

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

`npm test` runs the unit and end-to-end tests. No test can reach the network: `test/setup/no-network.ts` makes `fetch` fail in every test, so a test that tries to call SEC fails.

Tests that need SEC data read the responses saved on 28 Nov 2026 in `investigation/sec/api/submissions/`, through `test/fakes/saved-sec-data.ts`. Those files are a frozen snapshot, and a checksum test fails if one changes. To fetch fresh data, follow "How to reproduce" in [the findings](investigation/sec-edgar-findings.md#how-to-reproduce), which writes to a new folder.

GitHub Actions runs these five checks on every push to `main` and on every pull request (`.github/workflows/ci.yml`). The workflow needs no secrets.

## Documents

- [PLAN.md](PLAN.md): the stories, their acceptance criteria and their tests.
- [DECISIONS.md](DECISIONS.md): the decisions so far, each with its reason.
- [investigation/sec-edgar-findings.md](investigation/sec-edgar-findings.md): how SEC EDGAR behaves, with sources.
