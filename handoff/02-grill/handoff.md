# grill handoff
Status: passed: 7 questions settled or defaulted, none irreversible; path `diagnose`.

## Summary
passed, path `diagnose`; 7 questions: 2 changed-plan, 1 confirmed, 4 reversible defaults, 0 blocking. Web-only fix: add `memo.state === State.ARCHIVED` denial to body writes (task toggle MemoEditor.tsx:147; `canOpenEditor` MemoView.tsx:63, keeping `|| Boolean(pending)`; drawing/annotation `canEdit` MemoBody.tsx:87 and MemoView.tsx:238). Leave `useCanManageMemo` and `readonly` alone (Restore/Delete/selection depend on them). New from grill: `DrawingViewer.saveEdit` should also refuse when the refetched memo is ARCHIVED (DrawingViewer.tsx:72-99), and the pending-outbox exception must survive. Use the deny form: `=== NORMAL` breaks stateless test fixtures. An open inline editor closes, draft kept. For the PR reviewer: (1) comment cards under an archived memo stay editable, although the issue says comments "cannot be ... edited" (only creation is blocked in code); (2) the server still accepts updates to archived memos, including a queued outbox edit replayed after a lost create reply.

## Intent
Settle every question that changes what gets built for "archived memos can still be edited from the card body", so the next stage can reproduce and fix it without breaking Restore, Delete or batch selection.

## Decisions
| decision | source | how to reverse | cost to reverse |
|---|---|---|---|
| Comment cards under an archived parent are out of scope; the rule keys on the memo's own state | issue: "an archived memo's body is read-only"; archiving does not cascade (memo_service.go:455-457). Rejected: passing parent state to comment cards (no source requires it; code allows these edits in UI and server) | pass the parent's state from MemoCommentSection.tsx:116 and add it to the same gates | low |
| No server change | issue: "the card body should ignore ..."; store/memo.go:375 allows ARCHIVED; import REPLACE writes archived memos (user_service_memo_import.go:303-328). Rejected: rejecting in the store (breaks import tests) or in handlers (public API behaviour change) | add a handler-level check in a later change | medium |
| Archive while inline editor is open: editor unmounts, draft kept | existing lost-permission behaviour, MemoView.tsx:62-64; useAutoSave flushes on unmount. Rejected: keep it saveable; call onCancel (discards the draft) | gate only entry points instead of `canOpenEditor` | low |
| Pending outbox exception kept: `(!readonly && !isArchived) \|\| Boolean(pending)` | MemoView.tsx:60-63 comment; pending card has no Restore (MemoHeader.tsx:95). Rejected: blocking it (strands an unsent edit) | drop the `\|\| Boolean(pending)` for archived | low |
| `saveEdit` checks the refetched memo's state | issue: "ignore ... drawing edits while the memo is archived"; DrawingViewer.tsx:75 already rechecks ownership on the fresh copy. Rejected: relying on `canEdit` only (stale cache can save) | remove the two state checks | low |
| Deny form `State.ARCHIVED`, separate from `useCanManageMemo` | MemoView.tsx:59, MemoReactionListView.tsx:18; fixtures without state (memo-editor-view.test.tsx:40). Rejected: `=== NORMAL`; changing the hook (MemoActionMenu.tsx:127 loses Restore/Delete) | swap the expression | low |

Relied on from triage: "Body writability needs its own state check." No deviation. Triage's UNVERIFIED comment-card claim is now confirmed by code reading: comment cards are editable.

## Constraints
- `useCanManageMemo` and `readonly` stay unchanged: Restore/Delete/Select menu (MemoActionMenu.tsx:127-147), selection (MemoView.tsx:259), `tabIndex` (MemoView.tsx:215).
- NORMAL, pending-outbox and Space-admin behaviour unchanged.
- No proto, schema, auth or server changes; no new dependencies; reactions untouched.
- Never close the editor through `onCancel` on archive (EditSession discards the edit draft).

## Files
Read (nothing modified in the worktree):
- web/src/hooks/useCanManageMemo.ts:8-17: cause
- web/src/components/MemoView/MemoView.tsx:55-300: readonly, canOpenEditor, drawingContext, selectable
- web/src/components/MemoView/components/MemoBody.tsx:50-90: editor, gallery drawings
- web/src/components/MemoView/hooks/useMemoHandlers.ts:25-40: double-click
- web/src/components/MemoEditor/MemoEditor.tsx:105-200, README.md: view mode
- web/src/components/DrawingSheet/DrawingViewer.tsx:60-160: save path
- web/src/components/MemoMetadata/Attachment/AttachmentListView.tsx:262-298: viewer gets live `canEdit`
- web/src/components/MemoCommentSection.tsx: comment cards are plain MemoView
- web/tests/drawing-viewer.test.tsx:90-100, memo-detail-sidebar.test.tsx:228-252

## Evidence
- `git rev-parse HEAD` = ce2bd2cc (base); `git status --short` empty.
- Seven fresh read-only Explore answerers, two rounds; prompts and final answers in `answers/q1.md`-`q7.md`. Their claims are from code reading; none ran tests.
- No tests run at this stage. Sandbox `node -v` = v22.24.0 (repo wants 24; triage's probe still ran).
- Reproduction: `../01-triage/probe.test.tsx` and `probe.log` (exit 1).

## Open questions
- Should comments under an archived memo be frozen? Maintainer's call; defaulted to no.
- Should the server reject writes to archived memos? Defaulted to no change here.
- UNVERIFIED (code reading only): an unsent outbox edit is replayed with `UpdateMemo` onto a memo archived meanwhile (outbox-drain.ts:181-247). Not addressed.
- UNVERIFIED: a stale inline editor (no live refresh yet) can still save to an archived memo. Accepted as part of having no server check.
- UNVERIFIED: an active audio recording's survival when the editor unmounts; unapplied strokes in the editor's own drawing sheet are lost when it unmounts.

## Failed attempts
None.

## Next stage must
Turn the probe into a failing test, implement the brief below, run the listed checks, and see the change in the running app (before/after screenshots per factory conventions). Carry the decision rows into the log, including the two reviewer notes.

## Stage output
### Decision log
| # | question | outcome | answer or default | source | how to reverse | cost |
|---|---|---|---|---|---|---|
| 1 | Are comment cards under an archived memo read-only? | unknown-reversible | No; only the memo's own state counts. Issue's "cannot be created or edited" holds only for creation | answers/q1.md; MemoCommentSection.tsx:35,116; memo_service_comments.go:33 | pass parent state to comment cards | low |
| 2 | Should the server reject updates to archived memos? | unknown-reversible | No server change | answers/q2.md; store/memo.go:375; user_service_memo_import.go:303-328 | add handler check later | medium |
| 3 | Editor/sheet already open when memo becomes archived? | unknown-reversible | Inline editor unmounts, draft kept, may reappear on restore; viewer sheet stays open and refuses save | answers/q3.md; MemoView.tsx:62-64 | gate entry points only | low |
| 4 | Which body write paths reach an archived memo, and what depends on `readonly`? | confirmed | Double-click, task toggle, drawing edit, image annotation, open editor. Menu, sidebar, comment-create are already gated. Separate condition; leave hook and `readonly` | answers/q4.md | n/a | low |
| 5 | Does a pending outbox item need special treatment? | changed-plan | Yes: an ARCHIVED server memo can carry a pending item (lost create reply); keep the pending editor route | answers/q5.md; MemoView.tsx:61-63; outbox-drain.ts:181-215 | gate pending too | low |
| 6 | Deny (`=== ARCHIVED`) or allow (`=== NORMAL`)? | unknown-reversible | Deny; code uses both, no shared helper; NORMAL breaks stateless fixtures | answers/q6.md | swap expression | low |
| 7 | Does an open drawing viewer see `canEdit=false`, and does `saveEdit` need its own check? | changed-plan | `canEdit` is live and checked at save; also check the refetched memo's state | answers/q7.md; DrawingViewer.tsx:72-99 | remove check | low |

**Counts:** 7 asked; changed-plan 2, confirmed 1, unknown-reversible 4, unknown-irreversible 0.

### Updated brief
**Goal.** An archived memo's own body is read-only until restored (web UI).

**Changes** (deny on `memo.state === State.ARCHIVED`):
1. `MemoEditor.tsx` `MemoEditorView`: pass `onTaskToggle` only when `canManage` and not archived.
2. `MemoView.tsx:63`: `canOpenEditor = (!readonly && !isArchived) || Boolean(pending)`. This covers `openEditor`, double-click (it calls `openEditor`) and closes an open editor. Optionally also pass `readonly || isArchived` to `useMemoHandlers` so double-click keeps native text selection.
3. `MemoBody.tsx:87` and `MemoView.tsx:238`: drawing/annotation `canEdit` false when archived (`isArchived` is in the view context).
4. `DrawingViewer.tsx` `saveEdit`: throw the existing `DrawingActionError("editor.drawing.unavailable")` if `current.state` (line ~75) or `fresh.state` (line ~98) is ARCHIVED.
5. Docs: `MemoEditor/README.md` view-mode line ("anyone who can manage the memo can tick tasks") and the `MemoEditor` doc comment: not while archived.

**Acceptance criteria** (creator and instance admin; Archived page and detail page)
- AC-1: task checkboxes are not interactive and no `UpdateMemo` is sent.
- AC-2: with "Double-click to edit" on, double-click opens no editor.
- AC-3: drawings open view-only (no Edit); images offer no annotation.
- AC-4: a drawing save is refused, with no upload, when the memo is archived (flag or refetched copy).
- AC-5: an inline editor open when the memo becomes archived closes without discarding its draft.
- AC-6: the menu still offers Restore and Delete; batch selection on Archived still works.
- AC-7: NORMAL memos behave as before, including Space admins and pending outbox edits; restore makes the body writable again.

**Tests** (web/tests/): task toggle in memo-editor-view.test.tsx; double-click and drawing `canEdit` at `MemoView`/`MemoBody` level (no existing double-click test through MemoView); refused save in drawing-viewer.test.tsx; menu already covered by memo-action-menu.test.tsx:128.

**Checks** (in web/): `pnpm exec vitest run`, `pnpm exec tsc --noEmit --skipLibCheck`, `pnpm exec biome check <files>`.

**Out of scope:** comment cards, server enforcement, outbox replay, reactions, proto/schema/auth.

### Path
`diagnose`: a bug with a recorded, red-capable reproduction (01-triage/probe.test.tsx); no spec needed.
