import { ExecutionKind, type ExecutionListItem } from "saltbox-core/shared/execution";

import { TasksStore } from "./tasks-store";

const mockList = jest.fn();
jest.mock("saltbox-core/store", () => ({
  apiCoreStore: {
    tasksApi: { tasksList: () => mockList() },
    policiesApi: { policiesList: () => mockList() },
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
