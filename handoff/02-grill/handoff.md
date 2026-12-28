# grill handoff
Status: passed: 9 decisions from 7 grounded answerers, no blocking question; path `diagnose`.

## Summary
Passed, nothing blocks; path `diagnose`. Fix at query time in `filter/` (no proto, schema, web or editor change): for memo `content` only, `contains`/`startsWith`/`endsWith` match the raw Markdown OR the content with CommonMark backslash escapes removed (a `\` before any ASCII punctuation is dropped, `\\` becomes one `\`, paired left to right). The raw match stays, so code spans, source-style queries and today's hits still work; `!content.contains(x)` therefore also excludes escaped memos. SQLite: a Go scalar function registered beside `memos_unicode_lower`. MySQL/MariaDB and PostgreSQL: nested REPLACE (or an equivalent with identical results) using bound or CHAR()/chr() backslashes; these cannot be run here (UNVERIFIED). `matches()`, `size()`, attachment `filename`/`mime_type` and formatting markers (`**bold** word` as `bold word`) are unchanged. The stored plain-text payload field was rejected because it needs a proto change, which the gate rule makes blocking. Counts: 7 asked; 9 logged rows: 2 changed-plan, 2 confirmed, 5 unknown-reversible, 0 unknown-irreversible.

## Intent
Make searching for text a memo shows find it (issue: "searching for text that the memo shows finds the memo"), including memos already stored with editor escapes, and settle from sources every question that changes the code.

## Decisions
See the decision log in Stage output. Deviations from triage:
- Triage AC2/issue list only `[ ] < ~`; widened to every ASCII-punctuation escape, because the serializer escapes many more (answers/q2.md) and `markdown/markdown.go:198-216` already defines shown text that way.
- Triage said "no doc says search is meant to match Markdown source": confirmed, and no doc says the opposite either (answers/q4.md).
- answers/q1.md inferred option (b), a payload field. Rejected: factory-conventions: "if a change truly needs a proto change, that is a blocking decision"; buf is not installed; option (a) meets the requirement without it ("prefer the existing convention with the smallest change").

Lines relied on from triage: "It fails whenever the query spans a stored backslash"; "Queries that start at the escaped character (`[urgent`, `<div>`, `~5 min`) already match."

## Constraints
- `filter/` imports only `internal/`; the SQLite function lives in `store/db/sqlite/` and `filter/` only names it (as with `memos_unicode_lower`, filter/render.go:635).
- Dialect logic stays in filter/render.go (filter/MAINTENANCE.md). MariaDB stays on the MySQL dialect, no version detection (docs/design/mariadb-compatibility-testing.md:18-20).
- No SQL literal may depend on NO_BACKSLASH_ESCAPES (filter/render.go:603-606).
- `renderTextMatch` is shared with attachment fields (filter/schema.go:409-422): gate the new behaviour on a memo-content schema property.
- LIKE metacharacter escaping of the query, per-dialect case folding and endsWith newline trimming stay (filter/render.go:579-662).
- `?` dialects need the pattern bound once per placeholder.
- Stored content is never rewritten. No proto, migration, web or dependency change.

## Files
Read only; repository unchanged (`git status` clean).
- filter/render.go:579-662 text match, folding, escaping
- filter/schema.go:117-123, 409-422 content and attachment fields
- filter/README.md:89-93 String Matching (needs an update)
- filter/engine_test.go:559-585 per-dialect SQL assertions
- store/db/sqlite/functions.go:25-48, sqlite.go:30-36 function registration
- store/test/memo_filter_test.go:250-300 startsWith/endsWith behaviour
- markdown/markdown.go:198-260 shown text of text nodes and code spans
- proto/api/CHANGELOG.md:1-7 what gets an entry
- docs/design/memo-semantic-search.md:3 "Status: Proposed"

## Evidence
- Seven read-only Explore subagents, full reports in answers/q1.md to q7.md (extracted from their transcripts). They ran no tests.
- `git rev-parse HEAD` = 9ca67de7f; `git status --short` empty.
- No tests run in this stage; reproduction is triage's (01-triage/go-probe.txt).
- Line citations from answerers were spot-checked only for filter/render.go, filter/README.md, markdown/markdown.go and store/test/memo_filter_test.go; the rest are unchecked.

## Open questions
None blocking. UNVERIFIED:
- MySQL, MariaDB and PostgreSQL SQL (no Docker here), including whether CHAR(92) inside REPLACE keeps the column's collation and case folding.
- That `[urgent]` is highlighted in the rendered result (web highlighting matches per DOM text node, web/src/components/MemoEditor/view/useSearchMatchHighlight.ts:38-45).
- Cost of the REPLACE chain on large instances (search already scans with LIKE).
- Browser reproduction.

## Failed attempts
None.

## Next stage must
1. Write the failing test first (triage's Stage output has one), then implement the Stage output below.
2. Run `go test ./filter/... ./store/...` and `go vet ./...`, full `go test ./...` once; report MySQL/PostgreSQL as not run.
3. Review the MySQL/PostgreSQL SQL text by hand and assert it in filter/engine_test.go.
4. In the browser check, confirm the memo is found for `[urgent]` and note whether the highlight covers it (no web change expected).
5. State in the PR the semantics change for API/saved views/MCP, including negation.

## Stage output

### Decision log
| # | question | outcome | answer or default | source | how to reverse | cost |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Where does the fix live? | unknown-reversible | Query time, `filter/`. Rejected: payload field/column (proto or schema change: blocking), editor change (external package, misses existing memos) | answers/q1.md; factory-conventions gate rule; web/package.json:32 | Revert the renderer branch; nothing stored | low |
| 2 | Which differences count? | changed-plan | All CommonMark backslash escapes before ASCII punctuation; `\\` shows one `\`; backslash before anything else stays. Typed `&amp;` (stored `\&amp;`) is covered by this; entities are not decoded | markdown/markdown.go:198-216; markdown/markdown_test.go:227-266; answers/q2.md | Change the character set in the SQL/Go function | low |
| 3 | Formatting markers and numeric entities (`&#N;`)? | unknown-reversible | Out of scope: the issue's title, examples and cause are escapes | answers/q2.md ("unknown") | Add later, e.g. with a stored plain-text field | medium |
| 4 | Keep raw matches? | unknown-reversible | Yes: raw OR unescaped. Keeps code-span backslashes, source queries and current hits. Accepted: `[0-9]` also finds code holding `\[0-9\]`; negation excludes on either form | filter/README.md:89-91; filter/render.go:164-173; answers/q3.md | Drop the raw operand | low |
| 5 | Every caller, or UI only? | unknown-reversible | Change `content.contains` itself (UI, saved views, API, MCP, link search, stats, semantic-search filter). No new function, no UI-only path. No CHANGELOG entry: a widening bug fix, not a schema/route break | answers/q4.md (contract undocumented); proto/api/CHANGELOG.md:3-5 | Revert; or add a CHANGELOG line if a reviewer counts negation as a behaviour break | low |
| 6 | startsWith/endsWith too? matches(), size()? | unknown-reversible | startsWith/endsWith follow contains (shared path, documented together, "consistent with contains()"); raw OR keeps the endsWith("```") test. matches() and size() stay on raw: regex and length are not the issue's search | filter/render.go:579-595; store/test/memo_filter_test.go:256,300; answers/q5.md | Gate by TextMatchMode, or extend to regex | low |
| 7 | Attachment filename/mime_type? | confirmed | Unchanged; not Markdown | proto/api/attachment_service.proto:94-99; answers/q5.md | n/a | low |
| 8 | SQL mechanism per dialect? | changed-plan | SQLite: Go scalar function (left-to-right unescape). MySQL/MariaDB: nested REPLACE, avoiding ICU/PCRE regex differences: first `\\` to a placeholder that cannot occur in text (e.g. CHAR(1)), then each `\X` to `X`, then placeholder to `\`. PostgreSQL: same chain, or `regexp_replace` if results are identical | store/db/sqlite/functions.go:30-47; filter/render.go:603-606; answers/q6.md | Swap the helper's SQL | low |
| 9 | Web changes needed? | confirmed | None: Quick Find, filters and link search send words to the server; no client-side content filtering | QuickFindDialog.tsx:26; useMemoFilters.ts:61-64; answers/q7.md | n/a | low |

Counts: 7 questions asked (one answerer each, one round; rows 3 and 7 came out of the Q2 and Q5 answers) giving 9 rows: changed-plan 2, confirmed 2, unknown-reversible 5, unknown-irreversible 0.

### Updated brief
Bug. Cause: the editor stores punctuation with CommonMark backslash escapes and `content.contains` matches the stored Markdown.
Change:
- filter/schema.go: mark memo `content` as Markdown (attachment fields not marked).
- filter/render.go `renderTextMatch`: for marked fields, render `(<raw folded LIKE> OR <unescaped folded LIKE>)` for all three modes, with endsWith newline trimming on both; the query is not unescaped. Optionally guard the second operand on the content containing a backslash.
- store/db/sqlite/functions.go + sqlite.go: register a deterministic-behaviour unescape function (name e.g. `memos_markdown_unescape`), NULL-safe.
- filter/README.md "String Matching": document it.
- Tests: filter/engine_test.go (SQL per dialect; attachment fields unaffected), store/test/memo_filter_test.go (behaviour), a unit test for the SQLite function in store/db/sqlite/functions_test.go.

Acceptance criteria:
- AC-1: stored `Call the dentist \[urgent\] before Friday` is found by `content.contains` for `[urgent]`, `urgent]`, `dentist [`, `dentist [urgent] before`, case-insensitively.
- AC-2: likewise `ticket \[ABC-12\]` for `[ABC-12]`; `x \<div>` for `x <div>`; `about \~5 min` for `about ~5`; and another punctuation escape such as `\*x\*` for `*x*`.
- AC-3: stored `a \\[b` (shows `a \[b`) is found by `a \[b` and the pairing is left to right; a backslash before a letter or digit is kept.
- AC-4: queries matching today still match (`urgent`, `[urgent`, `~5 min`, `\[urgent\]`), including literal backslashes in code spans/blocks.
- AC-5: `%`, `_`, `\` in queries stay literal.
- AC-6: `startsWith` and `endsWith` match shown text the same way; existing endsWith tests pass unchanged.
- AC-7: `!content.contains("[urgent]")` excludes the escaped memo.
- AC-8: existing memos are fixed without edits, backfill or migration.
- AC-9: `matches()`, `size(content)` and attachment `filename`/`mime_type` SQL are unchanged.
- AC-10: SQLite, MySQL/MariaDB and PostgreSQL render equivalent logic (SQL asserted for all; behaviour run on SQLite only here).

Out of scope: editor serializer, copy backslash (#6683), formatting markers, numeric entities, hard line breaks, semantic or ranked search, web changes.

### Path
`diagnose`: a bug with a recorded, red-capable reproduction (01-triage). Behaviour decisions are written above, so no separate spec is needed.
