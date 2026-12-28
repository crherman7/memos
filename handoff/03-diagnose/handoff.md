# diagnose handoff
Status: passed: cause fixed and committed (1c033457b); reproduction green

## Summary
diagnose passed; committed 1c033457b on the current branch (not pushed). Cause: UpsertMemoReaction stored reactionType unvalidated, while the export validator rejects an empty one (core/memoexport/validate.go:192), failing the whole export. Fix: (1) the handler rejects blank (strings.TrimSpace) and over-256-character types with InvalidArgument, covering Connect, REST and MCP; (2) export skips already-stored "" reactions with a warning, leaving rows in place; (3) Unreleased amendment in docs/design/memos-export-format.md; 3 new tests. Live repro red on base (export 500, exit 1), green on fix (400s, export 200, exit 0). go test ./..., go test -race ./server/... ./core/..., go vet ./..., go fix -diff ./server/... all pass; golangci-lint not installed; MySQL/PostgreSQL not exercised. Triage's repro.sh could never exit 0 (status variable set in a pipeline subshell); a corrected copy is in 03-diagnose/repro.sh. Two defaults no source mandates, for the human reviewer: the export skip and the 256 cap.

## Intent
Refuse an empty reaction type with a 4xx so that one reaction can no longer make a user's whole memo export fail, and, in the issue's words, keep "the export ... working", including on instances that already stored such a row.

## Decisions
| decision | source | how to reverse | cost to reverse |
|---|---|---|---|
| Export skips stored reactions with type exactly "" and logs a warning (grill default) | 02-grill: "skip stored reactions whose type is exactly \"\" with slog.Warn"; precedent: invalid location omitted in the same function | delete the skip, its test and the amendment | low |
| Cap 256 runes, as constant `maxReactionTypeLength` (grill default) | 02-grill: "over 256 characters (runes; matches MySQL VARCHAR(256))" | remove the check or change the constant | low |
| Blank = strings.TrimSpace; accepted values stored as sent; no allowlist | 02-grill brief; issue "empty or whitespace-only" | change the predicate | low |
| Check inline in the handler, beside the nil-reaction check | 02-grill decision | move to core/reaction | low |
| Error messages "reaction type is required" / "reaction type must be at most 256 characters" | sibling "reaction is required" | edit strings | low |
| Deviation from triage: used a corrected copy of repro.sh | 01-triage/repro.sh sets `code` inside `react`, which runs in a pipeline subshell, so `E=$code` is empty and it always exits 1; triage's "0 once an empty type returns 400" is wrong | use the original | low |

## Constraints
- No .proto, migration, generated or web change; no stored row is modified or deleted.
- core/memoexport/validate.go and memo.schema.json unchanged: readers stay strict.
- Export skips only ""; whitespace-only stored rows are still exported.

## Files
Modified (commit 1c033457b):
- server/api/reaction_service.go:20-21 constant; :72-78 checks
- server/api/user_service_memo_export.go:210-215 skip
- server/api/test/reaction_service_test.go TestUpsertMemoReactionRejectsBlankType, TestUpsertMemoReactionLimitsTypeLength
- server/api/test/memo_export_test.go TestWriteMemoExportWithStoredEmptyReactionType
- docs/design/memos-export-format.md amendment "2026-12-28 (Unreleased): reactions with an empty type"
Read: core/memoexport/validate.go:180-200.

## Evidence
All logs are in this directory.
- Base, original 01-triage script: export 500, exit 1 (first run; its log file was then overwritten by the corrected script's base run).
- Base, corrected repro.sh: repro-red.log, exit 1. Fix: repro-green.log, exit 0.
- `go test ./server/api/test/ -run TestUpsertMemoReaction` before fix: FAIL, expected InvalidArgument got OK for "" (loop-red.log).
- Length test before the cap: FAIL (got OK). Stored-row export test before the skip: FAIL at validate.go:193.
- After: targeted tests PASS (loop-green.log).
- `go test ./...` exit 0 (full-suite.log). `go test -race ./server/... ./core/...` exit 0. `go vet ./...` exit 0. `go fix -diff ./server/...` exit 0. `git diff --check` clean.
- Not run: golangci-lint (not installed).

## Open questions
- UNVERIFIED: MySQL/PostgreSQL behaviour (no TestContainers).
- UNVERIFIED: the code comment's "Older releases stored empty types" is inferred from the base accepting them; release tags were not checked.

## Failed attempts
- Running the original repro.sh against the fix: every response was correct but exit=1, because of the subshell bug above. No fix hypotheses were ruled out; the triage cause was confirmed by the red tests on the first attempt.

## Next stage must
Verify commit 1c033457b against AC-1..AC-7 of 02-grill, using 03-diagnose/repro.sh (not the 01-triage one) on a fresh server. The PR should lead with the export skip and the 256 cap.

## Stage output
Loop command: `go test ./server/api/test/ -run 'TestUpsertMemoReaction|TestWriteMemoExportWithStoredEmptyReactionType' -count=1` (live: `B=http://127.0.0.1:8081 bash 03-diagnose/repro.sh` against a fresh server).
- Red on base: loop-red.log (tests), repro-red.log (live).
- Green after fix: loop-green.log, repro-green.log.

Root cause: server/api/reaction_service.go (UpsertMemoReaction, base lines 84-89) passed `request.Reaction.ReactionType` to the store unchecked; core/memoexport/validate.go:191-194 rejects an empty type, so server/api/user_service_memo_export.go's record write failed the export.

Committed change: 1c033457b "fix(api): reject blank and over-long reaction types", 5 files, +130. Not pushed.
