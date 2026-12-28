# verify handoff
Status: passed: 32dbffcb2 does what the issue asks on SQLite; no defects found; MySQL/MariaDB/PostgreSQL behaviour not run.

## Summary
PASSED, no defects. Candidate 32dbffcb2 (base 9ca67de). Typed 15 memos into the real editor and searched through the UI: the candidate found all 15; base missed 6, including `[urgent]` and `[ABC-12]`. API probes confirm contains/startsWith/endsWith on shown text, literal `%`/`_`, negation, and unchanged raw-source matches. Memos written by the base build are found by the candidate with no edit. `go test ./...`, `go vet`, `go fix -diff` (filter, store), race tests, `tsc` and vitest (2388 tests) pass. The new behaviour test fails on base and passes on the candidate. `matches()`, `size()` and attachment SQL are identical to base. NOT verified: MySQL, MariaDB, PostgreSQL (no server; SQL read by hand only) and golangci-lint (not installed). For the reviewer: a non-matching search is about 2.2x slower on SQLite (20k memos of about 1 KB: 0.24s to 0.53s for one term, 0.65s to 1.54s for three); negated filters now also exclude escaped memos.

## Intent
Independently check that searching for text a memo shows finds it, including memos already stored with editor escapes, without regressing the behaviour the brief names.

## Decisions
| decision | source | how to reverse | cost |
| --- | --- | --- | --- |
| Verdict passed | Table in Stage output | Re-run verify | low |
| Search slowdown is reported for review, not filed as a defect | The issue sets no performance requirement; grill: "Cost of the REPLACE chain on large instances" was left open | Send to repair with a backslash guard | low |
| MySQL/PostgreSQL not run does not fail the stage | factory-conventions: the sandbox has no TestContainers | Run store tests with Docker | low |
| Base built from `git archive 9ca67de` in /tmp/base, not `git worktree add` | Avoids writing to shared git metadata | n/a | low |

Relied on grill: "for memo `content` only, `contains`/`startsWith`/`endsWith` match the raw Markdown OR the content with CommonMark backslash escapes removed". On diagnose: "33 REPLACE calls per non-matching row" (confirmed from the rendered SQL: 33 calls, 68 arguments).

## Constraints
None beyond those of earlier stages.

## Files
Repository unchanged (`git status --short` empty). Read: filter/render.go (`renderTextMatch`, `unescapeMarkdown`), filter/schema.go (`Field.Markdown`), store/db/sqlite/functions.go, the new tests, web/src/components/PagedMemoList/PagedMemoList.tsx:340-355 (search words only, no client-side content filtering there).

## Evidence
All logs are in this directory.
| command | result |
| --- | --- |
| `go vet ./...` | exit 0 (vet.log) |
| `go test -count=1 ./...` | exit 0, no FAIL (full.log) |
| `go test -race -count=1 ./filter/... ./markdown/... ./provider/... ./store/db/sqlite/ ./server/... ./core/... ./internal/...` | exit 0, 44 ok packages (race.log) |
| `go fix -diff ./filter/... ./store/...`; `gofmt -l filter store`; `git diff --check 9ca67de HEAD` | clean (gofix.log) |
| `cd web && pnpm exec tsc --noEmit --skipLibCheck` | exit 0 (tsc.log) |
| `cd web && pnpm exec vitest run` | exit 0, 2388 passed (vitest.log) |
| `DRIVER=sqlite go test ./store/test/ -run TestMemoFilterContentMatchesEscapedText` | base: exit 1 (red-on-base.log); candidate: ok |
| `node drive.js <ui-url> cand|base <out>` | browser-cand.log, browser-base.log, cand-results.json, base-results.json, after-search.png, before-search.png |
| `python3 -I api.py` | api.log |
| `python3 -I perf.py` (20k rows inserted by SQL, median of 5) | perf.log |
| Rendered SQL, base against candidate | sql-base.log, sql-candsrc.log |
| Candidate binary over the base build's data directory | upgrade.log |
| golangci-lint | not run (not installed) |

## Open questions
- UNVERIFIED: MySQL, MariaDB and PostgreSQL execution, including case folding through REPLACE and PostgreSQL parameter typing. The SQL text looks right by hand: placeholders are sequential, argument order matches, and the REPLACE order (`\\` set aside first, restored last) is correct.
- UNVERIFIED (reasoned, not run): the 8 KiB filter limit (filter/engine.go:27) keeps the 68 arguments per term well under the 65535 parameter limit.
- Not covered by design (grill row 3): formatting markers and `&#N;` entities match as source only. UI search for `bold word` finds `**bold** word` only because the UI searches each word separately.

## Failed attempts
- Browser script: `playwright` did not resolve from /tmp; web's playwright 1.65.1 had no matching Chromium; /opt/playwright worked.
- The first candidate browser run was blocked by a first-run dialog that appeared late; added a wait and reran on a fresh data directory. The base run was unaffected.

## Next stage must
1. In the PR, state the semantics change (API, saved views, MCP, link search; negation), the SQLite slowdown, and that MySQL/MariaDB/PostgreSQL were not run.
2. Run `go test ./store/...` with Docker before merge where possible.

## Stage output
**Verdict: passed.**

| criterion | result | probe | observed |
| --- | --- | --- | --- |
| Issue: shown text is found | pass | browser, 15 typed memos | candidate 15/15; base 9/15 (missed `[urgent]`, `[ABC-12]`, `C:\new\[dir]`, the shrug, `not a list [x]`, `heading [draft]`); `[urgent]` highlighted |
| AC-1 `[urgent]`, `urgent]`, `dentist […`, case | pass | api.py | 1 hit each (base 0) |
| AC-2 `[ABC-12]`, `x <div>`, `about ~5`, `*` | pass | api.py, browser | found (base 0 for the exact phrases) |
| AC-3 escaped backslash pairing | pass | store test, `TestMarkdownUnescapeReplaceChain`, `TestUnescapeMarkdown` | pass |
| AC-4 earlier matches still match | pass | api.py, browser | `urgent`, `\[urgent\]`, code backslashes found |
| AC-5 `%`, `_`, `\` literal | pass | api.py, store test | `[%]`, `[_rgent]` return 0 |
| AC-6 startsWith/endsWith | pass | api.py, store test | `call the dentist [` 1 (base 0) |
| AC-7 negation | pass | api.py | `!content.contains("[urgent]")` 14 of 15 (base 15) |
| AC-8 existing memos | pass | upgrade.log | base-written memos found |
| AC-9 matches/size/attachments unchanged | pass | SQL diff | 12 statements identical |
| AC-10 three dialects | SQLite pass; MySQL/MariaDB/PostgreSQL not verified | SQL dump, filter tests | SQL equivalent by reading |

Also checked: an anonymous request still gets 401 on this private instance.

**Defects:** none.
