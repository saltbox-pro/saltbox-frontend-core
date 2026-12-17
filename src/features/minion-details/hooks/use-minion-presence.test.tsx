import { publish, UiEvent } from "@saltbox/saltbox-frontend-common";
import { act } from "react";
import { createRoot } from "react-dom/client";

import { fetchMinionPresence } from "../api/fetch-minion-presence";

import { useMinionPresence } from "./use-minion-presence";

jest.mock("../api/fetch-minion-presence", () => ({
  fetchMinionPresence: jest.fn(async () => ({ start: new Date(0), end: new Date(), periods: [] })),
}));

it("loads the selected week without polling or reloading on visibility changes", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  jest.useFakeTimers();
  const root = createRoot(document.createElement("div"));
  const past = new Date(2026, 9, 26);

  function Chart({ week }: { week?: Date }) {
    useMinionPresence("id", "client", "root", week);
    return null;
  }

  try {
    await act(async () => root.render(<Chart />));
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
      await jest.advanceTimersByTimeAsync(120_000);
    });
    expect(fetchMinionPresence).toHaveBeenCalledTimes(1);
    await act(async () => {
      publish(UiEvent.MinionDataRefreshed, { minionId: "client" });
    });
    expect(fetchMinionPresence).toHaveBeenCalledTimes(2);
    await act(async () => root.render(<Chart key="past" week={past} />));
    await act(async () => jest.advanceTimersByTimeAsync(120_000));
    expect(fetchMinionPresence).toHaveBeenCalledTimes(3);
    expect(fetchMinionPresence).toHaveBeenLastCalledWith("id", "root", past);
  } finally {
    act(() => root.unmount());
    jest.useRealTimers();
  }
});
