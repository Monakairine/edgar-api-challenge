---
name: commit
description: Create scoped local commits from an approved diff. Use when the developer asks to commit or checkpoint work. Does not push or open a PR.
---

# commit

Create local commits. Do not change the implementation.

## Before you commit

1. Run `git status` and `git diff` (staged and unstaged). Read `git log --oneline main..HEAD`.
2. Find changes that are not part of this work. Do not stage them. Tell the developer about them.
3. Run the tests, lint and type checks for the changed files. If a check fails, stop and report it. Do not commit.
4. If the diff has more than one independent change, propose one commit for each change. Wait for approval.

## Commit

For each commit:

1. Stage explicit paths only: `git add <path>...`. Do not use `git add -A` or `git add .`.
2. Read `git diff --staged --stat` and `git diff --staged`.
3. Write the message. Follow the Message format section.
4. Run `git commit`. Do not use `--no-verify`.

## Message format

```
<type>(<scope>): <summary>

<Why this change is necessary. One to three lines.>
```

- type: `feat`, `fix`, `refactor`, `test`, `docs` or `chore`.
- scope: the area of the code, for example `companies`, `filings` or `sec-client`.
- summary: imperative mood, lowercase, no period, 72 characters maximum.
- body: explain why, not what. The diff shows what. Omit the body if the summary is sufficient.

Examples:

- `feat(filings): add date range filter`
- `fix(sec-client): retry on 429 with backoff`
- `test(filings): add fixture with empty reportDate`

## After you commit

Report the files in each commit, the short hash, and the changes that stay in the working tree.

## Never

- Push, or rewrite history (amend, rebase, reset), unless the developer asks.
- Commit secrets: `.env`, or a User-Agent with a real email. Commit `.env.example` instead.
- Commit unrelated files.
