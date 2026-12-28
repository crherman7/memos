# diagnose handoff
Status: passed: reproduction red on base, green after commit 19cc0fac2

## Summary
Fixed "Importing an export from another account twice creates duplicate memos", commit 19cc0fac2 (local, not pushed). Cause: for a memo or attachment UID held by another account, the importer chose a random UID (server/api/user_service_memo_import.go, importMemo and resolveAttachmentUID), so a later run could not find the copy. Fix: derive that UID from (importer user ID, source UID); plan and import look it up for every record whose source UID the importer does not hold, and treat their own match as existing. Also: REPLACE no longer re-adds an attachment already on the copy, and no longer warns falsely about comment threading. Design doc has an Unreleased amendment. No proto, schema, API, web or dependency change. The loop went red on base (plan existing=0, want 5) and is green now. `go test -p 1 ./...` passes; `go test -race ./server/... ./core/...` passes; go vet and go fix -diff (server/api) are clean. golangci-lint is not installed; MySQL/PostgreSQL and the browser UI were not exercised. Copies made by earlier releases are still not recognized: importing their archive once more duplicates them.

## Intent
Importing the same archive again into the same account must add nothing under the default policy, even when another account holds or held the original UIDs, and the import review must count the earlier copies as already in the account.

## Decisions
| decision | source | how to reverse | cost to reverse |
|---|---|---|---|
| Derived UID `shortuuid.NewWithNamespace("memo-import:<userID>:<uid>")`, no stored link | grill #1, #6: "Derived UID; only option found with no new stored data that isn't heuristic" | store a source UID instead | medium after release |
| Look up derived UIDs whenever the importer does not hold the source UID | grill #2: "Recognise" | restrict `matchImportedMemo` to foreign-held | low |
| Attachments use the same derivation and count as held | grill #3; second red during this stage | restore random UID, drop the second `bound` check | low |
| Derived UID held by someone else: random; DUPLICATE on a match: random | grill #5 | change the fallback in `matchImportedMemo` / `importMemo` | low |
| REPLACE parent warning compares against `i.resolved[record.Parent]`, else the literal UID. Rejected `resolveMemo` (adds an error path, and returns nil for an unreadable parent) | grill #7: "Compare existing.ParentUID with the UID record.Parent resolves to" | restore the literal comparison | low |
| One helper `matchImportedMemo` shared by plan and import | grill: "same rule in plan and import" | inline it | low |
| One helper `importUID` for both memo and attachment UIDs (separate tables) | smallest change | split the namespace strings before release | medium after release |

## Constraints
- The namespace string `memo-import:<userID>:<uid>` must not change after release, or earlier derived copies are no longer recognized.
- Every derived match must check `CreatorID == user.ID`; never modify another account's memo or attachment.
- Design body is frozen; only the amendment was added.

## Files
- server/api/user_service_memo_import.go: plan classification (:56-69), new `importUID` and `matchImportedMemo` (:73-97), `findMemosByUID` also queries derived UIDs (:99-105), `importMemo` (:237-251), REPLACE warning (:295-301), attachment skip (:469-471) and derived attachment UID (:594-603). Line numbers approximate.
- server/api/test/memo_export_test.go: `TestImportMemoExportAgainIntoAnotherAccount`, `TestImportMemoExportAgainAfterLosingACopy` (before `TestPlanMemoImport`).
- docs/design/memos-export-format.md: amendment "2026-12-28 (Unreleased)".

## Evidence
- Loop: `GOGC=40 go test -p 1 -count=1 ./server/api/test/ -run TestImportMemoExportAgain`
  - base, red (exit 1): red.log. Plan existing expected 5, got 0; re-import after deleting one copy created 5, expected 1.
  - after fix, green: green.log (`-v -run 'MemoImport|ImportMemo'`, exit 0, includes all existing import tests).
  - intermediate reds seen but not saved: attachments 2 want 1 after REPLACE; false "threading" warning.
- Earlier probes rerun after the fix (probes-after.log, exit 0, probe files removed): triage run 2 `existing=5`, created=0, memos=5, attachments=1. Grill: originals deleted `existing=5`; attachment probe stays at 2,2 (was 2,3). The extra one is from a UID the probe renamed by hand, which matches neither the source nor the derived UID.
- `GOGC=40 go test -p 1 ./...`: exit 0 (full.log).
- `GOGC=40 go test -p 1 -race ./server/... ./core/...`: exit 0, no DATA RACE (race.log). A first foreground attempt hit my 590 s timeout (exit 124) and was rerun in the background.
- `go vet ./server/... ./core/...`, `go fix -diff ./server/api/...`, `git diff --check`, `gofmt -l server`: clean.
- `git status --short` after commit: clean.

## Open questions
Known limits, none blocking. The first three are from reading code, UNVERIFIED by test:
- If both the source and derived memo UIDs are held by others, that record is created again on every import (stated in the amendment).
- If an attachment's derived UID is held but not on the memo (another account, or an unlinked one of the importer's), it gets a random UID, and each repeated REPLACE would add another.
- Round trip: A importing B's copies gets duplicates, as before.
- Not tested directly: REPLACE after the originals are deleted; A's attachments unchanged (A's memos are asserted unchanged after the SKIP imports only).
- MySQL/PostgreSQL not exercised (no new SQL; the UID list is still chunked).
- Browser review screen not driven; no web code changed and it renders the plan counts.

## Failed attempts
No hypothesis was ruled out: triage's cause was confirmed by the red loop. The only failed command was the race timeout above.

## Next stage must
Verify AC-1 to AC-9 from the grill brief independently; run golangci-lint if available. The draft PR should say that copies made by earlier releases are not recognized.

## Stage output
- Loop command: `GOGC=40 go test -p 1 -count=1 ./server/api/test/ -run TestImportMemoExportAgain`
- Red on base 736575dfd: red.log. Green after fix: green.log.
- Root cause: base server/api/user_service_memo_import.go:209 (memo) and :562 (attachment) assigned `shortuuid.New()` on a collision with nothing linking it to the source; PlanMemoImport (:58-67) and importMemo (:195-210) matched on the source UID only.
- Committed change: 19cc0fac2 "fix(memoimport): recognize earlier copies when importing an archive again" (3 files, +203 -24).
