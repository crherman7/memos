# grill handoff
Status: passed: all questions settled from sources or reversible defaults; no block

## Summary
grill passed, nothing blocks. Path: diagnose (recorded red repro at 01-triage/repro.sh). 5 questions, 1 round: 0 changed-plan, 3 confirmed, 2 unknown-reversible, 0 unknown-irreversible. The grill settled the brief's open items rather than overturning it. Build: (1) in UpsertMemoReaction (server/api/reaction_service.go), reject with InvalidArgument a reactionType that is blank per strings.TrimSpace or over 256 characters (runes; matches MySQL VARCHAR(256)); store accepted values unchanged; no emoji or allowlist. This one check covers Connect, REST and MCP. (2) In buildMemoExportRecord (server/api/user_service_memo_export.go), skip stored reactions whose type is exactly "" with slog.Warn, so instances already affected can export again, as is done for invalid locations; no data is deleted or migrated, and the archive validator stays strict. (3) Add a dated Unreleased amendment to docs/design/memos-export-format.md and tests in server/api/test/. The export skip (2) and the length cap are defaults no source mandates; each is a few lines to reverse. No proto, schema or auth change.

## Intent
Stop an empty reaction type from breaking a user's memo export: the reaction call must be refused with a 4xx, and, in the issue's words, "so the export keeps working".

## Decisions
| decision | source | how to reverse | cost to reverse |
|---|---|---|---|
| Path `diagnose` | grill skill: "a bug with a recorded reproduction"; 01-triage/repro.sh, exit 1 on base | route to implement | low |
| Export skips stored reactions with `ReactionType == ""` and logs a warning | No source mandates it. Precedent: invalid location omitted (`user_service_memo_export.go:179-182`), media type fallback (`memos-export-format.md:330-334`); issue: "so the export keeps working" | delete the skip and the amendment entry | low |
| Cap at 256 runes | Issue: "optionally cap its length"; `store/migration/mysql/LATEST.sql:129` VARCHAR(256) | remove the condition or change the constant | low |
| Blank = `strings.TrimSpace(x) == ""`; accepted values stored as sent | issue: "empty or whitespace-only"; `server/api/user_service.go:43` | change the predicate | low |
| No emoji or allowlist restriction | `proto/api/memo_service.proto:595` "such as an emoji"; `memo_service_test.go:238` uses "eyes"; `CHANGELOG.md:77-79` | add a check later | low |
| Check inline in the handler, not in a new `core/reaction` (deviates from the Q5 answerer's suggestion) | one caller, one-line predicate; inline blank checks in `server/api` (`user_service.go:43`, `space_service.go:95-97`) | move into `core/reaction` | low |

Rejected alternatives:
- Handler check only (the issue's "one file, about 5 lines"): leaves instances with a stored empty row failing to export, and a memo owner who is not an admin cannot delete another user's row (`reaction_service.go:131`).
- Migration deleting empty rows: irreversible data change, and needs all three drivers.
- Placeholder type at export: invents data.
- Loosening `validate.go` or the schema: design keeps readers strict (`memos-export-format.md:335-336`; `memo.schema.json:76`).
- Byte-based cap: would refuse multi-byte values MySQL accepts today.
- No cap: meets the empty-type requirement, but leaves over-256 values returning 500 on strict MySQL (inferred, UNVERIFIED) and unbounded on SQLite.
- Enforcement in `Store.UpsertReaction`: would surface as Internal without a new sentinel error (`reaction_service.go:159-167`).

Relied on from triage: "Subject to Q1 and Q2: stored empty rows and over-long types are handled as the grill decides." and "any export behaviour change goes under `## Amendments`".

## Constraints
- Error: `status.Error/Errorf(codes.InvalidArgument, ...)`.
- No `.proto`, migration, generated-file or web change. Do not modify or delete stored rows.
- `core/memoexport/validate.go` and `memo.schema.json` stay as they are.
- The export skip matches only `""`; whitespace-only stored rows are valid for the archive and are still exported.
- Short text types ("eyes", "thumbs-up", "THUMBS_UP") and multi-code-point emoji stay accepted.
- Design doc: append an amendment only; do not edit the frozen body.

## Files
Read only; none modified.
- `server/api/reaction_service.go:53-108,131` handler, delete permission
- `server/api/user_service_memo_export.go:172-215` record build, location precedent, reaction loop
- `core/memoexport/validate.go:76-83,191-194` fallback and reaction rule
- `docs/design/memos-export-format.md:304-364` amendments
- `server/api/test/reaction_service_test.go:50-70` existing validation test
- `store/seed/sqlite/01__dump.sql:195-240` seeded reactions

## Evidence
- Five answerer prompts and verbatim answers: `answers/q1.md` to `answers/q5.md`.
- Read the export record builder and design amendments directly: they match the Q1 citations.
- `sed -n 195,240p store/seed/sqlite/01__dump.sql | grep -c "''"` printed 0 (no empty literal in the seeded reaction lines).
- `git status --short`: clean. No tests run at this stage.

## Open questions
None blocking. UNVERIFIED (answerer knowledge, not run): MySQL strict/non-strict behaviour over 256 characters; PostgreSQL index-size behaviour for very long values; MySQL counting VARCHAR in characters.

## Failed attempts
None.

## Next stage must
1. Turn the empty-type case of `../01-triage/repro.sh` into a red test, then fix per the brief.
2. Test the export skip by inserting the bad row with `ts.Store.UpsertReaction` (bypasses the handler).
3. Run `go test ./server/... ./core/...`, then the full suite once, and `go vet ./...`.
4. Carry the decision log to the PR, leading with the two unmandated defaults (export skip, 256 cap).

## Stage output
### Decision log
| # | question | outcome | answer or default | source | how to reverse | cost to reverse |
|---|---|---|---|---|---|---|
| 1 | What should export do with reactions already stored with an empty type? | unknown-reversible | Skip them with `slog.Warn`; leave the rows (answers/q1.md) | precedent `user_service_memo_export.go:179-182`, `memos-export-format.md:330-334`; issue "so the export keeps working" | remove skip and amendment | low |
| 2 | Length limit, value and unit? | unknown-reversible | 256 runes, InvalidArgument (answers/q2.md) | issue "optionally cap its length"; `mysql/LATEST.sql:129` | remove condition | low |
| 3 | What counts as blank; trim stored values? | confirmed | TrimSpace for rejection; whitespace-only refused. Storing as sent is a default no source mandates (answers/q3.md) | issue; `user_service.go:43`; `reaction_service.go:87` | change predicate | low |
| 4 | Restrict to an allowed set or emoji? | confirmed | No; the configured list was removed (answers/q4.md) | `memo_service.proto:595`; `CHANGELOG.md:77-79` | add check | low |
| 5 | Which write paths exist, and where does the rule go? | confirmed | Connect, REST and MCP all reach `UpsertMemoReaction`; import writes no reactions; demo seed is raw SQL (answers/q5.md) | `server/api/api.go:211,237`; `server/mcp/adapter.go:30-36` | move to `core/reaction` | low |

### Counts
Asked 5 (1 round): changed-plan 0, confirmed 3, unknown-reversible 2, unknown-irreversible 0.

### Updated brief
Goal: a reaction with no type is refused, and export keeps working, including on instances that already stored one.

Changes:
- `server/api/reaction_service.go`, `UpsertMemoReaction`, beside the nil-reaction check: refuse blank and over-256-rune types.
- `server/api/user_service_memo_export.go`, reaction loop in `buildMemoExportRecord`: skip `ReactionType == ""` with `slog.Warn` (memo UID, reaction id).
- `docs/design/memos-export-format.md`: append `### 2026-12-28 (Unreleased): reactions with an empty type`, saying exports omit them, stored rows are unchanged, readers still reject them.
- Tests in `server/api/test/` (`reaction_service_test.go`, `memo_export_test.go`).

Acceptance criteria:
- AC-1: upsert with an empty or omitted `reactionType` returns InvalidArgument (REST 400) and stores nothing.
- AC-2: a whitespace-only type is refused the same way.
- AC-3: a type of 257 runes is refused the same way; one of exactly 256 runes (including multi-byte) is accepted.
- AC-4: emoji, including multi-code-point ones, and short text types are accepted and stored unchanged.
- AC-5: after a refused call, the user's export succeeds.
- AC-6: with an empty-type row already stored (including one by another user), export succeeds, omits that reaction, keeps the memo and its other reactions, and leaves the row in the database.
- AC-7: the amendment above is present.

Out of scope: proto/schema changes, data migration, reaction import, web changes, archive reader/validator changes.

### Path
`diagnose`: a bug with a recorded, red reproduction (`../01-triage/repro.sh`).
