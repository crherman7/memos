# triage handoff
Status: passed: bug reproduced; classified bug / ready-for-agent.

## Summary
bug / ready-for-agent. Reproduced at ce2bd2cc: ticking a task in an ARCHIVED memo's body as its creator calls UpdateMemo ("- [ ] Task" -> "- [x] Task"; vitest probe, exit 1). Cause: `useCanManageMemo` (web/src/hooks/useCanManageMemo.ts:11-16) applies the State.NORMAL check only to the Space-admin branch. `MemoEditorView` (MemoEditor.tsx:134,147) uses it for checkboxes; `MemoView` (MemoView.tsx:62) derives `readonly` from it for double-click edit, drawing edit (MemoBody.tsx:87) and image annotation (MemoView.tsx:238). The last three are confirmed by code reading only. Trap: do not just make the hook return false for archived memos; that `readonly` also gates Restore/Delete (MemoActionMenu.tsx:127) and batch selection (MemoView.tsx:259). Body writability needs its own state check. Small web-only change, no spec, proto or schema work. Open for grill: (1) should comment cards under an archived memo be read-only too (the issue says comments can't be edited, but code suggests they can; UNVERIFIED); (2) is backend enforcement in scope (the API accepts archived updates); (3) what happens to an editor or drawing sheet already open when the memo becomes archived.

## Intent
Establish whether archived memos can be edited in place from the card body, locate the cause, and brief a fix that makes an archived memo's body read-only until restored, without breaking Restore/Delete.

## Decisions
| decision | source | how to reverse | cost to reverse |
|---|---|---|---|
| Category `bug` | issue: "an archived memo's body is read-only until the memo is restored, consistent with the other archive actions"; MemoDetailSidebar.tsx:115 already gates Edit on `State.NORMAL`; probe.log | reclassify | low |
| State `ready-for-agent` (no spec) | reproduced; web-only, a few lines plus tests | change state | low |
| Brief scopes to the web UI; backend acceptance of archived updates is left as open question 2, not decided here | issue: "the card body should ignore task toggles, inline editing, and drawing edits"; store/memo.go:375 deliberately allows ARCHIVED | grill widens scope | low |

Rejected: `ready-for-human` (no breaking or security-sensitive change needed for the stated expectation).

## Constraints
- Restore and Delete must stay in an archived memo's menu for creator/instance admin. `MemoActionMenu.tsx:127` returns only Open/Copy when `readonly`, so `useCanManageMemo` returning false for archived, or `MemoView`'s `readonly` becoming true, would regress this.
- Batch selection on the Archived page depends on `!readonly` (MemoView.tsx:259).
- `useCanManageMemo` is also used by MemoDetail.tsx:137 (Space-admin visit tracking) and MemoDetailSidebar.tsx:114.
- Reactions are already gated for archived memos (MemoReactionListView/hooks.ts:33); leave them.
- Do not fetch or search upstream (fork rule).

## Files
Read (none modified in the final tree):
- web/src/hooks/useCanManageMemo.ts:8-17: permission hook, the cause
- web/src/components/MemoEditor/MemoEditor.tsx:131-156: view mode, task toggle gate
- web/src/components/MemoView/MemoView.tsx:59-63,215,238,259: isArchived, readonly, consumers
- web/src/components/MemoView/components/MemoBody.tsx:50-97: inline editor, MemoEditor view, gallery drawings
- web/src/components/MemoView/hooks/useMemoHandlers.ts:29-37: double-click gate
- web/src/components/MemoView/components/MemoHeader.tsx:101-156: action menu wiring
- web/src/components/MemoActionMenu/MemoActionMenu.tsx:126-150: readonly vs archived menus
- web/src/components/MemoDetailSidebar/MemoDetailSidebar.tsx:114-115: existing NORMAL gate
- web/src/components/DrawingSheet/DrawingViewer.tsx:75,101,125: canEdit; save path does not check memo state
- web/src/components/PreviewImageDialog.tsx:113-114: annotation gated on canEdit
- web/src/components/MemoCommentSection.tsx:35,116: comment create gate; comment cards are plain MemoView
- server/api/memo_service_comments.go:33: server refuses new comments on archived parent
- store/memo.go:360-379: writes allowed for NORMAL and ARCHIVED

## Evidence
- Probe (copy: `probe.test.tsx` here). To rerun: `cp <this dir>/probe.test.tsx web/tests/zz_probe_archived.test.tsx && cd web && pnpm exec vitest run tests/zz_probe_archived.test.tsx`. Exit 1, 1 failed: `disabled: false updateMemo calls: ["- [x] Task"]`. Full log: `probe.log`. The probe was removed from the worktree afterwards.
- The run printed an engine warning (wanted node >=24, have v22.24.0); the test ran normally.
- Existing-work search: `rg -i archiv` over docs/, the MemoEditor README and server/api; `ls web/tests`; existing archived tests are memo-action-menu.test.tsx:128 and memo-detail-sidebar.test.tsx:225-250. No tracked work for this in the searched files. Tracker/GitHub not searched (factory rule and no credentials): a limitation, not a "no match".

## Open questions
See Stage output. UNVERIFIED: double-click editing, drawing edit and image annotation on archived memos (code reading only; no browser run); whether comment cards under an archived memo are editable end to end.

## Failed attempts
None. (One `rg` named a nonexistent proto path; harmless.)

## Next stage must
Settle the three open questions from sources, keeping the Restore/Delete and batch-selection constraints.

## Stage output
> *This was generated by AI during triage.*

**Category:** bug. **State:** ready-for-agent. **Complexity:** small (web only). **Spec needed:** no.

**Reproduction.** As the creator, archive a memo containing `- [ ] Task`, open Archived, click the checkbox: `UpdateMemo` is sent. Red-capable command and output are under Evidence. Double-click edit: MemoView.tsx:62 -> useMemoHandlers.ts:31-35 -> MemoBody.tsx:50. Drawing edit: MemoBody.tsx:87. Image annotation: MemoView.tsx:238.

**Cause.** useCanManageMemo.ts:11-16 ignores `memo.state` for creator and instance admin, and the body uses "can manage" as "can write the body". "Can manage" must stay true for Restore/Delete.

### Brief
**Goal.** An archived memo's body is read-only until restored.

**Acceptance criteria** (for creator and instance admin, on the Archived page and the detail page):
1. Task checkboxes are not interactive and no `UpdateMemo` is sent.
2. Double-click with "Double-click to edit" enabled opens no editor.
3. Drawings open view-only (no Edit) and images offer no annotation.
4. The action menu still offers Restore and Delete; batch selection on Archived still works.
5. NORMAL memos behave as before, including Space-admin permissions; restoring makes the body writable again.

**Test seams.** `<MemoEditor name>` view mode as in web/tests/memo-editor-view.test.tsx (task toggle; probe.test.tsx is a starting point); `MemoView`/`MemoBody` level for double-click and drawing `canEdit`; web/tests/memo-action-menu.test.tsx:128 for the menu. Checks: vitest, `tsc --noEmit --skipLibCheck`, `biome check`. web/src/components/MemoEditor/README.md's view-mode line ("anyone who can manage the memo can tick tasks") should stay accurate.

**Out of scope.** Proto, schema and auth changes; reactions; new archive actions; backend rejection of archived updates (pending question 2).

### Open questions for the grill
1. **Are comment cards under an archived memo read-only too?** A comment's own state stays NORMAL, so a fix keyed on `memo.state` leaves its checkboxes, menu Edit and double-click active on the parent's detail page. The issue states comments "cannot be created or edited on an archived memo"; only creation is visibly blocked (MemoCommentSection.tsx:35, memo_service_comments.go:33), and no parent-state check appears in store/memo.go:360-430. Changes whether the fix must pass parent state to comment cards. Look: MemoCommentSection.tsx, MemoDetail.tsx, server UpdateMemo (memo_service.go:349, memo_update_helpers.go:54), server/api/test comment tests.
2. **Should the server also reject content/attachment updates to archived memos?** Changes scope from web-only to a public API behaviour change (a blocking-class choice under the gate rule). Look: store/memo.go:375-379 (ARCHIVED explicitly allowed), proto/api docs, import step 6 in docs/design/memos-export-format.md:226, server/api/test.
3. **What happens to an inline editor or drawing sheet already open when the memo becomes archived (another tab or live refresh)?** Gating `canOpenEditor` closes the editor mid-edit (MemoView.tsx:63-64); gating only entry points leaves it saveable. Look: MemoEditor/README.md and edit/EditSession.tsx (draft retention, stale edits), how a lost permission is handled today, DrawingViewer.tsx:70-105.
