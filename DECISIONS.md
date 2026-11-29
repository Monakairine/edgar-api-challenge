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
- **Prettier** formats code and JSON. Markdown is excluded, because Prettier would realign every table in the documents.

## Tests

- **No test can reach the network.**
  - A Jest setup file replaces `fetch` in every test with one that rejects. Tests use saved SEC responses, or a fake `fetch`, instead.
  - It rejects with a plain `Error`, not the `TypeError` that `fetch` uses for network failures. The SEC client retries `TypeError`s, and the retries would hide the guard's message.
  - `fetch` is the only HTTP API the code uses, so the guard covers every way a test could call SEC.
- **CI runs the same checks as the README:** lint, the format check, typecheck, tests and the build, on every push to `main` and every pull request.
  - It reads the Node version from `.nvmrc`, so local runs and CI use the same Node line.
  - It needs no secrets, because no test calls SEC or reads `SEC_USER_AGENT`.
  - It has read-only permissions, and doesn't keep the checkout token, because it never pushes.
