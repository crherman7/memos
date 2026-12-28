# review handoff
Status: passed: no blocking findings on Standards or Spec.

## Summary
passed. Reviewed ce2bd2cc..a044e4fe1 (web only, 8 files): no blocking findings on either axis. Standards: no documented-rule violations; 2 nits (worst: the "archived body is read-only" rule is spelled out separately at several sites). Spec: the stated expectation is met for the archived memo's own body; I agree with the logged decisions; 3 non-blocking notes (worst: comment cards under an archived memo stay editable, although the issue says comments can't be edited; scoped out, maintainer's call). Targeted tests 53/53, biome clean. For the PR description: (1) comment cards under an archived memo stay editable; (2) the server still accepts updates to archived memos, including a replayed outbox edit (from code reading), and a pending outbox memo keeps its editor even if the server copy is archived.

## Intent
Review a044e4fe1 cold against the repo's standards and the issue ("an archived memo's body is read-only until the memo is restored"), including the run's decision log, without editing anything.

## Decisions
| decision | reason / rejected |
|---|---|
| Fixed point ce2bd2cc (stage input "Base") | diff is non-empty: 8 files, +187/-11 |
| Ran targeted tests only | verify reports full suite 2407/2407 on this SHA ("vitest run: exit 0, 2407/2407"); the worktree HEAD is the same a044e4fe1 |
| Nits kept out of result findings | none needs a repair round; listed below for the reader |
| Comment editability not raised to a blocking finding | the issue's expectation is about "an archived memo's body"; comment behaviour is described as existing fact, which is wrong in code, not requested as a change. A maintainer may disagree |

No deviations from earlier stages. Grill decision 5 and verify's note rely on the lost-create-reply path; I did not run it.

## Constraints
- useCanManageMemo and readonly mean "may manage" (Restore, Delete, selection); archive state stays separate.

## Files
Read (none modified):
- web/src/components/MemoView/MemoView.tsx:40-305
- web/src/components/MemoView/components/MemoBody.tsx:21-100, MemoHeader.tsx:100-200
- web/src/components/MemoView/hooks/useMemoHandlers.ts
- web/src/components/MemoEditor/MemoEditor.tsx:90-300
- web/src/components/DrawingSheet/DrawingViewer.tsx:40-200
- web/src/components/MemoActionMenu/MemoActionMenu.tsx:60-260, hooks.ts:40-100
- web/src/components/MemoCommentSection.tsx; pages/MemoDetail.tsx:95-230
- web/src/hooks/useMemoQueries.ts:100-213; lib/offline/outbox-drain.ts:170-260
- web/src/hooks/useCanManageMemo.ts; the three test files in the diff
- ../02-grill/answers/q1.md, q3.md, q5.md (tails)

## Evidence
In web/, Node v22.24.0 (repo wants >=24):
- `pnpm exec vitest run tests/memo-view-archived.test.tsx tests/memo-editor-view.test.tsx tests/drawing-viewer.test.tsx tests/memo-action-menu.test.tsx`: 4 files, 53/53 passed.
- `pnpm exec biome check` on the changed tests, MemoView/, MemoEditor.tsx, DrawingSheet/: 29 files, no findings.
- `git status --short`: clean.
- Write-path search (`rg updateMemo|useUpdateMemo`): DrawingViewer, MemoActionMenu hooks, MemoEditor view toggle, editor save. Each is gated for archived memos (the archived menu has only Select/Restore/Delete, MemoActionMenu.tsx renderItems).

## Open questions
- Freeze comments under archived memos; reject archived writes on the server: maintainer's call.
- UNVERIFIED (code reading): outbox replay onto a memo archived meanwhile.

## Failed attempts
None.

## Next stage must
Publish with the reviewer notes from the Summary in the PR description.

## Stage output

## Standards
No violations of AGENTS.md found: web-only, layering untouched, `@/` imports, tests in web/tests/, MemoEditor/README.md updated, no new strings or dependencies, generated files untouched.

Non-blocking (smell baseline, judgement calls):
- "nit | web/src/components/MemoView/components/MemoBody.tsx:88 | possible Duplicated Code / Shotgun Surgery: the archived-body rule is written separately in MemoView.tsx:64 and :239, MemoBody.tsx:34 and :88, MemoEditor.tsx:148 (canEdit expression duplicated verbatim with MemoView.tsx:239) | optionally derive one body-writable flag in the MemoView context"
- "nit | web/tests/memo-view-archived.test.tsx:79 | the double-click test passes through openEditor's own gate, so the MemoBody.tsx:34 change (no preventDefault on archived cards, native selection kept) is not pinned by any test | optionally assert the double-click event is not default-prevented"

**Verdict (Standards): pass, no blocking findings.** 2 nits; worst: the scattered rule.

## Spec
Expected behaviour is met for the archived memo's own body: task toggle (MemoEditor.tsx:148), double-click and openEditor and an open editor (MemoView.tsx:64-65), drawing edit (MemoBody.tsx:88), annotation (MemoView.tsx:239), drawing save (DrawingViewer.tsx:76, :101). Restore/Delete/Select preserved because readonly is unchanged. No scope creep: the save-time check is the same requirement.

Non-blocking:
- "note | web/src/components/MemoCommentSection.tsx:105 | comment cards under an archived memo remain editable (checkbox, menu Edit, double-click); the issue states comments cannot be edited there, which the code does not enforce | maintainer decides; if wanted, pass the parent's state to comment cards"
- "note | web/src/components/MemoView/MemoView.tsx:64 | a memo still in the outbox whose server copy is archived (lost create reply) can still be edited, and outbox-drain.ts:181-247 would replay it with UpdateMemo (UNVERIFIED, not run) | accept, or hold the replay when the server copy is archived in a follow-up"
- "nit | web/src/components/DrawingSheet/DrawingViewer.tsx:96 | the in-place replace branch does not recheck state after upload, so an archive that lands between the first check and the upload is not caught | accept; only a server check closes this race"

**Verdict (Spec): pass, no blocking findings.** 2 notes, 1 nit; worst: comment cards.

### Decision log review
| decision | agree? | why |
|---|---|---|
| Triage: bug / ready-for-agent, web scope | agree | reproduced; MemoDetailSidebar already gates on NORMAL |
| Comment cards out of scope (rule keys on own state) | agree, flag in PR | issue's expected behaviour names the archived memo's body; comments keep their own NORMAL state. The issue's premise about comments is false, so a maintainer should see it |
| No server change | agree | the issue describes the card body; store/memo.go:375 deliberately allows ARCHIVED; a refusal would change public API behaviour |
| Open editor unmounts on archive, draft kept | agree | follows existing canOpenEditor behaviour; the editor comes back on restore because editorOpen stays true, which is harmless |
| Viewer sheet stays open and refuses save | agree | no upload on refusal (tested); existing error type |
| Keep pending-outbox exception | agree | pending cards offer no Restore, so blocking would strand an unsent edit; narrow path |
| Deny form State.ARCHIVED, hook and readonly unchanged | agree | MemoActionMenu would lose Restore/Delete otherwise |
| saveEdit checks first and refetched copy | agree | matches the existing ownership recheck |
| Pass readonly OR isArchived to useMemoHandlers | agree | keeps native selection; untested (nit above) |
| Verify: comment and server points are reviewer notes, not repairs | agree | same reasons as above |
| Verify: red check on a /tmp copy | agree | process only |
