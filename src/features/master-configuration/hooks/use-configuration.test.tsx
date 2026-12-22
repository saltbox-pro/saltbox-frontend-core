import { type MasterConfigurationView, MastersApi } from "@saltbox/saltbox-core-api-client";
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";

import { change, initial, savedConfiguration } from "../test/configuration-fixtures";

import { useConfiguration } from "./use-configuration";

async function renderProbe(root: Root, element: ReactElement) {
  // eslint-disable-next-line testing-library/no-unnecessary-act -- root.render is react-dom, not Testing Library
  await act(async () => root.render(element));
}

it.each(["release", "lost", "save"])("renews the editor and handles %s", async (mode) => {
  jest.useFakeTimers();
  const api = new MastersApi();
  jest.spyOn(api, "masterConfigurationGet").mockResolvedValue(initial);
  jest
    .spyOn(api, "masterConfigurationEdit")
    .mockResolvedValue({ session_id: "mine", _configuration: initial });
  const release = jest.spyOn(api, "masterConfigurationRelease").mockResolvedValue(undefined);
  const renew = jest.spyOn(api, "masterConfigurationRenew").mockResolvedValue(undefined);
  const send = jest.spyOn(api, "masterConfigurationUpdate").mockResolvedValue(savedConfiguration);
  let state: ReturnType<typeof useConfiguration>;
  function Probe() {
    state = useConfiguration(api, "lab", true);
    return null;
  }
  const root = createRoot(document.createElement("div"));
  try {
    await renderProbe(root, <Probe />);
    await act(async () => {
      await state.begin();
    });
    if (mode === "lost") renew.mockRejectedValue(new Error());
    await act(async () => {
      jest.advanceTimersByTime(30000);
    });
    expect(renew).toHaveBeenCalledTimes(1);
    expect(state.lost).toBe(mode === "lost");
    if (mode !== "release") {
      await act(async () => {
        await Promise.all([state.submit(change), state.submit(change)]);
      });
      expect(send).toHaveBeenCalledTimes(mode === "lost" ? 0 : 1);
    }
    if (mode === "save") {
      expect(send.mock.calls[0][0].ConfigurationUpdate.session_id).toBe("mine");
      expect(state.result).toBe("saved");
    }
  } finally {
    act(() => root.unmount());
    jest.useRealTimers();
  }
  expect(release).toHaveBeenCalledTimes(mode === "save" ? 0 : 1);
});

it.each(["saved", "applied", "unknown", "failed"] as const)(
  "expires only successful notifications after one minute without polling (%s)",
  async (result) => {
    jest.useFakeTimers();
    const api = new MastersApi();
    const read = jest.spyOn(api, "masterConfigurationGet").mockResolvedValue(initial);
    jest
      .spyOn(api, "masterConfigurationEdit")
      .mockResolvedValue({ session_id: "mine", _configuration: initial });
    jest.spyOn(api, "masterConfigurationUpdate").mockResolvedValue({ ...initial, result });
    let state: ReturnType<typeof useConfiguration>;
    function Probe() {
      state = useConfiguration(api, "lab", true);
      return null;
    }
    const root = createRoot(document.createElement("div"));
    try {
      await renderProbe(root, <Probe />);
      await act(async () => {
        await state.begin();
        await state.submit({ ...change, action: result === "saved" ? "save" : "save_apply" });
      });
      await act(async () => jest.advanceTimersByTimeAsync(59999));
      expect(state.result).toBe(result);
      await act(async () => jest.advanceTimersByTimeAsync(1));
      expect(state.result).toBe(result === "saved" || result === "applied" ? undefined : result);
      expect(read).toHaveBeenCalledTimes(1);
    } finally {
      act(() => root.unmount());
      jest.useRealTimers();
    }
  }
);

it("keeps the session and renewal deadline when the API client changes", async () => {
  jest.useFakeTimers();
  const first = new MastersApi();
  const next = new MastersApi();
  jest.spyOn(first, "masterConfigurationGet").mockResolvedValue(initial);
  jest
    .spyOn(first, "masterConfigurationEdit")
    .mockResolvedValue({ session_id: "mine", _configuration: initial });
  const release = jest.spyOn(first, "masterConfigurationRelease").mockResolvedValue(undefined);
  const read = jest.spyOn(next, "masterConfigurationGet").mockResolvedValue(initial);
  const renew = jest.spyOn(next, "masterConfigurationRenew").mockResolvedValue(undefined);
  const send = jest.spyOn(next, "masterConfigurationUpdate").mockResolvedValue(savedConfiguration);
  let state: ReturnType<typeof useConfiguration>;
  function Probe({ api }: { api: MastersApi }) {
    state = useConfiguration(api, "lab", true);
    return null;
  }
  const root = createRoot(document.createElement("div"));
  try {
    await renderProbe(root, <Probe api={first} />);
    await act(async () => {
      await state.begin();
    });
    act(() => {
      jest.advanceTimersByTime(29000);
    });
    await renderProbe(root, <Probe api={next} />);
    expect(release).not.toHaveBeenCalled();
    expect(read).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(renew).toHaveBeenCalledTimes(1);
    expect(renew.mock.calls[0][0].EditSessionSchema.session_id).toBe("mine");
    await act(async () => {
      await state.submit(change);
    });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0].ConfigurationUpdate.session_id).toBe("mine");
  } finally {
    act(() => root.unmount());
    jest.useRealTimers();
  }
});

it("requires a fresh matching snapshot and stops waiting after three minutes", async () => {
  jest.useFakeTimers();
  const api = new MastersApi();
  const pending: MasterConfigurationView = {
    ...initial,
    result: "restarting",
    confirmed_at: "2026-01-01T10:00:00Z",
    parameters: [
      {
        section: "salt",
        name: "loop_interval",
        editable: true,
        managed: true,
        pending: true,
        kind: "integer",
        nullable: false,
        options: [],
        minimum: 1,
        maximum: null,
        values: { saved: 120, running: 60 },
      },
    ],
  };
  const read = jest.spyOn(api, "masterConfigurationGet").mockResolvedValue(initial);
  const send = jest.spyOn(api, "masterConfigurationUpdate").mockResolvedValue(pending);
  let state: ReturnType<typeof useConfiguration>;
  function Probe({ client = api }: { client?: MastersApi }) {
    state = useConfiguration(client, "lab", true);
    return null;
  }
  const root = createRoot(document.createElement("div"));
  try {
    await renderProbe(root, <Probe />);
    await act(async () => {
      await state.submit({ ...change, action: "apply", changes: [] });
    });
    read.mockResolvedValue({
      ...pending,
      confirmed_at: "2026-01-01T10:01:00Z",
      parameters: [
        { ...pending.parameters[0], pending: false, values: { saved: 60, running: 60 } },
      ],
    });
    await act(async () => {
      jest.advanceTimersByTime(3000);
    });
    expect(state.waiting).toBe(true);
    const next = new MastersApi();
    const poll = jest.spyOn(next, "masterConfigurationGet").mockResolvedValue(pending);
    await renderProbe(root, <Probe client={next} />);
    expect(poll).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(177000);
    });
    expect(poll).toHaveBeenCalled();
    expect(state.result).toBe("unconfirmed");
    expect(state.data?.editable).toBe(false);
    await renderProbe(root, <Probe />);
    const refresh = jest.spyOn(api, "masterConfigurationRefresh");
    const edit = jest.spyOn(api, "masterConfigurationEdit");
    const retry = { ...change, action: "apply" as const, changes: [] };
    await act(async () => {
      await state.begin();
      await state.submit(retry);
    });
    expect(edit).not.toHaveBeenCalled();
    expect(send).toHaveBeenCalledTimes(1);

    refresh.mockResolvedValueOnce({ ...pending, error: "read_failed" });
    await act(async () => state.refresh());
    expect(state.data?.editable).toBe(false);
    refresh.mockResolvedValueOnce({ ...pending, confirmed_at: "2026-01-01T10:01:00Z" });
    await act(async () => state.refresh());
    expect(state.data?.editable).toBe(false);

    refresh.mockResolvedValueOnce({ ...pending, confirmed_at: "2026-01-01T10:04:00Z" });
    await act(async () => state.refresh());
    expect(state.data?.editable).toBe(true);
    expect(state.result).toBeUndefined();
    expect(send).toHaveBeenCalledTimes(1);
    await act(async () => {
      await state.submit(retry);
    });
    expect(send).toHaveBeenCalledTimes(2);
  } finally {
    act(() => root.unmount());
    jest.useRealTimers();
  }
});

it.each(["unknown", "lost response"])("requires a fresh read after %s", async (mode) => {
  const api = new MastersApi();
  const current = { ...initial, confirmed_at: "2026-01-01T10:00:00Z" };
  jest.spyOn(api, "masterConfigurationGet").mockResolvedValue(current);
  const send = jest.spyOn(api, "masterConfigurationUpdate");
  if (mode === "unknown") send.mockResolvedValue({ ...current, result: "unknown" });
  else send.mockRejectedValue(new Error());
  jest.spyOn(api, "masterConfigurationRefresh").mockResolvedValue({
    ...current,
    confirmed_at: "2026-01-01T10:01:00Z",
  });
  let state: ReturnType<typeof useConfiguration>;
  function Probe() {
    state = useConfiguration(api, "lab", true);
    return null;
  }
  const root = createRoot(document.createElement("div"));
  try {
    await renderProbe(root, <Probe />);
    const apply = { ...change, action: "apply" as const, changes: [] };
    await act(async () => {
      await state.submit(apply);
    });
    expect(state.result).toBe("unknown");
    await act(async () => state.retry());
    expect(state.data?.editable).toBe(false);
    await act(async () => {
      await state.submit(apply);
    });
    await act(async () => state.refresh());
    expect(state.data?.editable).toBe(true);
    expect(state.result).toBeUndefined();
    expect(send).toHaveBeenCalledTimes(1);
  } finally {
    act(() => root.unmount());
  }
});
