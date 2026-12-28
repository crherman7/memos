# diagnose handoff
Status: passed: fix committed as 32dbffcb2; reproduction red on base, green after; MySQL/PostgreSQL not run.

## Summary
Fixed and committed (32dbffcb2). Cause: the editor stores `[urgent]` as `\[urgent\]`, and `content.contains` ran LIKE on that raw Markdown. Now `contains`/`startsWith`/`endsWith` on memo `content` match the source OR the source with CommonMark backslash escapes removed (SQLite: Go function; MySQL/PostgreSQL: nested REPLACE). No proto, schema, web or dependency change. Red on base (`[urgent]` returned nothing), green after. `go test ./...`, `go vet ./...`, `go fix -diff` (filter, store) and race tests (filter, markdown, sqlite) pass. Browser check of the reporter's steps: base shows "No matching memos", fix finds the memo and highlights `[urgent]`. NOT run: MySQL, MariaDB, PostgreSQL (no server here; their SQL is asserted as text and the REPLACE logic executed on SQLite only), golangci-lint (not installed). For review: a negated match now also excludes escaped memos; five existing exact-argument assertions changed because the pattern is bound twice; on MySQL/PostgreSQL each content term now binds 68 arguments and runs 33 REPLACE calls per non-matching row.

## Intent
Searching for text a memo shows finds the memo, including memos already stored with editor escapes, without rewriting stored content.

## Decisions
Relied on grill: "for memo `content` only, `contains`/`startsWith`/`endsWith` match the raw Markdown OR the content with CommonMark backslash escapes removed"; "SQL asserted for all; behaviour run on SQLite only here". On triage: "It fails whenever the query spans a stored backslash".

| decision | source | how to reverse | cost |
| --- | --- | --- | --- |
| Implement grill rows 1-9 as written (query time, raw OR unescaped, three modes, content only, matches()/size() raw) | 02-grill decision log | Revert 32dbffcb2; nothing stored | low |
| Schema flag `Field.Markdown` gates the behaviour | filter/schema.go; renderTextMatch is shared with attachment fields | Remove the flag | low |
| MySQL and PostgreSQL share one REPLACE chain; `regexp_replace` for PostgreSQL rejected (second code path) | grill row 8 allows either | Branch in unescapeMarkdown | low |
| Backslashes and punctuation are bound arguments; `CHAR()` literals rejected (MySQL `CHAR()` returns a binary string, which I expect would affect case folding; UNVERIFIED) | filter/render.go:603-606 convention; answers/q6.md | Swap the helper | low |
| `\\` is set aside as U+0001. Content holding a literal U+0001 would read it as `\` in the unescaped operand only, on MySQL/PostgreSQL | grill row 8 | Choose another placeholder | low |
| No "content holds a backslash" guard on the REPLACE operand (grill: optional). The Go function returns early without one | simplicity; cost unmeasured | Add `INSTR`/`strpos` condition | low |

## Constraints
- `addArg` must be called in placeholder text order (the `replace` closure in unescapeMarkdown).
- `filter/` only names `memos_markdown_unescape`; the function lives in store/db/sqlite and is registered in NewDB.
- The unescape set is ASCII punctuation; the Go function (`isASCIIPunct`) and `markdownEscapable` plus `\` must stay equal.
- Stored content is never rewritten.

## Files
- filter/render.go `renderTextMatch` (~579), `markdownEscapable`, `unescapeMarkdown` (below it)
- filter/schema.go `Field.Markdown`, set on memo `content`
- store/db/sqlite/functions.go `ensureMarkdownUnescapeRegistered`, `unescapeMarkdown`, `isASCIIPunct`
- store/db/sqlite/sqlite.go registration in NewDB
- filter/README.md "Markdown Escapes" bullet
- filter/engine_test.go, store/db/sqlite/functions_test.go, store/test/memo_filter_escape_test.go (new)

## Evidence
- Loop: `DRIVER=sqlite go test ./store/test/ -run 'TestMemoFilterContentMatchesEscapedText$' -count=1`
  - before fix: exit 1, `content.contains("[urgent]")` returned nothing: red.log
  - after: exit 0: green.log
- `DRIVER=sqlite go test ./store/test/ -count=1`: exit 0 (store-sqlite.log)
- `go test ./...`: exit 0 (full.log). Docker-backed drivers are skipped or not run.
- `go test -race -count=1 ./filter/... ./markdown/... ./store/db/sqlite/`: pass (race.log). `./provider/...` not race-tested (untouched).
- `go vet ./...` exit 0; `go fix -diff ./filter/... ./store/...` exit 0; `gofmt -l filter store` empty after formatting.
- Browser (browser-drive.js; before = base worktree backend, after = candidate; same web code): before-search.png "No matching memos"; after-search.png memo found, `[urgent]` highlighted (browser-after.log `memo-search-match`).
- stored-content.log: both instances stored `Call the dentist \[urgent\] before Friday\n`, so the editor escaping is confirmed in a real browser.

## Open questions
- UNVERIFIED: MySQL, MariaDB, PostgreSQL behaviour, including collation/case folding through REPLACE with bound arguments, and PostgreSQL parameter typing.
- UNVERIFIED: query cost on large instances. Search sends one term per word, so arguments grow by 68 per word on MySQL/PostgreSQL.
- golangci-lint not run.
- Adjacent, not changed: formatting markers and `&#N;` entities still only match as source (grill row 3).

## Failed attempts
- Hypotheses ruled out: web client filtering or query splitting as the cause (the stored content and server query reproduce it alone); LIKE escaping of `[` `]` (queries matching the stored form work).
- First red run without DRIVER=sqlite tried all drivers and ended in a panic from Docker-less ones; narrowed the loop.
- My first chain test renumbered placeholders wrongly (same number per pair) and failed; test bug, fixed by relying on SQLite numbering after `?1`.
- engine tests and the Go function unit test were written after the fix, not red-first; only the behaviour test was red first.
- Browser script: first runs failed on module path, a first-run dialog, a wrong Search locator, and stale servers that `pkill` missed; only the final clean run is evidence (screenshots and logs were overwritten by it).

## Next stage must
1. Run `go test ./store/test/...` with Docker (all drivers) where available; it includes the new behaviour test.
2. Review the MySQL/PostgreSQL SQL in filter/render.go.
3. State in the PR the semantics change for API, saved views and MCP, including negation.

## Stage output
- **Loop command:** `DRIVER=sqlite go test ./store/test/ -run 'TestMemoFilterContentMatchesEscapedText$' -count=1`
- **Red on base:** red.log. **Green after fix:** green.log.
- **Root cause:** filter/render.go:579-595 at base 9ca67de (`renderTextMatch`) compared the query only with the raw `memo.content` column, while the editor (@usememos/editor) stores typed punctuation as CommonMark backslash escapes.
- **Committed change:** 32dbffcb2 "fix(filter): match content as shown, not only its Markdown source" (8 files). Not pushed.
