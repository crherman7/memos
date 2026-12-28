# verify handoff
Status: passed: all seven acceptance criteria met on 1c033457b; no defects

## Summary
verify passed: commit 1c033457b meets AC-1..AC-7; no defects. go test ./... (exit 0), go test -race ./server/... ./core/..., go vet, go fix -diff, gofmt and diff --check are all clean. The 3 new tests fail on base ee752457a and pass on the candidate. Live upgrade probe (SQLite): base binary stores an empty reaction by another user and export returns 500; the candidate on the same data returns 200, omits only that reaction, keeps 👍 and leaves the row. Empty, omitted, spaces, 257 and 100,000 characters are refused (REST 400, Connect invalid_argument, MCP tool error); 256 multi-byte characters and flag emoji are accepted. Not verified: golangci-lint (not installed), MySQL/PostgreSQL. Note, not a defect against the brief: NUL-only and zero-width-space types are still accepted and export fine on SQLite (PostgreSQL would probably reject NUL; UNVERIFIED). For the human reviewer: the export skip and the 256 cap are defaults no source mandates.

## Intent
Independently confirm that an empty reaction type is refused with a 4xx and can no longer break a user's memo export, including where such a row is already stored.

## Decisions
| decision | source | how to reverse | cost to reverse |
|---|---|---|---|
| Verdict passed | criteria table below | rerun probe.sh | low |
| Judged against 02-grill: "AC-1: upsert with an empty or omitted `reactionType` returns InvalidArgument (REST 400) and stores nothing." through AC-7 | 02-grill handoff | n/a | low |
| NUL-only and zero-width types are a note, not a finding | 02-grill: "Blank = `strings.TrimSpace(x) == \"\"`"; both export successfully here | add a check in the handler | low |
| Added an upgrade probe (base binary seeds, candidate reads the same data) | exercises AC-6 without a store-level test double | n/a | low |

Used 03-diagnose/repro.sh: "a corrected copy is in 03-diagnose/repro.sh".

## Constraints
No source, test or criteria edits. The base worktree /tmp/base was temporary and removed; the new tests were copied only into it.

## Files
Read: server/api/reaction_service.go:72-78; server/api/user_service_memo_export.go:210-215; core/memoexport/validate.go:191-195; docs/design/memos-export-format.md:372-379; server/api/test/{reaction_service_test.go,memo_export_test.go} (diff). Modified: none.

## Evidence
All logs are in this directory.
| command | exit | result |
|---|---|---|
| `go test ./...` | 0 | 51 packages ok, 0 FAIL (full-suite.log) |
| `go test -count=1 -race ./server/... ./core/...` | 0 | 18 packages ok, 0 FAIL (race.log) |
| `go vet ./...` | 0 | clean (vet.log) |
| `go fix -diff ./...` | 0 | no diff (gofix.log) |
| `git diff --check ee752457a 1c033457b` | 0 | clean (diffcheck.log) |
| `gofmt -l server` | 0 | no files (gofmt.log) |
| `go test ./server/api/test/ -run 'TestUpsertMemoReaction\|TestWriteMemoExportWithStoredEmptyReactionType'` on base with the new tests | 1 | the 3 new tests FAIL, as expected (tests-on-base.log) |
| `bash probe.sh <this dir>` | - | probe.log, server-base.log, server-cand.log |
| `B=http://127.0.0.1:8182 bash ../03-diagnose/repro.sh`, fresh server | 0 | repro.log |

`git status --short` after all runs: clean. golangci-lint: not installed, not run.

## Open questions
- UNVERIFIED: MySQL/PostgreSQL behaviour (no TestContainers).
- UNVERIFIED: PostgreSQL likely rejects a NUL character in text, which would surface as a 500 on the reaction call. This path is unchanged by the candidate.

## Failed attempts
First probe run had two script errors (export body written to the wrong file; MCP arguments lacked `body`). Both fixed and the whole probe rerun; probe.log is the second run.

## Next stage must
Carry the two unmandated defaults (export skip, 256 cap) to the top of the draft PR, and state that golangci-lint and MySQL/PostgreSQL were not run.

## Stage output
**Verdict: passed.** Candidate 1c033457b4e2da05d4a0eb2b841f630340e33e6e, base ee752457a.

| AC | result | probe | expected / observed |
|---|---|---|---|
| 1 empty or omitted refused, nothing stored | pass | probe.sh, new test | 400 / 400 "reaction type is required"; no new row. Connect invalid_argument, MCP isError "400 Bad Request", unauthenticated 401 |
| 2 whitespace-only refused | pass | probe.sh, new test | 400 / 400 |
| 3 257 refused, 256 multi-byte accepted | pass | probe.sh (é x 256/257/100000) | 400, 200 / same |
| 4 emoji and short text stored unchanged | pass | TestUpsertMemoReactionLimitsTypeLength; flag live | accepted unchanged / same |
| 5 export succeeds after refused call | pass | probe.sh, repro.sh | 200 / 200 |
| 6 stored empty row (another user's) omitted, row kept | pass | upgrade probe | base export 500; candidate 200, record has 👍 only, listing still shows "" and 👍, WARN logged |
| 7 amendment present | pass | git diff | dated "2026-12-28 (Unreleased)", appended; frozen body untouched |

Defects: none.
