import { create } from "@bufbuild/protobuf";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import MemoView from "@/components/MemoView/MemoView";
import { useMemoViewContext } from "@/components/MemoView/MemoViewContext";
import type { MemoViewHandle } from "@/components/MemoView/types";
import { State } from "@/types/proto/api/common_pb";
import { MemoSchema } from "@/types/proto/api/memo_service_pb";
import { User_Role } from "@/types/proto/api/user_service_pb";

// The card with its real body; the editor, gallery and image viewer report what they were offered.
const mocks = vi.hoisted(() => ({
  currentUser: undefined as unknown,
  pending: undefined as unknown,
}));

vi.mock("@/hooks/useCurrentUser", () => ({ default: () => mocks.currentUser }));
vi.mock("@/contexts/MentionResolutionContext", () => ({ useResolvedUser: () => undefined }));
vi.mock("@/hooks/useDevicePreferences", () => ({ useDevicePreferences: () => ({ doubleClickEdit: true }) }));
vi.mock("@/contexts/SpaceContext", () => ({ useSpaceRole: () => undefined }));
vi.mock("@/hooks/useOutbox", () => ({ usePendingMemo: () => mocks.pending }));
vi.mock("@/contexts/MemoBlurContext", () => ({ useMemoBlur: () => ({ hidden: false }) }));
vi.mock("@/components/MemoView/components", async () => ({
  MemoBody: (await import("@/components/MemoView/components/MemoBody")).default,
  MemoCommentListView: () => null,
  MemoHeader: function Header() {
    return <div data-testid="header" data-readonly={String(useMemoViewContext().readonly)} />;
  },
  MemoParentStripView: () => null,
  MemoPinnedMark: () => null,
  SyncFailureNotice: () => null,
}));
vi.mock("@/components/MemoEditor/MemoEditor", () => ({
  MemoEditor: ({ mode, onDoubleClick }: { mode?: string; onDoubleClick?: React.MouseEventHandler }) =>
    mode === "edit" ? <div data-testid="editor" /> : <button type="button" data-testid="text" onDoubleClick={onDoubleClick} />,
}));
vi.mock("@/components/MemoMetadata", () => ({
  AttachmentGallery: ({ drawings, onImagePreview }: { drawings: { canEdit: boolean }; onImagePreview: (url: string) => void }) => (
    <button type="button" data-testid="gallery" data-can-edit={String(drawings.canEdit)} onClick={() => onImagePreview("/a.png")} />
  ),
  MemoMetadataRows: () => null,
}));
vi.mock("@/components/MemoReactionListView", () => ({ MemoReactionListView: () => null }));
vi.mock("@/components/PreviewImageDialog", () => ({
  default: ({ drawingContext }: { drawingContext: { canEdit: boolean } }) => (
    <div data-testid="viewer" data-can-edit={String(drawingContext.canEdit)} />
  ),
}));

const memo = (state: State) => create(MemoSchema, { name: "memos/1", creator: "users/owner", content: "Text", state });

const renderCard = (state: State) => {
  const ref = createRef<MemoViewHandle>();
  const card = (next: State) => (
    <MemoryRouter>
      <MemoView ref={ref} memo={memo(next)} />
    </MemoryRouter>
  );
  const view = render(card(state));
  return { ref, setState: (next: State) => view.rerender(card(next)) };
};

const doubleClickText = () => fireEvent.doubleClick(screen.getByTestId("text"));

describe.each([
  ["creator", { name: "users/owner" }],
  ["instance admin", { name: "users/admin", role: User_Role.ADMIN }],
])("an archived memo's card, for its %s", (_, currentUser) => {
  beforeEach(() => {
    mocks.currentUser = currentUser;
    mocks.pending = undefined;
  });

  it("opens no editor on double-click or on request", () => {
    const { ref } = renderCard(State.ARCHIVED);
    doubleClickText();
    act(() => ref.current?.openEditor());
    expect(screen.queryByTestId("editor")).not.toBeInTheDocument();
  });

  it("offers no drawing edit or image annotation", async () => {
    renderCard(State.ARCHIVED);
    expect(screen.getByTestId("gallery")).toHaveAttribute("data-can-edit", "false");
    fireEvent.click(screen.getByTestId("gallery"));
    expect(await screen.findByTestId("viewer")).toHaveAttribute("data-can-edit", "false");
  });

  it("closes an open editor when the memo is archived", () => {
    const { setState } = renderCard(State.NORMAL);
    doubleClickText();
    expect(screen.getByTestId("editor")).toBeInTheDocument();
    setState(State.ARCHIVED);
    expect(screen.queryByTestId("editor")).not.toBeInTheDocument();
  });

  // Restore and Delete live in the menu, which `readonly` would take away.
  it("stays manageable, and writable again once restored", () => {
    const { setState } = renderCard(State.ARCHIVED);
    expect(screen.getByTestId("header")).toHaveAttribute("data-readonly", "false");
    setState(State.NORMAL);
    expect(screen.getByTestId("gallery")).toHaveAttribute("data-can-edit", "true");
    doubleClickText();
    expect(screen.getByTestId("editor")).toBeInTheDocument();
  });

  it("keeps the way into an edit still waiting to be sent", () => {
    mocks.pending = { memo: memo(State.ARCHIVED) };
    const { ref } = renderCard(State.ARCHIVED);
    act(() => ref.current?.openEditor());
    expect(screen.getByTestId("editor")).toBeInTheDocument();
  });
});
