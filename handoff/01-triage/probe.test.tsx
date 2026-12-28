import { create } from "@bufbuild/protobuf";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";
import { MemoEditor } from "@/components/MemoEditor/MemoEditor";
import { memoKeys } from "@/hooks/useMemoQueries";
import { State } from "@/types/proto/api/common_pb";
import { MemoSchema } from "@/types/proto/api/memo_service_pb";

const api = vi.hoisted(() => ({ getMemo: vi.fn(), updateMemo: vi.fn() }));
vi.mock("@/connect", () => ({ memoServiceClient: api }));
vi.mock("@/hooks/useCurrentUser", () => ({ default: () => ({ name: "users/alice" }) }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ userTagsSetting: undefined }) }));
vi.mock("@/contexts/SpaceContext", () => ({ useSpaceRole: () => undefined }));
vi.mock("@/contexts/ViewContext", () => ({ useLinkPreviewEnabled: () => false }));
vi.mock("@/contexts/MemoFilterContext", async (o) => ({
  ...(await o<typeof import("@/contexts/MemoFilterContext")>()),
  useMemoFilterContext: () => ({ getFiltersByFactor: () => [], addFilter: vi.fn(), removeFilter: vi.fn() }),
}));
vi.mock("@/contexts/MentionResolutionContext", () => ({ useResolvedMentionUsernames: () => new Set<string>() }));
vi.mock("@/hooks/useNavigateTo", () => ({ default: () => vi.fn() }));

it("archived memo task checkbox is read-only", async () => {
  const memo = create(MemoSchema, { name: "memos/1", creator: "users/alice", state: State.ARCHIVED, content: "- [ ] Task" });
  api.getMemo.mockResolvedValue(memo);
  api.updateMemo.mockResolvedValue(memo);
  const client = new QueryClient();
  client.setQueryData(memoKeys.detail(memo.name), memo);
  const { container } = render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <MemoEditor name={memo.name} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  const box = await waitFor(() => {
    const el = container.querySelector<HTMLInputElement>("input.mbe-checkbox");
    expect(el).not.toBeNull();
    return el!;
  });
  fireEvent.mouseDown(box);
  await new Promise((r) => setTimeout(r, 200));
  console.log("disabled:", box.disabled, "updateMemo calls:", JSON.stringify(api.updateMemo.mock.calls.map((c) => c[0].memo.content)));
  expect(api.updateMemo).not.toHaveBeenCalled();
});
