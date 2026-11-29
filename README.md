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

The server listens on port 3000, and its routes live under `/v1`. It has no endpoints yet, so every request gets a 404.

Every response carries an `X-Request-Id` header: a UUID that the server creates for each request. The server ignores any `X-Request-Id` that the client sends.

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

GitHub Actions runs these five checks on every push to `main` and on every pull request (`.github/workflows/ci.yml`). The workflow needs no secrets.

## Documents

- [PLAN.md](PLAN.md): the stories, their acceptance criteria and their tests.
- [DECISIONS.md](DECISIONS.md): the decisions so far, each with its reason.
- [investigation/sec-edgar-findings.md](investigation/sec-edgar-findings.md): how SEC EDGAR behaves, with sources.
