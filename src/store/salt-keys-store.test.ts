import { type SaltKeyMinionWithStatus, SaltKeyStatusType } from "@saltbox/saltbox-core-api-client";

import { DUPLICATES_FILTER, SaltKeysStore } from "./salt-keys-store";

const mockSaltKeysList = jest.fn();

jest.mock("saltbox-core/store", () => ({
  apiCoreStore: { saltKeysApi: { saltKeysList: () => mockSaltKeysList() } },
}));

const keys = ["first", "second", "third"].map((minion_id) => ({
  minion_id,
  salt_master: "master",
  status: SaltKeyStatusType.Unaccepted,
}));

async function loadStore(data: SaltKeyMinionWithStatus[] = keys) {
  const store = new SaltKeysStore();
  mockSaltKeysList.mockResolvedValueOnce({ data });
  await store.loadSaltKeys("master");
  return store;
}

function refresh(store: SaltKeysStore, data: SaltKeyMinionWithStatus[] = keys) {
  mockSaltKeysList.mockResolvedValueOnce({ data });
  return store.refresh();
}

it("keeps all selected keys available for actions across pages, sorting and page sizes", async () => {
  const store = await loadStore();
  store.handleLazyLoad({ pageIndex: 0, pageSize: 1 }, []);
  const first = store.pagedKeys[0];
  store.setSelection({ [first._index]: true });
  store.handleLazyLoad({ pageIndex: 1, pageSize: 1 }, []);
  const second = store.pagedKeys[0];
  store.setSelection((previous) => ({ ...previous, [second._index]: true }));

  store.handleLazyLoad({ pageIndex: 0, pageSize: 2 }, [{ id: "minion_id", desc: true }]);

  expect(store.pagedKeys).not.toContain(first);
  expect(store.selectedKeys).toEqual([first, second]);
  expect(mockSaltKeysList).toHaveBeenCalledTimes(1);
});

it("retains only unchanged keys on refresh and does not restore stale selections", async () => {
  const store = await loadStore();
  const [first, second, third] = store.allSaltKeys;
  store.setSelection({ [first._index]: true, [second._index]: true, [third._index]: true });
  await refresh(store, [{ ...keys[1], status: SaltKeyStatusType.Accepted }, keys[0]]);
  expect(store.selection).toEqual({ [first._index]: true });
  await refresh(store);
  expect(store.selectedKeys).toEqual([first]);
});

it("drops keys that stop matching the duplicates filter but keeps duplicates on other pages", async () => {
  const [first, second] = keys;
  const firstPair = [first, { ...first, status: SaltKeyStatusType.Accepted }];
  const secondPair = [second, { ...second, status: SaltKeyStatusType.Accepted }];
  const store = await loadStore([...firstPair, ...secondPair]);
  store.setStatusFilter(DUPLICATES_FILTER);
  store.handleLazyLoad({ pageIndex: 0, pageSize: 1 }, []);
  const [removed, , , retained] = store.filteredKeys;
  store.setSelection({ [removed._index]: true, [retained._index]: true });

  await refresh(store, [first, ...secondPair]);
  expect(store.pagedKeys).not.toContainEqual(retained);
  expect(store.selectedKeys).toEqual([retained]);
  expect(store.selection).toEqual({ [retained._index]: true });

  await refresh(store, [first, secondPair[1]]);
  expect(store.filteredKeys).toEqual([]);
  expect(store.hasSelection).toBe(false);
});

it("targets each minion once and flags accepted keys even outside the current filter", async () => {
  const [first, second] = keys;
  const store = await loadStore([first, second, { ...first, status: SaltKeyStatusType.Accepted }]);
  const target = { minion_id: first.minion_id, salt_master: first.salt_master };
  expect(store.getActionTargets(store.filteredKeys).conflictMinions).toEqual([target]);
  const { minions, conflictMinions, nonConflictMinions } = store.getActionTargets(
    store.allSaltKeys
  );
  expect(minions).toHaveLength(2);
  expect(conflictMinions).toEqual([target]);
  expect(nonConflictMinions).toEqual([{ ...target, minion_id: second.minion_id }]);
});

it("clears the selection on filter change", async () => {
  const store = await loadStore();
  store.setSelection({ [store.allSaltKeys[0]._index]: true });
  store.setStatusFilter(SaltKeyStatusType.Accepted);
  expect(store.selection).toEqual({});
});

async function loadWithSelection() {
  const store = await loadStore();
  const [first, second] = store.allSaltKeys;
  store.handleLazyLoad({ pageIndex: 1, pageSize: 1 }, []);
  store.setSelection({ [first._index]: true, [second._index]: true });
  return store;
}

it("clears all pages and returns to the first page after a successful action", async () => {
  const store = await loadWithSelection();
  mockSaltKeysList.mockResolvedValueOnce({ data: keys });
  await store.refreshAfterAction(true);
  expect(store.selection).toEqual({});
  expect(store.pagination.pageIndex).toBe(0);
});

it("keeps the current page and only still valid keys after a failed action", async () => {
  const store = await loadWithSelection();
  const [first] = store.selectedKeys;
  mockSaltKeysList.mockResolvedValueOnce({
    data: [keys[0], { ...keys[1], status: SaltKeyStatusType.Accepted }, keys[2]],
  });

  await store.refreshAfterAction(false);

  expect(store.selectedKeys).toEqual([first]);
  expect(store.pagination.pageIndex).toBe(1);
});

it("keeps the entire selection and page when both the action and refresh fail", async () => {
  const store = await loadWithSelection();
  const selected = store.selectedKeys;
  mockSaltKeysList.mockRejectedValueOnce(new Error("Request failed"));

  await store.refreshAfterAction(false);

  expect(store.saltKeysLoad.status).toBe("error");
  expect(store.selectedKeys).toEqual(selected);
  expect(store.pagination.pageIndex).toBe(1);
});

it("keeps the previous selection when refresh fails", async () => {
  const store = await loadStore();
  const [first] = store.allSaltKeys;
  store.setSelection({ [first._index]: true });
  mockSaltKeysList.mockRejectedValueOnce(new Error("Request failed"));

  await store.refresh();

  expect(store.saltKeysLoad.status).toBe("error");
  expect(store.selectedKeys).toEqual([first]);
});

it("keeps the current page on refresh and falls back to the last available page", async () => {
  const store = await loadStore();
  store.handleLazyLoad({ pageIndex: 2, pageSize: 1 }, []);
  await refresh(store);
  expect(store.pagination.pageIndex).toBe(2);

  await refresh(store, keys.slice(0, 2));
  expect(store.pagination.pageIndex).toBe(1);

  await refresh(store, []);
  expect(store.pagination.pageIndex).toBe(0);
});

it("drops the previous controller's keys before the next list loads", async () => {
  const store = await loadStore();
  store.setSelection({ [store.allSaltKeys[0]._index]: true });
  mockSaltKeysList.mockResolvedValueOnce({ data: [{ ...keys[0], salt_master: "other" }] });

  const loading = store.loadSaltKeys("other");
  expect(store.hasSelection).toBe(false);
  expect(store.pagedKeys).toEqual([]);
  await loading;
  expect(store.selectedKeys).toEqual([]);
});

it("treats a failed request for a new controller as an initial load", async () => {
  const store = await loadStore();
  mockSaltKeysList.mockRejectedValueOnce(new Error("Request failed"));
  await store.loadSaltKeys("other");
  expect(store.saltKeysLoad.isInitialLoad).toBe(true);
  expect(store.saltKeysLoad.status).toBe("error");
});
