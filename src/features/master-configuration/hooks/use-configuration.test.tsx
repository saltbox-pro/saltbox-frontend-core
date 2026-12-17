import { type MasterConfigurationView, MastersApi } from "@saltbox/saltbox-core-api-client";
import { act } from "react";
import { createRoot } from "react-dom/client";

import { change, initial, savedConfiguration } from "../test/configuration-fixtures";

import { useConfiguration } from "./use-configuration";

it("submits once during a background read and ignores its late response", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const api = new MastersApi();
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
    act(() => {
      state.retry();
    });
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
  }
});

it("keeps a write in flight through tab and API changes", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const first = new MastersApi();
  const second = new MastersApi();
  const saved = { ...initial, revision: 2 };
  jest.spyOn(first, "masterConfigurationGet").mockResolvedValue(initial);
  jest.spyOn(second, "masterConfigurationGet").mockResolvedValue(saved);
  const retry = jest.spyOn(second, "masterConfigurationUpdate").mockResolvedValue(saved);
  let finish: (data: MasterConfigurationView) => void;
  const delayed = new Promise<MasterConfigurationView>((resolve) => {
    finish = resolve;
  });
  const write = jest.spyOn(first, "masterConfigurationUpdate").mockReturnValue(delayed);
  let state: ReturnType<typeof useConfiguration>;
  function Probe({ api, active }: { api: MastersApi; active: boolean }) {
    state = useConfiguration(api, "lab", active);
    return null;
  }
  const root = createRoot(document.createElement("div"));
  try {
    await act(async () => root.render(<Probe api={first} active />));
    act(() => {
      state.submit(change);
    });
    await act(async () => root.render(<Probe api={first} active={false} />));
    await act(async () => root.render(<Probe api={second} active />));
    expect(state.busy).toBe(true);
    await act(async () => {
      await state.submit(change);
    });
    expect(retry).not.toHaveBeenCalled();
    expect(write.mock.calls[0][1]).toBeUndefined();
    await act(async () => finish(saved));
    expect(state.busy).toBe(false);
    expect(state.data?.revision).toBe(2);
  } finally {
    act(() => root.unmount());
  }
});

it("blocks writes after a failed read and reconciles a lost update on retry", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const api = new MastersApi();
  const next = { ...change, revision: 2, edit_token: "new", operation_id: "next" };
  jest
    .spyOn(api, "masterConfigurationGet")
    .mockResolvedValueOnce(initial)
    .mockResolvedValueOnce(initial)
    .mockRejectedValueOnce(new Error())
    .mockResolvedValue(savedConfiguration);
  jest.spyOn(api, "masterConfigurationRefresh").mockRejectedValue(new Error());
  const write = jest
    .spyOn(api, "masterConfigurationUpdate")
    .mockRejectedValueOnce(new Error())
    .mockResolvedValue({
      ...savedConfiguration,
      revision: 3,
      operation: { ...savedConfiguration.operation, operation_id: next.operation_id },
    });
  let state: ReturnType<typeof useConfiguration>;
  function Probe() {
    state = useConfiguration(api, "lab", true);
    return null;
  }
  const root = createRoot(document.createElement("div"));
  try {
    await act(async () => root.render(<Probe />));
    await act(async () => {
      await state.refresh();
    });
    expect(state.error).toBe("failed");
    expect(state.data?.editable).toBe(false);
    await act(async () => {
      await state.submit(change);
    });
    expect(write).not.toHaveBeenCalled();
    await act(async () => {
      await state.retry();
    });
    expect(state.data?.editable).toBe(true);
    await act(async () => {
      await state.submit(change);
    });
    expect(state.error).toBe("writeUnconfirmed");
    await act(async () => {
      await state.retry();
    });
    expect(state.data?.revision).toBe(2);
    await act(async () => {
      await state.submit(next);
    });
    expect(write).toHaveBeenCalledTimes(2);
    expect(state.data?.revision).toBe(3);
    expect(state.error).toBeUndefined();
  } finally {
    act(() => root.unmount());
  }
});

it("does not poll while idle and only reads the operation until it finishes", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  jest.useFakeTimers();
  const api = new MastersApi();
  const withStatus = (result: string) => ({
    ...savedConfiguration,
    operation: { ...savedConfiguration.operation, action: "save_apply", result },
  });
  const read = jest
    .spyOn(api, "masterConfigurationGet")
    .mockResolvedValueOnce(initial)
    .mockResolvedValueOnce(withStatus("unknown"))
    .mockResolvedValueOnce(withStatus("restarting"))
    .mockResolvedValue(withStatus("applied"));
  const refresh = jest.spyOn(api, "masterConfigurationRefresh").mockResolvedValue(initial);
  jest.spyOn(api, "masterConfigurationUpdate").mockResolvedValue(withStatus("sending"));
  let state: ReturnType<typeof useConfiguration>;
  function Probe() {
    state = useConfiguration(api, "lab", true);
    return null;
  }

  const root = createRoot(document.createElement("div"));
  try {
    await act(async () => root.render(<Probe />));
    await act(async () => jest.advanceTimersByTimeAsync(60000));
    expect(read).toHaveBeenCalledTimes(1);
    await act(async () => {
      await state.submit({ ...change, action: "save_apply" });
    });
    for (const result of ["unknown", "restarting", "applied"]) {
      await act(async () => jest.advanceTimersByTimeAsync(3000));
      expect(refresh).not.toHaveBeenCalled();
      expect(state.data?.operation?.result).toBe(result);
    }
    await act(async () => jest.advanceTimersByTimeAsync(60000));
    expect(read).toHaveBeenCalledTimes(4);
    expect(refresh).not.toHaveBeenCalled();
  } finally {
    act(() => root.unmount());
    jest.useRealTimers();
  }
});

it("expires the snapshot ten minutes after confirmation and unlocks only after refresh", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  jest.useFakeTimers();
  const api = new MastersApi();
  const snapshot = { ...initial, confirmed_at: new Date(Date.now() - 590000).toISOString() };
  const read = jest.spyOn(api, "masterConfigurationGet").mockResolvedValue(snapshot);
  const refresh = jest.spyOn(api, "masterConfigurationRefresh").mockImplementation(async () => ({
    ...initial,
    confirmed_at: new Date().toISOString(),
  }));
  const write = jest.spyOn(api, "masterConfigurationUpdate").mockResolvedValue(savedConfiguration);
  let state: ReturnType<typeof useConfiguration>;
  function Probe() {
    state = useConfiguration(api, "lab", true);
    return null;
  }
  const root = createRoot(document.createElement("div"));
  try {
    await act(async () => root.render(<Probe />));
    const submit = state.submit;
    await act(async () => jest.advanceTimersByTimeAsync(9999));
    expect(state.data?.editable).toBe(true);
    await act(async () => jest.advanceTimersByTimeAsync(1));
    expect(state.data?.stale).toBe(true);
    expect(state.data?.editable).toBe(false);
    await act(async () => {
      await submit(change);
    });
    expect(write).not.toHaveBeenCalled();
    expect(read).toHaveBeenCalledTimes(1);
    expect(refresh).not.toHaveBeenCalled();
    await act(async () => {
      await state.refresh();
    });
    expect(state.data?.editable).toBe(true);
    expect(state.data?.stale).toBe(false);
  } finally {
    act(() => root.unmount());
    jest.useRealTimers();
  }
});
