import { publish, UiEvent } from "@saltbox/saltbox-frontend-common";
import { act, renderHook, waitFor } from "@testing-library/react";

import { apiCoreStore } from "saltbox-core/store";

import type { MinionDetailsDrawerOpenParams } from "../types";

import { useMinionDetailsDrawer } from "./use-minion-details-drawer";

jest.mock("saltbox-core/features/minion-details", () =>
  jest.requireActual("saltbox-core/features/minion-details/hooks/use-on-minion-data-refreshed")
);
jest.mock("saltbox-core/store", () => ({
  apiCoreStore: {
    minionsApi: {
      minionGet: jest.fn(async ({ mid }) => ({ id: mid, minion_id: mid })),
    },
  },
}));

it("mounts tabs after opening, keeps them through closing and ignores a stale close", async () => {
  const { result, rerender } = renderHook(
    (arg: MinionDetailsDrawerOpenParams | null) =>
      useMinionDetailsDrawer({ isOpened: !!arg, openedArg: arg }),
    { initialProps: null }
  );
  const showClient = async (id: string) => {
    rerender({ slug: "root", minionId: id, innerId: id });
    await waitFor(() => expect(result.current.minion?.id).toBe(id));
  };

  await showClient("first");
  const afterOpenChange = result.current.afterOpenChange;
  expect(result.current.minion?.id).toBe("first");
  expect(result.current.hasData).toBe(false);
  act(() => afterOpenChange(true));
  expect(result.current.hasData).toBe(true);

  rerender(null);
  expect(result.current.hasData).toBe(true);
  expect(apiCoreStore.minionsApi?.minionGet).toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({ signal: expect.objectContaining({ aborted: true }) })
  );
  expect(result.current.minion?.id).toBe("first");
  expect(result.current.slug).toBe("root");
  expect(result.current.resolvedDisplayId).toBe("first");

  await showClient("second");
  act(() => afterOpenChange(false));
  expect(result.current.minion?.id).toBe("second");
  expect(result.current.resolvedInnerId).toBe("second");

  rerender(null);
  act(() => result.current.afterOpenChange(false));
  expect(result.current.minion).toBeNull();
  expect(result.current.slug).toBeNull();
  expect(result.current.hasData).toBe(false);
  expect(result.current.minionLoad.status).toBe("idle");

  await showClient("third");
  expect(result.current.hasData).toBe(false);
  act(() => result.current.afterOpenChange(true));
  expect(result.current.hasData).toBe(true);
  await showClient("fourth");
  expect(result.current.minion?.id).toBe("fourth");
  expect(result.current.hasData).toBe(true);
});

it.each(["", "first"])(
  "queues refreshes until the first response for display ID '%s'",
  async (minionId) => {
    const arg = { slug: "root", innerId: "first", minionId, fromLink: !minionId };
    renderHook(() => useMinionDetailsDrawer({ isOpened: true, openedArg: arg }));
    await act(async () => {
      publish(UiEvent.MinionDataRefreshed, { minionId: "first" });
      publish(UiEvent.MinionDataRefreshed, { minionId: "other" });
      expect(apiCoreStore.minionsApi?.minionGet).toHaveBeenCalledTimes(1);
    });
    expect(apiCoreStore.minionsApi?.minionGet).toHaveBeenCalledTimes(2);
  }
);
