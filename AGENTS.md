# Filings API

A read-only REST API, in TypeScript and NestJS, over SEC EDGAR filings for six companies: Apple, Meta, Alphabet, Amazon, Netflix and Goldman Sachs.
It looks up a company by ticker, lists the company's filings newest first with filters and pagination, and fetches one filing by accession number.
SEC's behaviour and the API contract are documented in `investigation/sec-edgar-findings.md`.

## Git

- To commit, follow the commit skill in `.agents/skills/commit/SKILL.md`.
- To create or update a pull request, follow the pr-create skill in `.agents/skills/pr-create/SKILL.md`.

## Writing style

- Use short sentences, one idea per sentence.
- Use the active voice.
- Use the same term for the same thing.
- Write comments and docs for a reader who opens the file in six months and never saw the conversation that produced it.
- Describe the current state. Do not write "previously", "no longer", "we decided" or "as discussed".

## Rules

- Never commit `.env`.
- Add every new environment variable to `.env.example`, with a placeholder value.
- Never write a real person's name or email address in code, tests or fixtures.
- Put every value the code needs from outside, such as the contact in the SEC User-Agent, in an environment variable.
- Keep the project easy to run for someone who uses it for the first time. The setup steps in the README must work from a fresh clone.
