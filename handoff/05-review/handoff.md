# review handoff
Status: passed: no blocking findings on either axis; 4 low findings

## Summary
Review passed for 19cc0fac2 (base 736575dfd): no blocking findings on either axis. Targeted import tests (`-run 'MemoImport|ImportMemo'`), go vet (server/api), go fix -diff (server/api), gofmt (server) and git diff --check are clean; I relied on verify for the full and race suites on this same SHA. I found no materially simpler change that still meets AC-1 to AC-9, and agree with the logged decisions. Standards, 2 low: public proto comments for new/existing/renamed (proto/api/user_service.proto:1472-1479) no longer match the behaviour (needs buf to regenerate); the importUID comment describes only the other-account memo case, though attachments use it on any collision. Spec, 2 low: when the derived UID is also held elsewhere, repeating an import is still not idempotent (memo recreated; REPLACE adds an attachment each run), and the amendment does not say so plainly; the new tests do not assert that the original owner's memos and attachments stay unchanged under REPLACE. The draft PR should say that copies made by earlier releases are not recognised. Not verified: golangci-lint, MySQL/PostgreSQL.

## Intent
Independently review whether 19cc0fac2 follows repo standards and makes a re-import of an archive into the same account add nothing, including when another account holds or held the original UIDs.

## Decisions
| decision | reason / source | rejected | reverse |
|---|---|---|---|
| Pass | No AC fails; diagnose: "Derived UID held by someone else: random"; verify: "accepted limit per grill decision #5" | sending to repair for the squat case: needs another account to claim a specific derived UID | route to repair |
| Proto comment drift is low, non-blocking | comments only, no wire change; factory rule: buf absent, no hand edits to proto/gen or web/src/types/proto | editing .proto without regenerating | edit comments and run `buf generate` |
| Relied on verify's full and race runs | stage instruction; verify handoff: "go test -p 1 -count=1 ./... 0" on this candidate | re-running full suite | rerun |

Deviation: diagnose says the both-held case is "stated in the amendment". The amendment only says "the UID is random"; it does not say the record is created again on every import.

## Constraints
- The namespace `memo-import:<userID>:<uid>` must not change after release.
- A derived match requires CreatorID == importer.

## Files (read only; none modified)
- server/api/user_service_memo_import.go:56-110, 140-325, 455-615
- server/api/test/memo_export_test.go: the two new tests
- docs/design/memos-export-format.md: import semantics, Transport, amendments
- proto/api/user_service.proto:1469-1479

## Evidence
| check | result |
|---|---|
| git rev-parse HEAD | 19cc0fac25b253dddc0385138815630ebfe8486e; diff 3 files, +203 -24 |
| GOGC=40 go test -p 1 -count=1 ./server/api/test/ -run 'MemoImport\|ImportMemo' | ok |
| gofmt -l server; go vet ./server/api/; go fix -diff ./server/api/... | no output |
| git diff --check 736575dfd HEAD | exit 0 |
| shortuuid v4.3.0 NewWithNamespace source | UUIDv5 for a non-empty name, so deterministic |

## Open questions
- golangci-lint, MySQL/PostgreSQL: UNVERIFIED (not available).
- Attachment accumulation and memo recreation in the both-held case: the memo case is from reading code; the attachment case was observed by verify, not re-run by me.

## Failed attempts
None.

## Next stage must
Put in the draft PR: copies made by earlier releases are not recognised (one more re-import duplicates them once); the derived-UID-held limit; the stale proto comments as a follow-up.

## Stage output

## Standards
Sources: AGENTS.md, smell baseline. Layering, error wrapping, test placement, frozen design body plus dated Unreleased amendment, and no new dependency all conform. No smell worth raising beyond the items below.

- "low | proto/api/user_service.proto:1472-1479 | comments say new = 'UID nobody on the instance holds' and renamed = 'UID another account holds', but a recognised copy now counts as existing in both situations; these comments are published API docs | reword (existing includes the user's earlier imported copies) and run buf generate when buf is available"
- "low | server/api/user_service_memo_import.go:73-74 | importUID's comment says it is the UID used 'when another account holds it', but resolveAttachmentUID also uses it when the importer's own attachment holds the UID (e.g. DUPLICATE into own account) | say it is used on any attachment UID collision as well"

Verdict: no blocking findings.

## Spec
Sources: issue, AC-1 to AC-9, diff, tests. Note: earlier stage previews were in my prompt, so the start was not fully cold.
Simpler change: none found. Dropping the attachment derivation or the REPLACE parent comparison fails AC-5; dropping the lookup for unheld source UIDs fails AC-3. A stored source UID needs proto or schema work.
The issue's expected behaviour is met: the second import is planned as existing and SKIP adds nothing. No scope creep.

- "low | server/api/user_service_memo_import.go:594-603 | if the derived attachment UID is held but not bound to the copy, a random UID is used and each repeated REPLACE adds an attachment; likewise a memo whose source and derived UIDs are both held by others is recreated every import, and the design amendment does not say so plainly | accepted limit (grill #5); state non-idempotence in the amendment or PR"
- "low | server/api/test/memo_export_test.go:565-575 | the original owner's memos are asserted unchanged only after SKIP imports, not after REPLACE, and their attachments never (AC-4) | compare the owner's memos and attachments after the REPLACE loop"

Decision log:
| decision | verdict | why |
|---|---|---|
| 1 derived UID, no stored link | agree | no schema/proto change; deterministic UUIDv5; fits the UID limit |
| 2 look up even when source UID is free (extends design step 3) | agree | design goal and issue require it; recorded in the amendment |
| 3 attachments use the same derivation | agree | required for repeated REPLACE |
| 4 pre-fix copies not recognised | agree | no stored link; heuristics could make REPLACE overwrite an independent memo |
| 5 derived UID held by another: random; DUPLICATE: random | agree | record still imports and no foreign data is touched; residual is the first Spec finding |
| 6 key = importer numeric ID + source UID | agree | username is mutable; matches also require CreatorID |
| 7 REPLACE warning compares resolved parent | agree | the literal UID would warn falsely on copies; falls back to literal as before |
| diagnose: shared matchImportedMemo and importUID helpers | agree | plan and import cannot drift |

Verdict: no blocking findings.

Summary: Standards: 2 findings, worst is the stale public proto comments (low). Spec: 2 findings, worst is the non-idempotence when the derived UID is held (low).
