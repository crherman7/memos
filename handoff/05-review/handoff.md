# review handoff
Status: passed: 32dbffcb2 reviewed against 9ca67de; no blocking finding on either axis.

## Summary
PASSED: no blocking findings on either axis (candidate 32dbffcb2, base 9ca67de, 8 files). Standards: 4 non-blocking findings, worst low: MySQL/MariaDB/PostgreSQL behaviour was never run, although AGENTS.md asks for shared SQL to be verified on MySQL and MariaDB; run `go test ./store/...` with Docker (and the MariaDB variant) before merge. Spec: 2 non-blocking findings, worst low: each non-matching content row now does a second LIKE (verify measured about 2.2x slower on SQLite). The issue's cases are met on SQLite, and I agree with every logged decision. Re-run here: filter, store/db/sqlite and store/test MemoFilter tests (SQLite) pass, go vet on filter and store is clean, worktree clean.

## Intent
Independently review the diff for conformance to repo standards and for whether searching text a memo shows now finds it, including already-stored escaped memos.

## Decisions
- Verdict passed: nothing found that a maintainer would need repaired before a draft PR. Rejected: blocking on MySQL/PostgreSQL not run (sandbox limit; factory-conventions says not to count it).
- Relied on verify, not repeated: "`go test ./...`, `go vet`, `go fix -diff` (filter, store), race tests, `tsc` and vitest (2388 tests) pass" and "The new behaviour test fails on base and passes on the candidate" (same SHA).
- Performance reported as low, not blocking: the issue sets no performance requirement.
- No deviation from earlier stages.

## Constraints
None new.

## Files
Read only: the full diff; filter/render.go, filter/README.md, filter/MAINTENANCE.md, markdown/markdown.go:198-260, .golangci.yaml (depguard), web/src/components/PagedMemoList/PagedMemoList.tsx:325-375, web/src/utils/search-match.ts:1-40, goldmark util/util.go:574-593.

## Evidence
| command | result |
| --- | --- |
| `git diff 9ca67de HEAD` | 8 files, +298/-14 |
| `DRIVER=sqlite go test -count=1 ./filter/... ./store/db/sqlite/` | ok |
| `DRIVER=sqlite go test -count=1 ./store/test/ -run MemoFilter` | ok |
| `go vet ./filter/ ./store/...`; `git status --short` | clean |
| golangci-lint | not run (not installed) |

## Open questions
- UNVERIFIED: MySQL, MariaDB, PostgreSQL execution (SQL read by hand only).
- UNVERIFIED: whether the editor ever writes typed text as entity references other than the `\&...;` form.

## Failed attempts
None.

## Next stage must
1. PR text: semantics change (API, saved views, MCP, link search; negation), SQLite slowdown, MySQL/MariaDB/PostgreSQL not run.
2. Before merge: `go test -v ./store/...` with Docker and `DRIVER=mysql MYSQL_VARIANT=mariadb go test -v ./store/test/...`.

## Stage output

### Standards
No hard violation of layering, dialect placement (MAINTENANCE.md), placeholder handling, docs or test placement. All findings are non-blocking.

1. "low | filter/render.go:609 | AGENTS.md says to verify shared SQL changes on MySQL and MariaDB; the new REPLACE chain has only run on SQLite | Run go test -v ./store/... and DRIVER=mysql MYSQL_VARIANT=mariadb go test -v ./store/test/... before merge"
2. "nit | store/db/sqlite/functions.go:80 | Possible Duplicated Code: unescapeMarkdown and isASCIIPunct reimplement goldmark util.UnescapePunctuations/IsPunct (goldmark is already a dependency, same rule) | Call util.UnescapePunctuations and drop the two helpers"
3. "nit | filter/render.go:606 | Possible Duplicated Code: the escapable set is defined here and again as ranges in store/db/sqlite/functions.go:96; only tests keep them equal | Keep one definition (finding 2 removes the second)"
4. "nit | filter/engine_test.go:561 | requireSourceAndShownPattern checks only the first and last argument, so startsWith/endsWith on MySQL/PostgreSQL lost the exact argument-count assertion | Also assert len(args) per dialect (2 for SQLite, 68 otherwise)"

**Standards verdict: no blocking findings.**

### Spec
Issue requirement: "searching for text that the memo shows finds the memo". Met for the reported characters `[ ] < ~` and every other backslash escape, on SQLite, for existing memos, with no edit. I checked the REPLACE order by reading: `\\` is set aside left to right, so any remaining backslash is the last of an odd run and later steps cannot create a new pair. Argument order matches placeholder order in all three modes. No scope creep: no proto, schema, web or dependency change; attachment fields, matches() and size() are unchanged.

1. "low | filter/render.go:598 | Every non-matching content row now runs a second case-folded LIKE even with no backslash (verify: about 2.2x slower on SQLite; 33 REPLACE calls on MySQL/PostgreSQL) | Optionally guard the second operand on the content containing a backslash"
2. "nit | filter/render.go:619 | On MySQL/PostgreSQL a literal U+0001 in content reads as a backslash in the unescaped operand, unlike SQLite | Accept (very unlikely input) or note it in filter/README.md"

**Spec verdict: no blocking findings.**

### Decision log review
| decision | verdict | why |
| --- | --- | --- |
| triage: category bug | agree | shown text was not found |
| triage: ready-for-agent, no spec | agree | narrow behaviour, clear test seam |
| triage: probe instead of browser | agree | later stages ran the browser |
| grill 1: fix at query time | agree | fixes existing memos; a stored field needs a proto change |
| grill 2: all ASCII-punctuation escapes, no entity decoding | agree | matches CommonMark and textValue's escape rule; `\&amp;` is covered |
| grill 3: formatting markers, numeric entities out of scope | agree | the issue is about escapes; worth a follow-up |
| grill 4: raw OR unescaped | agree | keeps code-span backslashes and current hits |
| grill 5: change content.contains itself, no CHANGELOG entry | agree | proto/api/CHANGELOG.md records breaks; state negation in the PR |
| grill 6: startsWith/endsWith follow; matches/size raw | agree | shared path; regex and length are not search text |
| grill 7: attachments unchanged | agree | not Markdown; test covers it |
| grill 8: Go function on SQLite, REPLACE elsewhere | agree | avoids regex engine differences; cost is Spec 1 |
| grill 9: no web change | agree | search words go to the server; highlighting works on rendered text |
| diagnose: implement rows 1-9 | agree | diff matches them |
| diagnose: Field.Markdown flag | agree | renderTextMatch is shared with attachments |
| diagnose: one chain for MySQL and PostgreSQL | agree | one code path |
| diagnose: bound arguments, no CHAR() | agree | independent of NO_BACKSLASH_ESCAPES; binary-string rationale is UNVERIFIED |
| diagnose: U+0001 placeholder | agree | edge only (Spec 2) |
| diagnose: no backslash guard | agree, reservation | acceptable now; cheap to add (Spec 1) |
| verify: verdict passed | agree | evidence covers the issue on SQLite |
| verify: slowdown not a defect | agree | no performance requirement |
| verify: MySQL/PostgreSQL not run does not fail | agree | sandbox limit; run before merge |
| verify: base from git archive | agree | no effect on the result |
