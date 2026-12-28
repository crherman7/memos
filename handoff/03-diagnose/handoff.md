# diagnose handoff
Status: passed: reproduced, fixed and committed (a044e4fe1); full web suite green.

## Summary
passed. Committed a044e4fe1 (web only): an archived memo's body is now read-only until restored (task checkboxes, double-click/openEditor, an already-open inline editor, drawing edit, image annotation, drawing save). Menu keeps Select/Restore/Delete; a pending outbox edit keeps its editor route. Cause: `useCanManageMemo` applies State.NORMAL only to the Space-admin branch, and the body used "can manage" as "can write"; the fix adds a separate `ARCHIVED` check at the body write paths and leaves the hook and `readonly` alone. Loop: 10 failed / 26 passed on base source, 36/36 after; full vitest 2407/2407; tsc and biome clean. Running app (creator who is also admin, Archived page): base ticks the box, sends UpdateMemo, opens an editor, offers drawing Edit; candidate does none. For the PR reviewer: (1) comment cards under an archived memo stay editable, although the issue says comments can't be edited; (2) the server still accepts updates to archived memos, including a stale tab or a replayed outbox edit.

## Intent
Make an archived memo's own body read-only in the web UI until it is restored, without breaking Restore, Delete, batch selection, NORMAL memos or unsent edits.

## Decisions
| decision | source | how to reverse | cost to reverse |
|---|---|---|---|
| Separate `State.ARCHIVED` denial; `useCanManageMemo` and `readonly` unchanged | grill: "Leave `useCanManageMemo` and `readonly` alone (Restore/Delete/selection depend on them)". Rejected: changing the hook; `=== NORMAL` (stateless fixtures) | swap the expressions | low |
| Keep `\|\| Boolean(pending)` in `canOpenEditor` | grill: "the pending-outbox exception must survive" | drop it | low |
| Also pass `readonly \|\| isArchived` to `useMemoHandlers` (grill marked optional) | double-click on an archived card then keeps native text selection instead of being preventDefault-ed | revert that line in MemoBody.tsx | low |
| `saveEdit` refuses on both the first and the refetched copy, using the existing `editor.drawing.unavailable` | grill: "`saveEdit` checks the refetched memo's state" | remove the two checks | low |
| Comment cards out of scope | grill decision 1; issue: "an archived memo's body is read-only" | pass parent state from MemoCommentSection.tsx | low |
| No server change | grill: "No server change" (store/memo.go:375 allows ARCHIVED) | handler check in a later change | medium |

No deviation from grill beyond taking the optional `useMemoHandlers` change.

## Constraints
- `useCanManageMemo` and `readonly` mean "may manage"; do not fold archive state into them (MemoActionMenu would lose Restore/Delete).
- Never close the editor via `onCancel` on archive (it discards the draft). The editor just unmounts.
- No proto, schema, auth, server or dependency changes.

## Files
Modified:
- web/src/components/MemoView/MemoView.tsx:63-64 (`canOpenEditor`), :239 (image viewer `canEdit`)
- web/src/components/MemoView/components/MemoBody.tsx:34 (double-click), :88 (gallery `canEdit`)
- web/src/components/MemoEditor/MemoEditor.tsx:148 (task toggle) and the doc comment
- web/src/components/DrawingSheet/DrawingViewer.tsx:76, :99 (save refusal)
- web/src/components/MemoEditor/README.md:10
- web/tests/memo-view-archived.test.tsx (new), memo-editor-view.test.tsx, drawing-viewer.test.tsx
Read: useCanManageMemo.ts:11-16 (cause), useMemoHandlers.ts, MemoPanelList.tsx (map/calendar use MemoView, so covered).

## Evidence
All in web/, this directory holds the logs. Sandbox Node v22.24.0 (repo wants >=24).
- Loop: `pnpm exec vitest run tests/memo-view-archived.test.tsx tests/memo-editor-view.test.tsx tests/drawing-viewer.test.tsx`
  - base source + final tests: exit 1, 10 failed / 26 passed (`red.log`)
  - fix: exit 0, 36/36 (`green.log`)
  - with `|| Boolean(pending)` removed: the 2 pending-edit guards fail (`mutation-pending.log`); restored afterwards
- `pnpm exec vitest run`: exit 0, 249 files, 2407 tests (`full.log`)
- `pnpm exec tsc --noEmit --skipLibCheck`: exit 0 (`tsc.log`); `pnpm exec biome check <changed .tsx>`: exit 0 (`biome.log`); `git diff --check HEAD~1`: exit 0
- Running app: `drive.js <ui-url> <label> <outdir>` (backend :8081, fresh data dir; base UI from a throwaway worktree, since removed). Results in `browser-before.json` / `browser-after.json`:
  - before: checkbox enabled and ticks, 1 UpdateMemo, 1 editor, viewer buttons Close/Edit/Zoom, menu Select/Restore/Delete
  - after: checkbox disabled and unticked, 0 UpdateMemo, 0 editors, viewer buttons Close/Zoom, same menu
  - Screenshots `{before,after}-{checkbox,doubleclick,drawing}.png`. The drawing ones are nearly black (the viewer's controls are barely visible), so use the button lists for that claim.
  - `Incorrect locale information provided` page errors appeared on base too (noted, not investigated).

## Open questions
- Should comments under an archived memo be frozen? Maintainer's call; they are still editable (code reading, not run).
- Should the server reject writes to archived memos? A tab with stale data, or a queued outbox edit (outbox-drain.ts), can still write. UNVERIFIED (code reading only).
- UNVERIFIED: an active audio recording's survival, and unapplied strokes in the editor's own drawing sheet, when the editor unmounts on archive (the latter expected lost).
- Not browser-checked: instance admin who is not the creator, the detail page, image annotation (covered or partly covered by component tests: admin and annotation yes; no detail-page-specific test, it renders the same MemoView).

## Failed attempts
- First view-test harness mocked nonexistent `@/lib/offline`, so the pending-edit guard passed vacuously; fixed to `@/hooks/useOutbox` and proven by mutation.
- Symlinked `node_modules` in the base worktree: `pnpm exec` tried to purge and reinstall (aborted, no TTY); two vite servers sharing `.vite` corrupted each other's dep cache ("Outdated Optimize Dep", error page). Use `node_modules/.bin/vite` and one UI at a time.
- `pkill -f "vite --port"` did not match `vite.js --port`; a stale server held :3002 and gave 404s. Killed by PID.
- Demo script first used `/api/v1/` (410; the API is `/api/`).

## Next stage must
Judge a044e4fe1 cold: rerun the loop and full suite; check Restore/Delete and batch selection, and the two reviewer notes above. `git worktree list` shows this worktree as "prunable" (host/sandbox path mismatch); do not run `git worktree prune`.

## Stage output
**Loop command** (web/): `pnpm exec vitest run tests/memo-view-archived.test.tsx tests/memo-editor-view.test.tsx tests/drawing-viewer.test.tsx`
**Red on base:** `red.log` (10 failed). **Green after fix:** `green.log` (36 passed).
**Root cause:** web/src/hooks/useCanManageMemo.ts:11-16 ignores `memo.state` for the creator and instance admin. MemoEditor.tsx (`MemoEditorView`) used it directly for task toggles; MemoView.tsx:62 derived `readonly` from it, which gated double-click edit, drawing edit and image annotation. DrawingViewer's save never looked at memo state.
**Committed change:** a044e4fe1 `fix(web): keep an archived memo's body read-only until restored` (8 files, +187/-11). Not pushed.
