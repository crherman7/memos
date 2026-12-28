# review handoff
Status: failed: one medium Standards finding (missing API changelog entry); code and Spec axis are sound

## Summary
review failed on one blocking Standards finding, for repair: commit 1c033457b makes UpsertMemoReaction reject input it used to accept (blank, or over 256 characters) but adds no entry to proto/api/CHANGELOG.md, which requires behaviour breaks to be recorded (CHANGELOG.md:3-5, AGENTS.md "Record every allowed break"). Fix: one bullet under "## Unreleased" > "### Breaking"; no code change. Spec axis: AC-1..AC-7 met, no missing or out-of-scope behaviour, no blocking findings; I agree with every logged decision, including the two unmandated defaults (export skip, 256 cap). Re-ran targeted tests (server/api/test Reaction|MemoExport, core/memoexport, server/mcp), go vet ./server/api/..., gofmt, diff --check: all clean. Not run: full suite (verify ran it on this SHA), golangci-lint (not installed), MySQL/PostgreSQL.

## Intent
Review cold, on two separate axes, the candidate meant to refuse an empty reaction type and keep memo export working, including where such a row is already stored.

## Decisions
| decision | reason | rejected |
|---|---|---|
| Fixed point ee752457a, candidate 1c033457b (5 files, +130) | stage input "Base" | candidate parent (not needed) |
| Missing changelog entry is medium and blocking | a written repo rule: CHANGELOG.md "Record schema, REST route, and behavior breaks here"; AGENTS.md "Record every allowed break in `proto/api/CHANGELOG.md`". Sibling new-rejection entries exist (CreatePersonalAccessToken, UpdateIdentityProvider) | nit: the rule is explicit and the draft PR would ship a silent break |
| Not a `blocked` gate question | refusing empty is the issue's requirement; the cap is offered by the issue ("optionally cap its length") and is reversible | asking a maintainer |
| Full suite not re-run | 04-verify: "`go test ./...` \| 0 \| 51 packages ok" on this SHA | repeating it |

## Constraints
Repair touches proto/api/CHANGELOG.md only; no code, proto, schema or generated-file change.

## Files
Read only; none modified.
- server/api/reaction_service.go:20-21,72-78 constant and checks
- server/api/user_service_memo_export.go:210-215 skip
- core/memoexport/validate.go:191-194 reaction rule
- server/api/test/{reaction_service_test.go,memo_export_test.go} new tests
- docs/design/memos-export-format.md:373-379 amendment
- proto/api/CHANGELOG.md:1-110 rule and Unreleased section
- proto/api/memo_service.proto:595-596 field comment

## Evidence
| check | result |
|---|---|
| `git status --short` | clean |
| `go test -count=1 ./server/api/test/ -run 'Reaction\|MemoExport'` | ok |
| `go test -count=1 ./core/memoexport/ ./server/mcp/` | ok, ok |
| `go vet ./server/api/...`, `gofmt -l server`, `git diff --check ee752457a..HEAD` | no output |
| `rg 'UpsertReaction\('` | only non-test store caller outside store/ is the handler (reaction_service.go:96) |
| 04-verify/probe.log | empty, omitted, spaces: 400; 257 and 100,000: 400; Connect invalid_argument; MCP isError |
Tests-red-on-base was not repeated; relied on 04-verify/tests-on-base.log as reported.

## Open questions
- UNVERIFIED: MySQL/PostgreSQL behaviour.
- UNVERIFIED: the comment "Older releases stored empty types" (user_service_memo_export.go:210): no tags are reachable from the base here; the base code itself accepted them.

## Failed attempts
The tag lookup to check the "older releases" comment returned no tags.

## Next stage must
Add the changelog bullet (text below), commit, `git diff --check`. Draft PR still leads with the export skip and the 256 cap, and states golangci-lint and MySQL/PostgreSQL were not run.

## Stage output

## Standards
Findings:
1. "medium | proto/api/CHANGELOG.md:30 | UpsertMemoReaction now rejects reaction types it previously accepted (blank, or over 256 characters) with no changelog entry, against the file's rule 'Record schema, REST route, and behavior breaks here' and AGENTS.md 'Record every allowed break' | add under ## Unreleased > ### Breaking: '- `MemoService.UpsertMemoReaction` returns `INVALID_ARGUMENT` for a `reaction_type` that is empty, only whitespace, or longer than 256 characters. Such values were stored before; exports now omit stored empty ones.'"

Otherwise conforms: status.Error/Errorf with codes.InvalidArgument; import grouping; inline check follows server/api blank-check convention; black-box tests in server/api/test/; dated, appended design amendment with the frozen body untouched; no generated, schema or dependency change. Smell baseline: nothing worth raising (the export's `== ""` restates validate.go:192 on purpose, as the location fallback does). Not a finding: the proto field comment (memo_service.proto:595) does not mention the limit; editing it needs buf, which is unavailable.

Verdict: not passing until finding 1 is fixed (one blocking).

## Spec
No blocking findings. AC-1 to AC-7 are implemented and tested: empty/omitted and whitespace refused before any store write; 257 runes refused and 256 multi-byte accepted; emoji and short text stored unchanged; export succeeds after refusal; stored empty row (another user's) omitted with a warning and left in place; amendment present. The issue's expected behaviour (4xx, export keeps working) is met for Connect, REST and MCP. Scope creep: none beyond the logged defaults. Behaviour to know, not a defect: stored whitespace-only or over-long rows are still exported (the archive allows them), and can be deleted but not re-upserted. NUL-only and zero-width types are accepted, per the brief's TrimSpace definition.

| logged decision | agree? | why |
|---|---|---|
| Category bug; ready-for-agent, no spec (triage) | agree | reproduced; small handler change |
| Path diagnose (grill) | agree | red reproduction existed |
| Export skips stored "" with slog.Warn | agree | without it affected instances stay at 500, contrary to "so the export keeps working"; mirrors the invalid-location omission; deletes nothing |
| Cap 256 runes | agree | issue offers it; equals mysql/LATEST.sql:129 VARCHAR(256) counted in characters; needs the changelog entry |
| Blank = TrimSpace, stored as sent | agree | issue says empty or whitespace-only; matches user_service.go:43; test pins " eyes " unchanged |
| No emoji/allowlist | agree | proto comment says "such as an emoji"; tests use "eyes"; CHANGELOG records the removed configured list |
| Check inline, not core/reaction | agree | one caller |
| Error messages | agree | match sibling wording |
| Corrected repro.sh used instead of triage's | agree | status set in a pipeline subshell would not reach the caller; original left untouched |
| NUL/zero-width a note, not a finding (verify) | agree | outside the brief; export succeeds on SQLite |

Verdict: passed, no blocking findings.

## Totals
- Standards: 1 finding; worst: medium, missing API changelog entry.
- Spec: 0 findings; worst: none.
