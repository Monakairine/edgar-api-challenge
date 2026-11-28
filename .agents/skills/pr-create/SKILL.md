---
name: pr-create
description: Create or update a GitHub PR for the current branch. Use for requests to create, open or update a PR, and for `gh pr create` or `gh pr edit`.
---

# pr-create

Write the PR description to aim the reviewer's attention. The diff shows what changed.
The description gives the summary, the reason and the part to check carefully. It does not narrate the diff.

Scale the description to the change. A small PR can be one sentence.

## Title

Use the Conventional Commits format: `<type>(<scope>): <title>`.

- `feat(filings): add date range filter`
- `fix(companies): accept lowercase tickers`
- `docs(readme): add run instructions`

## Before you write

1. Read the full diff against the merge base: `git diff main...HEAD`.
2. Use the diff as the source of truth. Commit messages and branch names can be wrong or incomplete.

## Description

Use this structure. Only the Summary is required. Add the other sections only when they add information.

```
## Summary
<One plain sentence: what this PR does and why.>

## Why
<The motivation. Skip it if the summary makes it obvious.>

## Review focus
<One line: the part to check most carefully, and why.>

## Test plan
<See the Test plan rules.>
```

Rules:

- Write the summary so that a reviewer can repeat it without the diff. Do not put jargon or implementation detail in it.
- In Review focus, name the risky part. This is usually a change to existing behaviour, not the new code.
- If the PR depends on another PR, say which one and which branch to diff against.

Do not include:

- a walkthrough file by file or commit by commit;
- mechanical changes (renames, moved files, version bumps), unless there is a non-obvious reason;
- a list of the docs you read.

## Test plan

Skip it when there is nothing to verify (docs, comments, config only).

- Unit tests: one line on what the new tests cover. Do not say that the suite passes. Do not list test names.
- Endpoint changes: give the request (method and path) and the result. Put a long response in a `<details>` block.
- Each item must map to a test in the diff or to a manual step that someone can repeat.
- If you added no automated tests, write: "No automated tests added. Manual verification: …"

## Writing style

Use short sentences, one idea per sentence, active voice, and the same term for the same thing.
