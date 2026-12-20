import { publish, UiEvent } from "@saltbox/saltbox-frontend-common";
import { renderHook } from "@testing-library/react";

import { useOnMinionDataRefreshed } from "./use-on-minion-data-refreshed";

const a = { minionId: "pc-01", saltMaster: "m1", minionInnerId: "A" };
const c = { minionId: "pc-01", saltMaster: "m2", minionInnerId: "C" };

const task = { taskId: "T", collectionSlug: "K", selectedMinions: [], notifiedByMaster: new Map() };

it("skips the final read only for the client already notified by this task", () => {
  const refresh = jest.fn();
  const reloadPolicies = jest.fn();
  const { rerender } = renderHook(
    (saltMaster) => {
      useOnMinionDataRefreshed("pc-01", refresh, { watchGrainsTasks: true, saltMaster });
      useOnMinionDataRefreshed("pc-01", reloadPolicies, { saltMaster });
    },
    { initialProps: "m1" }
  );
  const notifiedByMaster = new Map([["m1", new Set(["pc-01"])]]);
  publish(UiEvent.MinionDataRefreshed, { ...a, taskId: "T" });
  expect(refresh).toHaveBeenCalledTimes(1);
  publish("minions.grains.finished", { ...task, notifiedByMaster });
  expect(refresh).toHaveBeenCalledTimes(1);
  expect(reloadPolicies).not.toHaveBeenCalled();
  publish("minions.grains.finished", { ...task, taskId: "T2" });
  expect(refresh).toHaveBeenCalledTimes(2);
  rerender("m2");
  publish("minions.grains.finished", { ...task, taskId: "T3", notifiedByMaster });
  expect(refresh).toHaveBeenCalledTimes(3);
});

it("refreshes only an open card at task completion and leaves the policies subscriber alone", () => {
  const refresh = jest.fn();
  const reloadPolicies = jest.fn();
  const { rerender, unmount } = renderHook(
    (open) => {
      useOnMinionDataRefreshed(open ? "pc-01" : null, refresh, {
        watchGrainsTasks: open,
        collectionSlug: "K",
        saltMaster: "m2",
      });
      useOnMinionDataRefreshed("pc-01", reloadPolicies, { saltMaster: "m2" });
    },
    { initialProps: false }
  );
  publish("minions.grains.finished", task);
  expect(refresh).not.toHaveBeenCalled();

  rerender(true);
  expect(refresh).not.toHaveBeenCalled();
  publish("minions.grains.finished", { ...task, collectionSlug: "L" });
  publish("minions.grains.finished", {
    ...task,
    selectedMinions: [{ minion_id: "pc-01", salt_master: "m1" }],
  });
  expect(refresh).not.toHaveBeenCalled();
  publish("minions.grains.finished", task);
  expect(refresh).toHaveBeenCalledTimes(1);
  expect(reloadPolicies).not.toHaveBeenCalled();

  rerender(false);
  publish("minions.grains.finished", task);
  unmount();
  publish("minions.grains.finished", task);
  expect(refresh).toHaveBeenCalledTimes(1);
});

it("waits for the initial page load before refreshing a selected client", () => {
  const refresh = jest.fn();
  const { rerender } = renderHook(
    (loaded) =>
      useOnMinionDataRefreshed(loaded ? "pc-01" : null, refresh, {
        queueWhenUnset: true,
        watchGrainsTasks: true,
        collectionSlug: "K",
        minionInnerId: "C",
        saltMaster: loaded ? "m2" : undefined,
      }),
    { initialProps: false }
  );
  publish("minions.grains.finished", {
    ...task,
    selectedMinions: [{ minion_id: "pc-01", salt_master: "m2" }],
  });
  expect(refresh).not.toHaveBeenCalled();
  rerender(true);
  expect(refresh).toHaveBeenCalledTimes(1);
});

it.each([
  { notified: [["pc-01"], ["pc-01"]], calls: 0 },
  { notified: [["pc-01"], ["pc-02"]], calls: 1 },
  { notified: [[], ["pc-01"]], calls: 1 },
])(
  "combines pending collection completions without losing a missed success %j",
  ({ notified, calls }) => {
    const refresh = jest.fn();
    const { rerender } = renderHook(
      (loaded) =>
        useOnMinionDataRefreshed(loaded ? "pc-01" : null, refresh, {
          queueWhenUnset: true,
          watchGrainsTasks: true,
          collectionSlug: "K",
          minionInnerId: "C",
          saltMaster: loaded ? "m2" : undefined,
        }),
      { initialProps: false }
    );
    notified.forEach((ids, index) => {
      publish("minions.grains.finished", {
        ...task,
        taskId: String(index),
        notifiedByMaster: new Map([["m2", new Set(ids)]]),
      });
    });
    expect(refresh).not.toHaveBeenCalled();
    rerender(true);
    expect(refresh).toHaveBeenCalledTimes(calls);
  }
);

it("keeps only matching pending selections even if the publisher reuses its array", () => {
  const refresh = jest.fn();
  const { rerender } = renderHook(
    (loaded) =>
      useOnMinionDataRefreshed(loaded ? "pc-01" : null, refresh, {
        queueWhenUnset: true,
        watchGrainsTasks: true,
        minionInnerId: "C",
        saltMaster: loaded ? "m2" : undefined,
      }),
    { initialProps: false }
  );
  const selectedMinions = [{ minion_id: "pc-01", salt_master: "m2" }];
  publish("minions.grains.finished", { ...task, selectedMinions });
  selectedMinions[0].salt_master = "m1";
  rerender(true);
  expect(refresh).toHaveBeenCalledTimes(1);
});

it("discards a pending task refresh when the loading card changes", () => {
  const refresh = jest.fn();
  const { rerender } = renderHook(
    (id) =>
      useOnMinionDataRefreshed(id === "C" ? "pc-01" : null, refresh, {
        queueWhenUnset: true,
        watchGrainsTasks: true,
        minionInnerId: id,
        collectionSlug: "K",
      }),
    { initialProps: "A" }
  );
  publish("minions.grains.finished", task);
  rerender("C");
  expect(refresh).not.toHaveBeenCalled();
});

it("refreshes only the current master and keeps supporting events without a master", () => {
  const refresh = jest.fn();
  const { rerender, unmount } = renderHook(
    (saltMaster) => useOnMinionDataRefreshed("pc-01", refresh, { saltMaster }),
    { initialProps: "m2" }
  );
  publish(UiEvent.MinionDataRefreshed, a);
  publish(UiEvent.MinionDataRefreshed, { minionId: "pc-02", saltMaster: "m2" });
  expect(refresh).not.toHaveBeenCalled();
  publish(UiEvent.MinionDataRefreshed, c);
  expect(refresh).toHaveBeenCalledTimes(1);

  rerender("m1");
  publish(UiEvent.MinionDataRefreshed, c);
  expect(refresh).toHaveBeenCalledTimes(1);
  publish(UiEvent.MinionDataRefreshed, { minionId: "pc-01" });
  expect(refresh).toHaveBeenCalledTimes(2);
  unmount();
  publish(UiEvent.MinionDataRefreshed, a);
  expect(refresh).toHaveBeenCalledTimes(2);
});

it("distinguishes clients by inner ID before the drawer knows the master", () => {
  const refresh = jest.fn();
  renderHook(() => useOnMinionDataRefreshed("pc-01", refresh, { minionInnerId: "C" }));
  publish(UiEvent.MinionDataRefreshed, a);
  expect(refresh).not.toHaveBeenCalled();
  publish(UiEvent.MinionDataRefreshed, c);
  expect(refresh).toHaveBeenCalledTimes(1);
});

it.each([
  { events: [a], calls: 0 },
  { events: [c, a], calls: 1 },
  { events: [a, c], calls: 1 },
])("queues only updates for the loading page %j", ({ events, calls }) => {
  const refresh = jest.fn();
  const { rerender } = renderHook(
    (loaded) =>
      useOnMinionDataRefreshed(loaded ? "pc-01" : null, refresh, {
        queueWhenUnset: true,
        minionInnerId: "C",
        saltMaster: loaded ? "m2" : undefined,
      }),
    { initialProps: false }
  );
  events.forEach((detail) => publish(UiEvent.MinionDataRefreshed, detail));
  expect(refresh).not.toHaveBeenCalled();
  rerender(true);
  expect(refresh).toHaveBeenCalledTimes(calls);
});
