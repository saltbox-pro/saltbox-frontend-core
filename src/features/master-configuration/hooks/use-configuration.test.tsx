import {
  type ConfigurationUpdate,
  type MasterConfigurationView,
  MastersApi,
} from "@saltbox/saltbox-core-api-client-next";
import { act } from "react";
import { createRoot } from "react-dom/client";

import { useConfiguration } from "./use-configuration";

it("submits once during a background read and ignores its late response", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  jest.useFakeTimers();
  const api = new MastersApi();
  const initial: MasterConfigurationView = {
    revision: 1,
    editable: true,
    checked_at: null,
    confirmed_at: null,
    stale: false,
    error: null,
    salt_version: null,
    bridge_version: null,
    parameters: [],
  };
  const change: ConfigurationUpdate = {
    action: "save",
    revision: 1,
    operation_id: "00000000-0000-4000-8000-000000000001",
    changes: [{ section: "salt", name: "loop_interval", value: 75 }],
  };
  let finishRead: (value: MasterConfigurationView) => void;
  const delayedRead = new Promise<MasterConfigurationView>((resolve) => {
    finishRead = resolve;
  });
  const read = jest
    .spyOn(api, "masterConfigurationGet")
    .mockResolvedValueOnce(initial)
    .mockReturnValueOnce(delayedRead);
  const write = jest
    .spyOn(api, "masterConfigurationUpdate")
    .mockResolvedValue({ ...initial, revision: 2 });
  let state: ReturnType<typeof useConfiguration>;
  function Probe() {
    state = useConfiguration(api, "lab", true);
    return null;
  }

  const root = createRoot(document.createElement("div"));
  try {
    await act(async () => root.render(<Probe />));
    act(() => jest.advanceTimersByTime(60000));
    expect(read).toHaveBeenCalledTimes(2);
    expect(state.busy).toBe(false);
    await act(async () => {
      await Promise.all([state.submit(change), state.submit(change)]);
    });
    expect(write).toHaveBeenCalledTimes(1);
    expect(write.mock.calls[0][0]).toEqual({ master_id: "lab", ConfigurationUpdate: change });
    expect((read.mock.calls[1][1] as RequestInit).signal.aborted).toBe(true);
    await act(async () => finishRead(initial));
    expect(state.data?.revision).toBe(2);
    expect(state.busy).toBe(false);
  } finally {
    act(() => root.unmount());
    jest.useRealTimers();
  }
});
