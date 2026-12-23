import { PolicyListResponseSchemaFromJSON } from "@saltbox/saltbox-core-api-client";

import { ExecutionKind, type ExecutionListItem } from "saltbox-core/shared/execution";

import { TasksStore } from "./tasks-store";

const mockList = jest.fn();
jest.mock("saltbox-core/store", () => ({
  apiCoreStore: {
    tasksApi: { tasksList: () => mockList() },
    policiesApi: { policiesList: (params: object) => mockList(params) },
  },
}));

const task = (id: string): ExecutionListItem => ({
  id,
  fun: "test.ping",
  user: { sub: "user" },
  minions_count: {},
  target_collection_id: "root",
  target_collection: { id: "root", slug: "root", title: "Root" },
  created: "2026-01-01",
  modified: "2026-01-01",
});

async function loadStore(
  data: ExecutionListItem[],
  total = data.length,
  kind: ExecutionKind = ExecutionKind.Task
) {
  const store = new TasksStore(kind);
  mockList.mockResolvedValueOnce({ data, total });
  await store.tasksLoad.run();
  return store;
}

it("ignores a late response after leaving the policy table", async () => {
  const store = await loadStore([task("previous")], 180, ExecutionKind.Policy);
  let resolve: (result: { data: ExecutionListItem[]; total: number }) => void;
  mockList.mockReturnValueOnce(
    new Promise((done) => {
      resolve = done;
    })
  );
  const pending = store.tasksLoad.run();
  store.resetList();
  resolve({ data: [task("late")], total: 181 });
  await pending;
  expect(store.tasks).toEqual([]);
  expect(store.total).toBe(0);
  expect(store.tasksLoad.status).toBe("idle");
});

it("merges a batch once per ID, keeping the latest data and page size", async () => {
  const store = await loadStore([task("two"), task("one")]);
  store.handleLazyLoad({ pageIndex: 0, pageSize: 3 }, store.sorting);
  const updated = { ...task("two"), description: "updated" };
  store.updateTasks([task("three"), task("two"), task("four"), updated]);
  expect(store.tasks).toEqual([task("four"), task("three"), updated]);
  expect(store.total).toBe(4);
});

it("only updates visible IDs on filtered or subsequent pages", async () => {
  const store = await loadStore([task("one")], 1, ExecutionKind.Policy);
  store.handleLazyLoad({ pageIndex: 1, pageSize: 50 }, store.sorting);
  store.updateTasks([task("two")]);
  expect(store.tasks).toEqual([task("one")]);

  store.applyQuery({ fun: "test.ping" });
  const updated = { ...task("one"), description: "updated" };
  store.updateTasks([task("three"), updated]);
  expect(store.tasks).toEqual([updated]);
  expect(store.total).toBe(1);
});

it("does not promote a task from another page or inflate the server total", async () => {
  const current = { ...task("current"), created: "2026-01-03" };
  const store = await loadStore([current], 2);
  store.updateTasks([{ ...task("off-page"), modified: "2026-01-04" }]);
  expect(store.tasks).toEqual([current]);
  expect(store.total).toBe(2);
});

it("treats modified without a timezone as UTC and merges events at the same instant", async () => {
  const current = { ...task("one"), modified: "2026-01-01T12:00:00" };
  const store = await loadStore([current]);
  store.updateTasks([{ id: current.id, modified: "2026-01-01T11:00:00Z", description: "old" }]);
  expect(store.tasks[0]).toBe(current);

  store.updateTasks([
    { id: current.id, modified: "2026-01-01T15:00:00+03:00", description: "new" },
  ]);
  expect(store.tasks[0]).toMatchObject({ description: "new", fun: current.fun });
});

it("uses UTC for both the page boundary and the order of inserted tasks", async () => {
  const first = { ...task("first"), created: "2026-01-01T14:00:00" };
  const last = { ...task("last"), created: "2026-01-01T10:00:00" };
  const store = await loadStore([first, last], 3);
  const middle = { ...task("middle"), created: "2026-01-01T15:00:00+03:00" };
  store.updateTasks([middle, { ...task("older"), created: "2026-01-01T09:00:00Z" }]);
  expect(store.tasks).toEqual([first, middle, last]);
  expect(store.total).toBe(4);
});

it("does not insert partial events without a creation time", async () => {
  const store = await loadStore([]);
  const { id, modified, target_collection } = task("partial");
  store.updateTasks([{ id, modified, target_collection }]);
  expect(store.tasks).toEqual([]);
  expect(store.total).toBe(0);
});

it("keeps server order and total after sorting is cleared", async () => {
  const first = task("first");
  const store = await loadStore([first, task("second")], 3);
  store.handleLazyLoad({ pageIndex: 0, pageSize: 2 }, []);
  const updated = { ...first, description: "updated" };
  store.updateTasks([{ ...task("off-page"), created: "2026-01-04" }, updated]);
  expect(store.tasks).toEqual([updated, task("second")]);
  expect(store.total).toBe(3);
});

it("keeps the initial error and an empty table when events arrive before retry", async () => {
  const store = new TasksStore(ExecutionKind.Task);
  store.tasksLoad.bind();
  mockList.mockRejectedValueOnce(new Error("Unavailable"));
  await store.tasksLoad.run();
  store.updateTasks([task("event")]);
  expect(store.tasksLoad.status).toBe("error");
  expect(store.tasks).toEqual([]);
  expect(store.total).toBe(0);
});

it("retains a completed status for reselection when the HTTP refresh fails", async () => {
  const running: ExecutionListItem = {
    ...task("one"),
    status: { type: "running", created: "2026-01-01", modified: "2026-01-01" },
  };
  const store = await loadStore([running]);
  store.tasksLoad.bind();
  mockList.mockRejectedValueOnce(new Error("Unavailable"));
  const refresh = store.tasksLoad.run();
  store.updateTasks([
    {
      ...running,
      modified: "2026-01-02",
      status: { type: "finished", created: "2026-01-01", modified: "2026-01-02" },
    },
  ]);
  await refresh;
  expect(store.tasksLoad.status).toBe("error");
  expect(store.tasks[0].status.type).toBe("finished");
});

it("keeps the newest event across an out-of-order batch and a pending HTTP response", async () => {
  const store = new TasksStore(ExecutionKind.Task);
  const stale = task("one");
  const latest = { ...stale, modified: "2026-01-03" };
  mockList.mockResolvedValueOnce({ data: [stale], total: 1 });
  const pending = store.tasksLoad.run();
  store.updateTasks([latest, stale]);
  await pending;
  expect(store.tasks).toEqual([latest]);
  store.updateTasks([stale]);
  expect(store.tasks).toEqual([latest]);
  expect(store.total).toBe(1);
});

const row = (id: string, modified: string, parent_id: string | null) =>
  PolicyListResponseSchemaFromJSON({
    id,
    modified,
    created: "2026-01-01",
    target_collection: { slug: "K" },
    parent_id,
    condition: parent_id ? "any" : null,
    weight: 100,
  });
it("retains a newer policy event clearing its parent and inserts a created row once", async () => {
  const store = new TasksStore(ExecutionKind.Policy, "K");
  const list = mockList;
  list.mockResolvedValue({ data: [row("P", "2026-01-01", "root")], total: 1 });
  const loading = store.tasksLoad.run();
  store.updateTasks([row("P", "2026-01-03", null), row("P", "2026-01-02", "other")]);
  await loading;
  expect(store.tasks).toMatchObject([
    { id: "P", modified: "2026-01-03", parent_id: undefined, condition: undefined },
  ]);
  await store.tasksLoad.run();
  expect(store.tasks[0].modified).toBe("2026-01-03");
  const added = row("R", "2026-01-04", "P");
  store.updateTasks([added, added]);
  expect(store.total).toBe(2);
  expect(store.tasks.map((task) => task.id).sort()).toEqual(["P", "R"]);
  expect(list).toHaveBeenLastCalledWith({
    TaskListBody: expect.objectContaining({ query: { "target_collection.slug": "K" } }),
  });
});

const policy = (type: string, modified: string) =>
  PolicyListResponseSchemaFromJSON({
    ...row("P", modified, "root"),
    status: { type },
    minions_count: { failed: type === "running" ? 1 : 2 },
  });

it.each(["2026-01-02", "2026-01-03"])(
  "merges a partial event from %s with the incoming list, not the previous row",
  async (modified) => {
    const store = await loadStore([policy("running", "2026-01-01")], 1, ExecutionKind.Policy);
    mockList.mockResolvedValueOnce({ data: [policy("stopped", "2026-01-02")], total: 1 });
    const loading = store.tasksLoad.run();
    store.updateTasks([{ id: "P", modified, weight: 42, parent_id: null, condition: null }]);
    expect(store.tasks[0]).toMatchObject({ weight: 42, status: { type: "running" } });
    await loading;
    expect(store.tasks[0]).toMatchObject({
      modified,
      weight: 42,
      status: { type: "stopped" },
      minions_count: { failed: 2 },
      parent_id: null,
      condition: null,
    });
  }
);

it("keeps a collection event without slug until the first page confirms the ID", async () => {
  const store = new TasksStore(ExecutionKind.Policy, "K");
  mockList.mockResolvedValueOnce({ data: [policy("running", "2026-01-01")], total: 1 });
  const loading = store.tasksLoad.run();
  const change = { id: "P", modified: "2026-01-03", weight: 42 };
  store.updateTasks([change, { ...change, id: "unknown", created: "2026-01-04" }]);
  expect(store.tasks).toEqual([]);
  await loading;
  expect(store.tasks).toMatchObject([{ id: "P", weight: 42 }]);
  expect(store.total).toBe(1);
  store.updateTasks([{ ...change, id: "other", created: "2026-01-04" }]);
  expect(store.tasks).toHaveLength(1);
  expect(store.total).toBe(1);
});

it("does not insert an unconfirmed ID from a superseded request or change the next page", async () => {
  const store = new TasksStore(ExecutionKind.Policy, "K");
  let resolveFirst: (result: { data: ExecutionListItem[]; total: number }) => void;
  const first = new Promise((resolve) => {
    resolveFirst = resolve;
  });
  mockList.mockReturnValueOnce(first).mockResolvedValueOnce({
    data: [row("Q", "2026-01-02", null)],
    total: 51,
  });
  const pending = store.tasksLoad.run();
  store.updateTasks([{ id: "P", modified: "2026-01-03", weight: 42 }]);
  store.handleLazyLoad({ pageIndex: 1, pageSize: 50 }, store.sorting);
  store.updateTasks([{ id: "Q", modified: "2026-01-03", weight: 50 }]);
  resolveFirst({ data: [row("P", "2026-01-01", null)], total: 1 });
  await pending;
  expect(store.tasks).toMatchObject([{ id: "Q", weight: 50 }]);
  expect(store.total).toBe(51);
});

it("rejects foreign collection changes, including changes to selected IDs", async () => {
  const store = new TasksStore(ExecutionKind.Policy, "K");
  mockList.mockResolvedValueOnce({ data: [policy("running", "2026-01-01")], total: 1 });
  await store.tasksLoad.run();
  const foreign = { ...task("P"), modified: "2026-01-03" };
  const selected = { id: "off-page", modified: "2026-01-03", weight: 42 };
  expect(store.updateTasks([foreign, { ...foreign, id: "another" }, selected])).toEqual([selected]);
  expect(store.tasks).toMatchObject([{ id: "P", weight: 100 }]);
  expect(store.total).toBe(1);
});

it("keeps array identity for duplicate and stale events but records identical in-flight events", async () => {
  const store = await loadStore([policy("running", "2026-01-02")], 1, ExecutionKind.Policy);
  const page = store.tasks;
  store.updateTasks([policy("running", "2026-01-02"), policy("stopped", "2026-01-01")]);
  expect(store.tasks).toBe(page);
  mockList.mockResolvedValueOnce({ data: [policy("stopped", "2026-01-02")], total: 1 });
  const loading = store.tasksLoad.run();
  store.updateTasks([policy("running", "2026-01-02")]);
  expect(store.tasks).toBe(page);
  await loading;
  expect(store.tasks[0].status.type).toBe("running");
  const reloaded = store.tasks;
  store.updateTasks([{ id: "P", modified: "2026-01-02", weight: 42 }]);
  expect(store.tasks).not.toBe(reloaded);
  expect(store.tasks[0]).toMatchObject({ weight: 42 });
});
