import { fetchMinionPolicies } from "../api/fetch-minion-policies";

import { MinionPoliciesStore } from "./minion-policies-store";

jest.mock("../api/fetch-minion-policies", () => ({ fetchMinionPolicies: jest.fn() }));
jest.mock("../api/fetch-minion-collections-tree", () => ({
  fetchMinionCollectionsTree: async () => [],
}));

it("retries failed policy requests without starting a second request in flight", async () => {
  jest.useFakeTimers();
  try {
    const load = jest.mocked(fetchMinionPolicies);
    load
      .mockResolvedValueOnce([])
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValueOnce([]);
    const store = new MinionPoliciesStore();
    store.ensureLoaded("client");
    await jest.advanceTimersByTimeAsync(0);
    expect(store.policiesLoad.status).toBe("success");

    store.refreshLoadedPolicies();
    store.refreshLoadedPolicies();
    expect(load).toHaveBeenCalledTimes(2);
    await jest.advanceTimersByTimeAsync(0);
    expect(store.policiesLoad.status).toBe("error");

    store.refreshLoadedPolicies();
    await jest.advanceTimersByTimeAsync(0);
    expect(load).toHaveBeenCalledTimes(3);
    expect(load).toHaveBeenLastCalledWith("client");
    expect(store.policiesLoad.status).toBe("success");
  } finally {
    jest.useRealTimers();
  }
});
