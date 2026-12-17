import { fetchMinionCollectionsTree } from "../api/fetch-minion-collections-tree";
import { fetchMinionPolicies } from "../api/fetch-minion-policies";

import { MinionPoliciesStore } from "./minion-policies-store";

jest.mock("../api/fetch-minion-policies", () => ({ fetchMinionPolicies: jest.fn() }));
jest.mock("../api/fetch-minion-collections-tree", () => ({
  fetchMinionCollectionsTree: jest.fn(async () => []),
}));

it("retries failed policy requests without starting a second request in flight", async () => {
  jest.useFakeTimers();
  try {
    const load = jest.mocked(fetchMinionPolicies);
    load
      .mockResolvedValueOnce([])
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValueOnce([]);
    const store = new MinionPoliciesStore("client");
    store.ensureLoaded();
    await jest.advanceTimersByTimeAsync(0);
    expect(store.policiesLoad.status).toBe("success");

    store.onMinionDataRefreshed("dashboard");
    store.ensurePoliciesLoaded();
    expect(load).toHaveBeenCalledTimes(2);
    await jest.advanceTimersByTimeAsync(0);
    expect(store.policiesLoad.status).toBe("error");

    store.onMinionDataRefreshed("dashboard");
    await jest.advanceTimersByTimeAsync(0);
    expect(load).toHaveBeenCalledTimes(3);
    expect(load).toHaveBeenLastCalledWith("client");
    expect(store.policiesLoad.status).toBe("success");
  } finally {
    jest.useRealTimers();
  }
});

it("loads the collection tree only for the policies tab and reuses dashboard assignments", () => {
  const policies = jest.mocked(fetchMinionPolicies).mockResolvedValue([]);
  const tree = jest.mocked(fetchMinionCollectionsTree);
  const store = new MinionPoliciesStore("client");

  store.ensurePoliciesLoaded();
  expect(policies).toHaveBeenCalledTimes(1);
  expect(tree).not.toHaveBeenCalled();

  store.ensureLoaded();
  store.ensureLoaded();
  expect(policies).toHaveBeenCalledTimes(1);
  expect(tree).toHaveBeenCalledTimes(1);
  expect(tree).toHaveBeenCalledWith("client");
});

it("defers stale assignments and the tree until each section needs them", async () => {
  const policies = jest.mocked(fetchMinionPolicies).mockResolvedValue([]);
  const tree = jest.mocked(fetchMinionCollectionsTree);
  const store = new MinionPoliciesStore("client");
  store.ensureLoaded();
  await Promise.resolve();
  store.onMinionDataRefreshed("grains");
  expect(policies).toHaveBeenCalledTimes(1);
  expect(tree).toHaveBeenCalledTimes(1);

  store.ensurePoliciesLoaded();
  expect(policies).toHaveBeenCalledTimes(2);
  expect(tree).toHaveBeenCalledTimes(1);
  await Promise.resolve();
  store.ensureLoaded();
  expect(policies).toHaveBeenCalledTimes(2);
  expect(tree).toHaveBeenCalledTimes(2);
  await Promise.resolve();
  store.onMinionDataRefreshed("policies");
  expect(policies).toHaveBeenCalledTimes(3);
  expect(tree).toHaveBeenCalledTimes(3);
});

it("ignores late responses started before Grains refreshed", async () => {
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  const fresh = { id: "new", slug: "new", title: "New" };
  jest
    .mocked(fetchMinionPolicies)
    .mockReturnValueOnce(pending.then(() => []))
    .mockResolvedValueOnce([{ target_collection: fresh, policies: [] }]);
  jest
    .mocked(fetchMinionCollectionsTree)
    .mockReturnValueOnce(pending.then(() => []))
    .mockResolvedValueOnce([fresh]);
  const store = new MinionPoliciesStore("client");
  store.ensureLoaded();
  store.onMinionDataRefreshed("policies");
  await Promise.resolve();
  release();
  await pending;
  await Promise.resolve();
  expect(store.groups[0]?.target_collection.id).toBe("new");
  expect(store.treeNodes[0]?.id).toBe("new");
});
