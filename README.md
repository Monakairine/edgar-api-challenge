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
npm start
```

The server listens on port 3000, and its routes live under `/v1`. It has no endpoints yet, so every request gets a 404.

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
