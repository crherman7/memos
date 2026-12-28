# verify handoff
Status: passed: a044e4fe1 meets AC-1..AC-7; no defects found in the candidate.

## Summary
passed. a044e4fe1 verified cold: full vitest 2407/2407, tsc and biome clean; new tests fail on base source (10 failed / 26 passed). In a real browser an archived memo's body is read-only for its non-admin creator (Archived and detail pages) and for an instance admin who is not the creator (detail page): checkbox disabled, no UpdateMemo, no editor on double-click, no drawing Edit, no image Markup. Restore/Delete/Select and batch Restore still offered; after Restore the body is writable again. Archiving live closes the inline editor (draft returns on restore) and an open drawing sheet refuses to save. No defects. For the PR reviewer (both out of scope by grill, confirmed here at runtime): (1) a comment under an archived memo stays editable (checkbox enabled, double-click opens an editor), although the issue says comments "cannot be ... edited"; (2) the server still accepts content updates to an archived memo (PATCH returns 200).

## Intent
Independently check that an archived memo's body is read-only in the web UI until restored, without breaking Restore, Delete, batch selection, NORMAL memos or unsent edits.

## Decisions
| decision | source | how to reverse | cost to reverse |
|---|---|---|---|
| Comment editability is a reviewer note, not a repair finding | grill: "comment cards under an archived memo stay editable"; issue expects "an archived memo's body is read-only". Rejected: failing the candidate (pre-existing behaviour, deliberately scoped out). A maintainer may disagree | send to repair: pass parent state to comment cards | low |
| Server acceptance is a reviewer note | grill: "No server change" | add a server check | medium |
| Red check on a /tmp copy of web/ with the 4 base source files, not a git worktree | avoids touching repo git metadata (diagnose noted a "prunable" worktree) | n/a | low |

## Constraints
- `useCanManageMemo` and `readonly` stay "may manage", not folded with archive state.

## Files
Read: the full diff ce2bd2cc..a044e4fe1; web/src/components/MemoView/{MemoView.tsx:60-135,components/MemoBody.tsx,components/MemoHeader.tsx:100-250,hooks/useMemoHandlers.ts}; pages/MemoDetail.tsx:95-215. Modified: none (git status clean).

## Evidence
Sandbox Node v22.24.0 (repo wants >=24). Commands run in web/; logs in this directory.
- `pnpm exec tsc --noEmit --skipLibCheck`: exit 0 (tsc.log)
- `pnpm exec biome check <changed .tsx>`: exit 0 (biome.log)
- `pnpm exec vitest run`: exit 0, 2407/2407 (full.log)
- `git diff --check ce2bd2cc..HEAD`: exit 0
- Red check, `vitest run` of memo-view-archived, memo-editor-view, drawing-viewer against base source: exit 1, 10 failed / 26 passed (red.log)
- Browser: backend `go run -buildvcs=true ./cmd/memos --port 8081` (fresh data), `vite --port 3001`; `node drive.js` (browser.log) and `node drive2.js` (browser2.log). drive.js stopped at its comment section (timeout: the script used a nonexistent comments endpoint); drive2.js redid that section correctly. Screenshots *.png here.
- Not run: `pnpm build`, `test:offline`, Go tests (no Go or offline/service-worker change).

## Open questions
- Freeze comments under archived memos? Reject archived writes on the server? Maintainer's call.
- UNVERIFIED: queued outbox edit replayed onto a memo archived meanwhile; audio recording or unapplied editor strokes when the editor unmounts.
- Space-admin and pending-outbox behaviour checked by unit tests only.
- `Incorrect locale information provided` page errors appear in the headless browser (diagnose saw them on base too; not re-checked here).

## Failed attempts
- First comment probe posted to /api/{memo}/comments (404). Comments are created with `parent` on POST /api/memos.

## Next stage must
Publish with the two reviewer notes in the PR description.

## Stage output
**Verdict: passed.**

| AC | result | probe | observed |
|---|---|---|---|
| AC-1 task toggle | pass | browser: creator (Archived, detail), admin (detail) | disabled, stays unchecked, 0 UpdateMemo, server content unchanged |
| AC-2 double-click | pass | same, "double-click to edit" on | 0 editors |
| AC-3 drawing/annotation | pass | same | drawing viewer: Close, Zoom only; photo viewer: no Markup (NORMAL control shows Markup) |
| AC-4 refused drawing save | pass | browser: archive while sheet open, Save; unit tests | "The destination is unavailable.", 0 UpdateMemo, attachments unchanged; no-upload covered by drawing-viewer.test.tsx |
| AC-5 open editor on archive | pass | browser: type, archive via API | editor closes, server content unchanged, editor and typed draft return on restore |
| AC-6 menu and batch | pass | browser | creator menu Select/Restore/Delete; admin menu Restore/Delete; selection bar shows "1 selected", Restore, delete (not executed) |
| AC-7 NORMAL, restore | pass | browser Restore via menu; full suite | checkbox saves "- [x]", editor opens, drawing Edit back; Space admin and pending edit by unit tests |

Findings (defects): none.
