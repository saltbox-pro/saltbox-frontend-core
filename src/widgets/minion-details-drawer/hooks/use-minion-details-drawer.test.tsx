import { publish, UiEvent } from "@saltbox/saltbox-frontend-common";
import { act } from "react";
import { createRoot } from "react-dom/client";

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
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const root = createRoot(document.createElement("div"));
  let drawer!: ReturnType<typeof useMinionDetailsDrawer>;
  function Probe({ arg }: { arg: MinionDetailsDrawerOpenParams | null }) {
    drawer = useMinionDetailsDrawer({ isOpened: !!arg, openedArg: arg });
    return null;
  }
  const render = async (id: string | null) => {
    const arg = id ? { slug: "root", minionId: id, innerId: id } : null;
    await act(async () => root.render(<Probe arg={arg} />));
  };

  try {
    await render("first");
    const afterOpenChange = drawer.afterOpenChange;
    expect(drawer.minion?.id).toBe("first");
    expect(drawer.hasData).toBe(false);
    act(() => afterOpenChange(true));
    expect(drawer.hasData).toBe(true);

    await render(null);
    expect(drawer.hasData).toBe(true);
    expect(apiCoreStore.minionsApi?.minionGet).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ signal: expect.objectContaining({ aborted: true }) })
    );
    expect(drawer.minion?.id).toBe("first");
    expect(drawer.slug).toBe("root");
    expect(drawer.resolvedDisplayId).toBe("first");

    await render("second");
    act(() => afterOpenChange(false));
    expect(drawer.minion?.id).toBe("second");
    expect(drawer.resolvedInnerId).toBe("second");

    await render(null);
    act(() => drawer.afterOpenChange(false));
    expect(drawer.minion).toBeNull();
    expect(drawer.slug).toBeNull();
    expect(drawer.hasData).toBe(false);
    expect(drawer.minionLoad.status).toBe("idle");

    await render("third");
    expect(drawer.hasData).toBe(false);
    act(() => drawer.afterOpenChange(true));
    expect(drawer.hasData).toBe(true);
    await render("fourth");
    expect(drawer.minion?.id).toBe("fourth");
    expect(drawer.hasData).toBe(true);
  } finally {
    act(() => root.unmount());
  }
});

it.each(["", "first"])(
  "queues refreshes until the first response for display ID '%s'",
  async (minionId) => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    const root = createRoot(document.createElement("div"));
    const arg = { slug: "root", innerId: "first", minionId, fromLink: !minionId };
    function Probe() {
      useMinionDetailsDrawer({ isOpened: true, openedArg: arg });
      return null;
    }

    try {
      jest.clearAllMocks();
      act(() => root.render(<Probe />));
      await act(async () => {
        publish(UiEvent.MinionDataRefreshed, { minionId: "first" });
        publish(UiEvent.MinionDataRefreshed, { minionId: "other" });
        expect(apiCoreStore.minionsApi?.minionGet).toHaveBeenCalledTimes(1);
      });
      expect(apiCoreStore.minionsApi?.minionGet).toHaveBeenCalledTimes(2);
    } finally {
      act(() => root.unmount());
    }
  }
);
