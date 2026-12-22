import type { MasterViewSchema } from "@saltbox/saltbox-core-api-client";

import { MastersStore } from "./masters-store";

const mockMastersList = jest.fn();
const mockPingMasters = jest.fn();

beforeEach(() => {
  mockMastersList.mockReset();
  mockPingMasters.mockReset();
});

jest.mock("./api-core-store", () => ({
  apiCoreStore: {
    mastersApi: {
      mastersList: () => mockMastersList(),
      taskReject: async () => ({ ...master, status: "rejected" }),
      taskAccept: async () => ({ ...master, status: "accepted" }),
    },
    systemApi: {
      pingMasterSystemPingMastersPost: () => mockPingMasters(),
    },
  },
}));

const master: MasterViewSchema = {
  id: "master-record",
  master_id: "salt-master",
  title: "Original title",
  created: "2026-12-13T10:00:00Z",
  modified: "2026-12-13T10:00:00Z",
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });

  return { promise, resolve, reject };
}

it("keeps a saved controller change when an older list request resolves", async () => {
  const store = new MastersStore();
  const renamed = { ...master, title: "Saved title" };
  const updated = { ...renamed, availability: "available" as const };
  const stale = deferred<{ data: MasterViewSchema[] }>();
  const fresh = deferred<{ data: MasterViewSchema[] }>();
  mockMastersList
    .mockResolvedValueOnce({ data: [master] })
    .mockReturnValueOnce(stale.promise)
    .mockReturnValueOnce(fresh.promise);

  await store.mastersLoad.run();
  const pendingList = store.mastersLoad.run();
  store.updateMaster(renamed);
  stale.resolve({ data: [master] });
  await pendingList;

  expect(store.masters).toEqual([renamed]);
  expect(mockMastersList).toHaveBeenCalledTimes(3);

  fresh.resolve({ data: [updated] });
  await fresh.promise;
  expect(store.masters).toEqual([updated]);
});

it("does not refresh the list when a ping completes after leaving the page", async () => {
  const store = new MastersStore();
  const ping = deferred<Record<string, string>>();
  mockPingMasters.mockReturnValueOnce(ping.promise);

  const pending = store.pingMasters();
  store.reset();
  ping.resolve({});
  await pending;

  expect(mockMastersList).not.toHaveBeenCalled();
  expect(store.isPinging).toBe(false);
});

it("ignores an old ping error while a new ping is running after returning to the page", async () => {
  const store = new MastersStore();
  const previous = deferred<Record<string, string>>();
  const current = deferred<Record<string, string>>();
  mockPingMasters.mockReturnValueOnce(previous.promise).mockReturnValueOnce(current.promise);
  mockMastersList.mockResolvedValueOnce({ data: [master] });

  const previousPing = store.pingMasters();
  store.reset();
  const currentPing = store.pingMasters();

  previous.reject(new Error("Previous ping failed"));
  await expect(previousPing).resolves.toBeUndefined();
  expect(store.isPinging).toBe(true);
  expect(mockMastersList).not.toHaveBeenCalled();

  current.resolve({});
  await currentPing;
  expect(mockMastersList).toHaveBeenCalledTimes(1);
  expect(store.isPinging).toBe(false);
});

const timedOut: MasterViewSchema = {
  ...master,
  status: "accepted",
  availability: "available",
  availability_checked_at: "2026-12-13T10:00:05Z",
};

it("clears the timeout on rejection before the controller is accepted again", async () => {
  const store = new MastersStore();
  mockPingMasters.mockResolvedValueOnce({ [master.master_id]: "timeout" });
  mockMastersList.mockResolvedValueOnce({ data: [timedOut] });

  await store.pingMasters();
  expect(store.hasManualPingTimeout(master.master_id)).toBe(true);
  await store.rejectMaster(master.id);
  expect(store.hasManualPingTimeout(master.master_id)).toBe(false);
  await store.acceptMaster(master.id);
  expect(store.hasManualPingTimeout(master.master_id)).toBe(false);
});

it("preserves a timeout on pending only until the check timestamp changes", async () => {
  const store = new MastersStore();
  const checkedAgain = { ...timedOut, availability_checked_at: "2026-12-13T10:00:20Z" };
  mockPingMasters
    .mockResolvedValueOnce({ [master.master_id]: "timeout" })
    .mockResolvedValueOnce({ [master.master_id]: "pending" })
    .mockResolvedValueOnce({ [master.master_id]: "pending" });
  mockMastersList
    .mockResolvedValueOnce({ data: [timedOut] })
    .mockResolvedValueOnce({ data: [timedOut] })
    .mockResolvedValueOnce({ data: [checkedAgain] });

  await store.pingMasters();
  await store.pingMasters();
  expect(store.hasManualPingTimeout(master.master_id)).toBe(true);
  await store.pingMasters();
  expect(store.hasManualPingTimeout(master.master_id)).toBe(false);
});

it("keeps a timeout separate from availability until a newer check arrives", async () => {
  const store = new MastersStore();
  const other: MasterViewSchema = {
    ...timedOut,
    id: "another-record",
    master_id: "another-master",
  };
  const checkedAgain = { ...timedOut, availability_checked_at: "2026-12-13T10:00:20Z" };
  mockPingMasters.mockResolvedValueOnce({
    [timedOut.master_id]: "timeout",
    [other.master_id]: "succeed",
  });
  mockMastersList
    .mockResolvedValueOnce({ data: [timedOut, other] })
    .mockResolvedValueOnce({ data: [timedOut, other] })
    .mockResolvedValueOnce({ data: [checkedAgain, other] });

  await store.pingMasters();
  expect(store.hasManualPingTimeout(timedOut.master_id)).toBe(true);
  expect(store.hasManualPingTimeout(other.master_id)).toBe(false);
  expect(store.masters[0].availability).toBe("available");

  await store.mastersLoad.run();
  expect(store.hasManualPingTimeout(timedOut.master_id)).toBe(true);

  await store.mastersLoad.run();
  expect(store.hasManualPingTimeout(timedOut.master_id)).toBe(false);
});
