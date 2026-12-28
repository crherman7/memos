# grill handoff
Status: passed: all questions settled; no blocking unknown; path = diagnose

## Summary
Path: diagnose (bug with a recorded red test). No blocker. 7 questions: 3 changed-plan, 1 confirmed, 3 unknown-reversible, 0 irreversible. Plan: when another account holds a memo UID, create under a UID derived deterministically from (importer user ID, source UID) instead of a random one; no proto, schema, API or web change. Three additions to triage's brief: (1) look the derived UID up for EVERY record the importer doesn't hold under the source UID, not only foreign-held ones: once the originals are deleted the plan shows new=5 and copies would be created again; (2) derive colliding attachment UIDs the same way and skip entries whose derived UID is already on the memo: a probe showed REPLACE adds an attachment on every run (1 -> 2 -> 3); (3) the REPLACE "threading cannot be changed" warning must compare against the mapped parent copy, not the raw source UID. SKIP/REPLACE treat a derived match the importer created as existing; DUPLICATE still copies; a derived UID held by someone else falls back to random; another account's memo is never touched. Accepted residual: copies made before the fix are not recognised, so one more re-import of such an archive duplicates them once. Add an Unreleased design amendment.

## Intent
Importing the same archive again into the same account must add nothing under the default policy, even when another account holds (or held) the original UIDs, and the import review must count the earlier copies as already in the account so the conflict choice is offered.

## Decisions
| decision | source | how to reverse | cost to reverse |
|---|---|---|---|
| Link copy to source with a deterministic UID; rejected payload field (proto regen, `buf` absent), column/table (migration, blocking), content/time matching (fails when B edits a copy, then re-imports) | answers/q1.md; factory-conventions "smallest change wins" | replace the derivation with a stored source UID later | low before release, medium after (existing derived UIDs stay recognisable only if the lookup is kept) |
| Look derived UIDs up whenever the importer does not hold the source UID | design :26 "yields the same state"; issue; probe.log `new=5 existing=0` | restrict the lookup to foreign-held | low |
| Attachments use the same derivation | probe.log `attachments=2` then `3`; design :26 | restore `shortuuid.New()` at :562 | low |
| No recognition of pre-fix copies (heuristic matching could let REPLACE overwrite an independent memo) | answers/q4.md | add a matcher or a cleanup later | low |
| Deviation from triage: its "simplest change" (derived UID for foreign-held memos only) is not enough | failing inputs: probe.log, both tests | n/a | low |

Triage lines relied on: "make that fallback UID deterministic from (importing user, source UID) and treat a memo the importer already holds under it as 'existing'"; "attachments under REPLACE (likely duplicated if unhandled, unverified)" (now verified).

## Constraints
- No proto, schema, API, auth or web change. No new dependency (`shortuuid.NewWithNamespace`, v4.3.0, is UUIDv5: 22 alphanumerics, fits `internal/identifier/resource_name.go:6`).
- Never skip onto, replace or otherwise modify a memo or attachment another account created: every derived match must check `CreatorID == user.ID` (UIDs are user-settable, so a derived UID can be claimed by anyone).
- Memo UIDs are not secrets (answers/q5.md), so a predictable derived UID exposes no content.
- Key on the numeric user ID, never the username (mutable; answers/q6.md). The manifest has no stable source identity, so none goes in the key.
- Design body is frozen; append `### <date> (Unreleased): ...` under `## Amendments` (AGENTS.md).

## Files
Read, none modified in the workspace:
- server/api/user_service_memo_import.go:32-69 plan; :71-86 lookup; :189-211 UID resolution; :266-303 replace; :429-462 attachments; :546-562 attachment UID
- docs/design/memos-export-format.md:26-27, 214-232, 250-252, 304 onwards
- server/api/test/memo_export_test.go:322-620
- web/src/components/Settings/MemoExportSection.tsx:149-158 (shows new+renamed and existing; policy when existing > 0)
- proto/api/user_service.proto:1472-1481

## Evidence
- Probe in a throwaway copy (`/tmp/grill/probe`, `git archive HEAD`): `GOGC=40 go test -p 1 -count=1 ./server/api/test/ -run TestGrill -v` -> exit 0 (the tests only log). probe_test.go.txt, probe.log.
  - After cross-account import then deleting the originals: plan `new=5 existing=0 renamed=0`.
  - REPLACE where the memo's attachment UID differs from the archive's (simulated by renaming it and giving the old UID to another user): attachments 1 -> 2 -> 3.
- `git status --short` in the workspace: clean.
- Seven fresh read-only answerers: answers/q1.md to q7.md (shared input answers/sources.md).

## Open questions
None blocking. Known limits, out of scope:
- Round trip: B exports the copies and A imports them: A gets duplicates (same as today). Read from code, UNVERIFIED.
- Managed inline images whose attachment UID changes still fail the record (design :230).
- MySQL/PostgreSQL not exercised; the change adds no SQL.

## Failed attempts
None. (An answerer could not settle the precedence between design step 3 and the idempotence goal; settled by the gate rule: the issue's expected behaviour is the requirement.)

## Next stage must
Reproduce with triage's test (`../01-triage/repro_test.go.txt`), fix per the brief, and cover AC-1 to AC-9. Use `go test -p 1` if a build is killed.

## Stage output

### Decision log
| # | question | outcome | answer or default | source | how to reverse | cost |
|---|---|---|---|---|---|---|
|1|How is a copy linked to its source UID?|confirmed|Derived UID; only option found with no new stored data that isn't heuristic. No source mandates a mechanism|q1; design :221-232; proto/store/memo.proto:7|store a source UID instead|medium|
|2|Originals deleted later: recognise the copy, or recreate under source UID?|changed-plan|Recognise. Design step 3 read literally would duplicate; the goal and issue win, amendment extends step 3|q2; design :26, :221, :232; issue; probe.log|look up only foreign-held UIDs|low|
|3|Attachments on REPLACE of a recognised copy?|changed-plan|Derive colliding attachment UIDs; a bound derived UID counts as already held. Rejected: digest matching (EXIF stripping changes bytes), leaving as is (fails: 1->2->3)|q3; design :26, :225; probe.log|restore random UID|low|
|4|Recognise copies made before the fix?|unknown-reversible|No. No stored link exists; heuristics risk overwriting|q4|add matcher/cleanup|low|
|5|Derived UID already held; DUPLICATE?|unknown-reversible|Held by importer: existing under SKIP/REPLACE, random under DUPLICATE. Held by another: random (record still imports, not idempotent for it). Never fail the record|q5; design :222-223; :195-211|change fallback branch|low|
|6|What goes into the key?|unknown-reversible|Importer numeric ID + source UID (namespaced string such as `memo-import:<id>:<uid>`). No source instance identity exists; username is mutable. Deleted users' memos are removed, so ID reuse is harmless|q6|change the string (orphans earlier derived copies)|medium after release|
|7|REPLACE warning about comment parent on a copy?|changed-plan|Compare `existing.ParentUID` with the UID `record.Parent` resolves to; unmodified it warns falsely|q7; :268-270; design :227|restore literal comparison|low|

Counts: 7 asked: 3 changed-plan, 1 confirmed, 3 unknown-reversible, 0 unknown-irreversible.

### Updated brief
**Category:** bug. **Complexity:** small to medium. **Change:** `server/api/user_service_memo_import.go`, tests in `server/api/test/memo_export_test.go`, design amendment.

**Cause:** :209 (and :562 for attachments) assigns a random UID and nothing records the source.

**Memo resolution per record** (same rule in plan and import):
1. Importer holds the source UID: existing (unchanged).
2. Else importer holds derived(user ID, source UID): existing; that memo is the conflict target.
3. Else source UID unheld: create under it (plan `new`).
4. Else (held by another): create under derived if unheld, otherwise random (plan `renamed`).
DUPLICATE on an existing match: random UID, as today.

**Attachments:** on a collision use derived(user ID, source attachment UID) if unheld, otherwise random. In `importAttachments`, skip an entry when the memo already holds either its source UID or its derived UID. The unlinked-identical-bytes binding stays as is.

**Comments/relations:** SKIP/REPLACE on a recognised copy put it in `resolved[source UID]` (existing mechanism); the REPLACE parent warning compares against the resolved parent.

**Acceptance criteria**
- AC-1: B imports A's export twice with SKIP: second run created=0, skipped=all; B's memo and attachment counts unchanged.
- AC-2: the second run's plan has existing=all, new=0, renamed=0.
- AC-3: the same holds after A deletes the originals.
- AC-4: A's memos and attachments are never modified; a memo another account created is never skipped onto or replaced.
- AC-5: REPLACE on a re-import (repeated) updates B's copies in place: no added memos or attachments, and no false threading warning. DUPLICATE still creates copies.
- AC-6: a partial re-import (one comment copy deleted) recreates it under B's parent copy, with references pointing at copies.
- AC-7: a derived UID held by another account does not fail the record.
- AC-8: own-account and fresh-instance imports behave as before; existing tests pass.
- AC-9: design doc has a dated Unreleased amendment describing the resolution rule, including that earlier releases' copies are not recognised.

**Out of scope:** content deduplication across archives; recognising or cleaning pre-fix copies; round trip back to A; reactions and others' comments; managed inline image failure; web changes (the review already displays the corrected counts).

**Verify:** `go test -p 1 ./server/api/... ./core/memoexport/...`; full `go test ./...` once per candidate.

### Path
`diagnose`: a bug with a recorded reproduction (triage's red test). Behaviour and seams are settled above, so no spec is needed.
