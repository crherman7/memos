# verify handoff
Status: passed: candidate 19cc0fac2 meets AC-1 to AC-9; one low, non-blocking limit

## Summary
Verdict: passed. Candidate 19cc0fac2 fixes the issue. In a real browser (Playwright, SQLite) with a 40-memo export, base 736575dfd shows "Will be created 40 / Already in your account 0" on the second import; the candidate shows 0 / 40, offers the conflict choice, reports 40 skipped, and carol stays at 40 memos. HTTP probes held: repeated REPLACE adds nothing, DUPLICATE copies, partial re-import rethreads the comment, recognition survives deleting the originals, other accounts' data is untouched, concurrent imports make no duplicates. All AC-1 to AC-9 pass. Full go test, -race on server and core, go vet, go fix -diff and gofmt exit 0; the new tests fail on base. One low, non-blocking limit confirmed: if another account claims the derived attachment UID, each repeated REPLACE adds one more attachment (1, 2, 3, 4). It needs a deliberate squat and matches the grill-accepted fallback. Not verified: golangci-lint (not installed), MySQL/PostgreSQL, web tests (no web files changed). Copies made by earlier releases are still not recognised; the PR should say so.

## Intent
Independently check that importing the same archive again into the same account adds nothing under the default policy, even when another account holds or held the original UIDs, and that the review counts the copies as already in the account.

## Decisions
| decision | reason | how to reverse | cost |
|---|---|---|---|
| Pass despite the attachment-squat accumulation | Grill #5: "Held by another: random (record still imports, not idempotent for it)"; diagnose listed it: "each repeated REPLACE would add another". Needs another account to claim the derived UID | route to repair: skip an entry the memo already holds by digest, or similar | low |
| Lost reference after deleting the reference target and re-importing with SKIP is not a defect | SKIP leaves existing memos untouched; only created or replaced records get relations (read from code; same for own-account imports). AC-6 covers a deleted comment copy | re-apply relations for skipped records | low |
| Did not run web tests, tsc or biome | diff touches no file under web/ (3 files: importer, its test, design doc) | run in web/ | low |
| Used NODE_PATH=/opt/playwright/node_modules | bare require('playwright') failed from /tmp, contrary to factory-conventions | n/a | n/a |

Deviations from earlier stages: none. Lines relied on: grill brief "AC-1 ... AC-9"; diagnose "Copies made by earlier releases are still not recognized".

## Constraints
- The UID namespace `memo-import:<userID>:<uid>` must not change after release.
- Derived matches require the importer to be the creator.

## Files
Read: server/api/user_service_memo_import.go:25-135, 280-620; server/api/test/memo_export_test.go (new tests and helpers); docs/design diff and import semantics; server/api/user_service_memo_transfer.go:100-145; web/src/components/Settings/MemoExportSection.tsx:140-175. Modified: none. A temporary worktree /tmp/base was added and removed; git status clean.

## Evidence
All logs are in this directory.
| command | exit | result |
|---|---|---|
| GOGC=40 go test -p 1 -count=1 ./... | 0 | 51 packages ok, no FAIL (full.log) |
| GOGC=40 go test -p 1 -count=1 -race ./server/... ./core/... | 0 | 18 ok, no DATA RACE (race.log) |
| go vet ./... | 0 | vet.log |
| go fix -diff ./... | 0 | gofix.log |
| git diff --check 736575dfd | 0 | diffcheck.log |
| gofmt -l server | 0 | no files (gofmt.log) |
| go test -p 1 -v ./server/api/test/ -run 'MemoImport\|ImportMemo' | 0 | 15 top-level PASS, 0 FAIL (import-tests.log) |
| new tests copied onto base: -run TestImportMemoExportAgain | 1 (expected) | both fail: existing 0 want 5; created 5 want 1 (red-on-base.log) |
| NODE_PATH=/opt/playwright/node_modules node ui.js (copy: ui.js.txt), candidate and base | 0 | ui.log; before-import-review-second.png, after-import-review-second.png |
| python3 -I edges.py (seed.py, lib.py) against the candidate server | 0 | edges.log |
| python3 -I edges2.py | 0 | edges2.log |

UI page errors "Incorrect locale information provided" appear on base and candidate alike (pre-existing or headless environment).

## Open questions
- golangci-lint not installed; MySQL/PostgreSQL not exercised (no new SQL): UNVERIFIED.
- Concurrent imports of one archive by one user: 40 memos, no duplicates, the losing records report "already exists". One run logged "parent memo ... was not found; imported as a top-level memo"; the final comment was correctly threaded here. From code, a losing-parent/winning-comment interleaving could leave a comment top-level: UNVERIFIED, narrow race, and base would have duplicated everything.
- An import interrupted before the relation pass would not get references on a SKIP retry: UNVERIFIED, read from code, same as own-account imports.

## Failed attempts
- First browser run failed with "Cannot find module 'playwright'"; fixed with NODE_PATH.

## Next stage must
State in the draft PR that copies made by earlier releases are not recognised (one more re-import duplicates them once), and mention the low attachment-squat limit.

## Stage output
Verdict: **passed**.

| AC | result | probe | observed |
|---|---|---|---|
| 1 second SKIP import adds nothing | pass | UI carol; edges.log dave | created 0, skipped 40; 40 memos, 1 attachment (base: 40 more created) |
| 2 plan existing=all, new=0, renamed=0 | pass | UI review; plan calls | 0 / 0 / 40; review "Will be created 0", "Already in your account 40", policy offered |
| 3 same after originals deleted | pass | edges.log | carol plan existing 40, skip 40; still so after a third account re-claimed the source UIDs |
| 4 others' memos and attachments untouched | pass | snapshot compare; squat probe; repo test | alice identical after 5 other users' imports; squatter attachment unchanged |
| 5 repeated REPLACE in place; DUPLICATE copies | pass | edges.log dave, carol, frank | 3x updated 40 at 40/1, no warnings; DUPLICATE gave 80/2; removed attachment restored once under same UID |
| 6 partial re-import | pass | edges.log erin | deleted comment and another memo: plan 38 existing, 2 renamed; 2 created; comment under erin's own parent. The reference to the deleted memo is not restored (referrer skipped, see Decisions) |
| 7 derived UID held by another does not fail the record | pass | repo test TestImportMemoExportAgainAfterLosingACopy; edges2.log (attachment) | record imports, failed 0 |
| 8 own-account and fresh imports unchanged | pass | edges.log alice, stranger; full suite | own: existing 40, skipped 40; free UIDs: created 40 |
| 9 dated Unreleased amendment | pass | git diff | "2026-12-28 (Unreleased)", covers derivation and pre-fix copies |

Extra: two concurrent imports by one user: 40 memos, 1 attachment, no duplicates.

Defect (low, non-blocking):
"low | server/api/user_service_memo_import.go resolveAttachmentUID / importAttachments | when another account holds the derived attachment UID, the copy gets a random UID that is not recognised, so each REPLACE re-import adds an attachment (observed 1,2,3,4) | accepted limit per grill #5; if closed, recognise an attachment already on the memo by digest and filename"
