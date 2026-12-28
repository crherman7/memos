# triage handoff
Status: passed: bug reproduced; bug / ready-for-agent; open questions listed for the grill.
## Summary
Bug, ready-for-agent; no spec needed, small to medium (grill must pick the mechanism). Reproduced on 9ca67de: the editor library (@usememos/editor 26.12.2) serializes typed `[urgent]` as `\[urgent\]`, and `content.contains` runs LIKE on that raw Markdown (filter/render.go:579-595), so `content.contains("[urgent]")` returns 0 on SQLite while `urgent` returns 1. It fails whenever the query spans a stored backslash: `[urgent]`, `urgent]`, `dentist [`, `x <div>`, `about ~5`. Queries that start at the escaped character (`[urgent`, `<div>`, `~5 min`) already match. The serializer also escapes `*`, `_x_`, backticks, `&amp;`, `1.`, `#` and `![` the same way. MySQL/PostgreSQL not run (no Docker); they share the render path. Main questions for the grill: query-time fix in `filter/` vs a stored plain-text column (schema change, blocking) vs changing editor output (leaves existing memos broken); which escapes count; keeping raw-Markdown matches (code spans hold literal backslashes); whether startsWith/endsWith, attachments and matches() are in scope. No browser run; the reporter's UI steps were reproduced at serializer plus store level.
## Intent
Establish whether searching for text a memo displays (e.g. `[urgent]`) fails because of editor-inserted backslash escapes, locate the code, and brief the next stage. Expected behaviour (the requirement, from the issue): "searching for text that the memo shows finds the memo."
## Decisions
| decision | source | how to reverse | cost |
| --- | --- | --- | --- |
| Category `bug` | Reproduction below; issue's expected behaviour | Relabel | low |
| State `ready-for-agent`, no spec | Narrow behaviour, clear test seam; at least one route (query-time, in `filter/render.go`) needs no schema, proto or ACL change | Relabel | low |
| Reproduced with serializer probe + store test, no browser run | The triage stage asks for one tight probe; both use the real library and real SQL path | Run the UI steps | low |

Rejected: `ready-for-human` (nothing requires a breaking change unless the grill picks a schema change); `wontfix` (no doc says search is meant to match Markdown source as opposed to shown text; filter/README.md "String Matching" describes LIKE mechanics only).

No prior stage handoffs exist, so nothing is quoted from them.
## Constraints
- Layering: `filter/` may import only `internal/`; it cannot import `markdown/` (AGENTS.md layout table).
- Any SQL change must cover SQLite, MySQL/MariaDB and PostgreSQL (`foldedLike`, filter/render.go:628-642); only SQLite runs here.
- LIKE metacharacter escaping of the query must stay (filter/render.go:657-661; filter/engine_test.go:172, 659).
- Suffix match ignores trailing newlines (filter/render.go:587-592).
- Stored content must not be rewritten as a side effect of search.
- A schema change or migration is a blocking decision (factory gate rule).
## Files
Read only; no repository file is changed (the temporary probe test was removed, `git status` clean).
- filter/render.go:579-662 text match, case folding, LIKE escaping
- filter/parser.go:98-102, 311-340 contains/startsWith/endsWith to TextMatchCondition
- filter/README.md "String Matching" bullet: documented semantics
- store/db/sqlite/functions.go:32 `memos_unicode_lower` (existing pattern for a Go SQL function, SQLite only)
- markdown/markdown.go:200-217 `textValue` decodes escapes/entities for snippets (sibling behaviour)
- core/memopayload/runner.go:15-23 payload version backfill
- web/src/hooks/useMemoFilters.ts:61-62 search to `content.contains`
- web/src/components/AppSidebar/QuickFindDialog.tsx:26 query split on whitespace into one term per word
- web/src/components/MemoEditor/edit/hooks/useLinkMemo.ts:55 link-memo search, same filter
- web/src/utils/search-match.ts:1-14 highlight matches rendered text, "same way" as the server
- proto/api/memo_service.proto:338 public filter examples; server/mcp/README.md:170 MCP uses content.contains
- web/node_modules/@usememos/editor/dist/types/markdown/serialize.d.ts (`serializeMarkdown`), README.md "Syntax tree"
## Evidence
- `node ser.mjs` (copy in this dir; output `serializer-probe.txt`): `[urgent]` to `\[urgent\]`, `[ABC-12]` to `\[ABC-12\]`, `x <div>` to `x \<div>`, `about ~5 min` to `about \~5 min`; `a < b` is unchanged. The probe builds a paragraph with literal text and calls `serializeMarkdown`; its URL row (`https\://`) may be an artifact of bypassing link detection (UNVERIFIED).
- `go test ./store/test/ -run 'TestTriageEscapedSearch$' -v` (exit 0, probe prints counts; output `go-probe.txt`; sources `probe_search_test.go.txt`, `probe_search2_test.go.txt`):
  - 1: `urgent`, `\[urgent\]`, `[urgent`, `<div>`, `~5`, `~5 min`
  - 0: `[urgent]`, `urgent]`, `dentist [`, `x <div>`, `about ~5`
- Red-capable command: see Stage output.
- Existing work: searched code, docs/design, proto/api/CHANGELOG.md and base-commit log subjects for escape/backslash/snippet/search. Matches: fe9c72674 (#6644, escapes decoded in snippets and titles, does not touch search), 43a3feca7 (#6583, CEL string escaping in link-memo filter, different problem). #6643 and #6683 are cited by the reporter and were not looked up. Tracker and web search not done (forbidden by factory-conventions), so duplicates there are UNVERIFIED.
## Open questions
Listed in Stage output. UNVERIFIED: browser reproduction; MySQL/PostgreSQL behaviour; URL escaping.
## Failed attempts
- First store probe piped through `tail` showed only Docker SKIP lines from other tests; rerun to a log file showed the PROBE lines.
- First probe queries `<div>` and `~5` matched (1), so the reporter's "same happens with `<` and `~`" holds only when the query includes text before the escaped character.
## Next stage must
Settle the questions below from sources, starting with Q1, and keep the red cases (and the ones that already pass) as acceptance tests.
## Stage output
> *This was generated by AI during triage.*

**Category:** bug. **State:** ready-for-agent. **Spec needed:** no. **Complexity:** small to medium: one subsystem (`filter/`) if fixed at query time, across three SQL dialects; large and blocking if a stored column is chosen.

**Cause (confirmed):** the rich editor stores punctuation with CommonMark backslash escapes; `content.contains` matches the stored Markdown.

**Reproduction.** UI (reporter's, not rerun): type `Call the dentist [urgent] before Friday`, Save, search `[urgent]`, "No matching memos". Red command: save as `store/test/zz_repro_test.go`, run `go test ./store/test/ -run 'TestReproEscapedSearch$' -v`; it fails today.
```go
package test

import (
	"testing"

	"github.com/stretchr/testify/require"
)

func TestReproEscapedSearch(t *testing.T) {
	tc := NewMemoFilterTestContext(t)
	defer tc.Close()
	tc.CreateMemo(NewMemoBuilder("m-urgent", tc.User.ID).Content("Call the dentist \\[urgent\\] before Friday\n"))
	require.Len(t, tc.ListWithFilter(`content.contains("[urgent]")`), 1)
}
```
(The equivalent probe returned 0; this exact assertion form was not run.)

**Affected code:** filter/render.go:579-595 and 628-662; web/src/hooks/useMemoFilters.ts:61-62 and useLinkMemo.ts:55 (callers, likely unchanged).

**Goal:** searching for text a memo shows finds it, including memos already stored with escapes.

**Acceptance criteria**
1. Stored `Call the dentist \[urgent\] before Friday`: `content.contains` finds it for `[urgent]`, `urgent]`, `dentist [` and `dentist [urgent] before`.
2. Likewise `ticket \[ABC-12\]` for `[ABC-12]`; `x \<div>` for `x <div>`; `about \~5 min` for `about ~5`.
3. Queries that match today still match (`urgent`, `[urgent`, `~5 min`), including literal backslashes shown in code spans or blocks.
4. `%`, `_` and `\` in queries stay literal; case-insensitive matching is unchanged.
5. Existing memos are fixed without editing them.
6. Behaviour is the same on SQLite, MySQL and PostgreSQL.

**Test seams:** filter/engine_test.go (rendered SQL per dialect); store/test/memo_filter_test.go (behaviour, SQLite here).

**Out of scope (proposed):** the editor library's serializer; copy-to-clipboard backslash (#6683); snippets (#6643, fixed); semantic search; word or ranked full-text search.

**Open questions for the grill**
1. Where should the fix live: (a) query-time normalization in `filter/`, (b) a stored plain-text column or payload field, (c) editor stops escaping? Why: decides the whole plan; (b) is a schema change (payload field: proto plus backfill) and blocking, (c) is in an external dependency and misses existing memos. Look: filter/render.go:579-642, filter/schema.go, core/memopayload/runner.go, AGENTS.md database rules.
2. Which transformations count: every CommonMark ASCII-punctuation escape, or only some? Also entity references (`\&amp;` is stored for typed `&amp;`), and formatting markers (`**bold** word` searched as `bold word`)? Why: a backslash rule is a simple SQL expression; full "shown text" matching needs stored text. Look: serializer-probe.txt, markdown/markdown.go:200-217, issue text (names `[`, `]`, `<`, `~`).
3. Should raw-source matches be kept (match raw OR normalized)? Why: replacing only would break searches for literal backslashes in code (`\[0-9\]`) and saved views that search the stored form; OR keeps them but affects how `!content.contains(x)` excludes. Look: filter/render.go negation rendering, web/src/pages/MemoViews.tsx.
4. Is it acceptable to change `content.contains` for every caller (saved views, API, MCP, stats, link-memo search), or only UI search? Why: decides filter semantics versus a new function; a new function touches the public filter surface. Look: proto/api/memo_service.proto:320-340, server/mcp/README.md:170, filter/README.md.
5. Do `startsWith`/`endsWith` follow `contains`? Why: they share `renderTextMatch`. Look: filter/render.go:579-595.
6. Do non-content fields using the same renderer (attachment `filename`, `mime_type`) stay raw? Why: they are not Markdown, so the change should probably be limited to memo content by schema. Look: filter/schema.go (`SupportsContains`).
7. Does `content.matches()` stay on raw Markdown? Why: adds or removes `renderRegex` from the change. Look: filter/render.go renderRegex, filter/README.md "Regex".
