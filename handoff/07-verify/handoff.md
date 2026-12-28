# verify handoff
Status: passed: 9f0b618c8 meets AC-1..AC-7 and the changelog finding is fixed; no defects

## Summary
verify passed: candidate 9f0b618c8 meets AC-1..AC-7 and the review finding is fixed; no defects. The only change since 1c033457b is a 2-line bullet in proto/api/CHANGELOG.md, under the real Unreleased > Breaking list, and it matches observed behaviour. Re-run on 9f0b618c8: go test ./... (51 ok, 0 fail), go test -race ./server/... ./core/... (18 ok), go vet, go fix -diff, gofmt, diff --check, all exit 0. Live upgrade probe (SQLite): the base binary stores an empty reaction and export returns 500; the candidate on the same data returns 200, omits only that reaction and leaves the row. Empty, omitted, spaces, 257 and 100,000 characters are refused (REST, Connect, MCP for empty); 256 multi-byte and emoji are accepted. Not run: golangci-lint (not installed), MySQL/PostgreSQL. NUL-only and zero-width types are still accepted, outside the brief. For the human reviewer: the export skip and the 256 cap are defaults no source mandates.

## Intent
Independently confirm the repaired candidate: an empty reaction type is refused with a 4xx and cannot break memo export, including where such a row is stored, and the behaviour break is recorded in the API changelog.

## Decisions
| decision | source | how to reverse | cost to reverse |
|---|---|---|---|
| Verdict passed | criteria table below | rerun the checks | low |
| Re-ran the full suite and live probe although only docs changed | stage rule "Run the full suite once per candidate"; 9f0b618c8 is a new candidate | n/a | low |
| Judged against 02-grill AC-1..AC-7 and 05-review: "adds no entry to proto/api/CHANGELOG.md" | those handoffs | n/a | low |
| Reused 04-verify/probe.sh (my earlier script) | same seams, same expectations | n/a | low |
| NUL-only and zero-width types remain a note | 02-grill: blank is `strings.TrimSpace(x) == ""` | add a handler check | low |

## Constraints
No source, test or criteria edits. The temporary base worktree was removed.

## Files
Read: proto/api/CHANGELOG.md:1-35,105-113; diff 1c033457b..9f0b618c8. Modified: none.

## Evidence
Logs are in this directory.
| command | exit | result |
|---|---|---|
| `go test -count=1 ./...` | 0 | 51 packages ok, 0 FAIL (full-suite.log) |
| `go test -count=1 -race ./server/... ./core/...` | 0 | 18 packages ok, 0 FAIL (race.log) |
| `go vet ./...` | 0 | vet.log |
| `go fix -diff ./...` | 0 | gofix.log |
| `git diff --check ee752457a HEAD` | 0 | diffcheck.log |
| `gofmt -l server` | 0 | no files (gofmt.log) |
| `bash ../04-verify/probe.sh <this dir>` | 0 | probe.log, server-base.log, server-cand.log |

`git status --short`: clean. golangci-lint: not installed, not run. The new tests failing on base was shown in ../04-verify/tests-on-base.log; code and tests are unchanged since, so it was not repeated.

## Open questions
- UNVERIFIED: MySQL/PostgreSQL behaviour (no TestContainers).
- UNVERIFIED: changelog's "Such values were stored before" holds on SQLite; MySQL may have refused or truncated over-256 values.
- UNVERIFIED: PostgreSQL probably rejects a NUL character; that path is unchanged by the candidate.

## Failed attempts
None.

## Next stage must
Draft PR leads with the export skip and the 256 cap, and states that golangci-lint and MySQL/PostgreSQL were not run.

## Stage output
**Verdict: passed.** Candidate 9f0b618c89955ad5881dd483f95f21094cf826e2, base ee752457a.

| AC / goal | result | probe | observed (expected the same) |
|---|---|---|---|
| 1 empty/omitted refused, nothing stored | pass | probe.sh, tests | REST 400, Connect invalid_argument, MCP isError; no row added; unauthenticated 401 |
| 2 whitespace-only refused | pass | probe.sh, tests | 400 |
| 3 257 refused, 256 multi-byte accepted | pass | probe.sh | 400 / 200; 100,000 also 400 |
| 4 emoji and short text stored unchanged | pass | TestUpsertMemoReactionLimitsTypeLength, probe.sh | accepted unchanged |
| 5 export succeeds after refusal | pass | probe.sh | 200 |
| 6 stored empty row omitted, row kept | pass | upgrade probe | base 500; candidate 200, record omits "", keeps 👍; listing still has both; WARN logged |
| 7 design amendment present | pass | full diff unchanged since 04-verify | present |
| Review finding: changelog entry | pass | git diff, grep of headings | bullet in Unreleased > Breaking, accurate |

Defects: none.
