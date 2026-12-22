import {
  JobReturnModelFromJSON,
  TaskMinionListResponseFromJSON,
  type JobReturnModel,
} from "@saltbox/saltbox-core-api-client";
import { waitFor } from "@testing-library/react";

import { ExecutionKind } from "saltbox-core/shared/execution";
import { apiCoreStore } from "saltbox-core/store";

import { TaskJobReturnsStore } from "./task-job-returns-store";

jest.mock("saltbox-core/store", () => ({
  apiCoreStore: {
    tasksApi: { taskJobsReturns: jest.fn() },
    policiesApi: { policyJobsReturns: jest.fn() },
  },
}));

const taskReturns = jest.mocked(apiCoreStore.tasksApi.taskJobsReturns);
const policyReturns = jest.mocked(apiCoreStore.policiesApi.policyJobsReturns);
const row = (id: string) => TaskMinionListResponseFromJSON({ id, minion_id: id, master: "master" });
const job = (id: string, patch: Partial<JobReturnModel> = {}) =>
  JobReturnModelFromJSON({
    id,
    jid: id,
    source: { type: "task", id: "T" },
    minion_id: "A",
    salt_master: "master",
    status: "success",
    modified: "2026-01-02",
    ...patch,
  });

function pendingRead() {
  let resolve: (rows: JobReturnModel[]) => void;
  const promise = new Promise<JobReturnModel[]>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

beforeEach(() => {
  taskReturns.mockReset().mockResolvedValue([]);
  policyReturns.mockReset().mockResolvedValue([]);
});

it.each([ExecutionKind.Task, ExecutionKind.Policy])(
  "keeps new %s events across stale initial and background responses",
  async (kind) => {
    const store = new TaskJobReturnsStore(
      () => "T",
      () => kind
    );
    const read = kind === ExecutionKind.Task ? taskReturns : policyReturns;
    const initial = pendingRead();
    const refresh = pendingRead();
    read.mockReturnValueOnce(initial.promise).mockReturnValueOnce(refresh.promise);
    const source = { type: kind, id: "T" };
    const first = store.load("T", "A", row("A"));
    store.mergeManyFromSocket([job("1", { source })]);
    initial.resolve([]);
    await first;
    expect(store.taskJobReturns.map((item) => item.id)).toEqual(["1"]);

    const second = store.reloadTaskJobReturns();
    store.mergeManyFromSocket([job("2", { source })]);
    refresh.resolve([job("1", { source })]);
    await second;
    expect(store.taskJobReturns.map((item) => item.id)).toEqual(["2", "1"]);
    expect(read).toHaveBeenCalledTimes(2);
  }
);

it("keeps the latest status and fills in missing data on overlapping reads", async () => {
  const store = new TaskJobReturnsStore(
    () => "T",
    () => ExecutionKind.Task
  );
  const initial = pendingRead();
  taskReturns.mockReturnValueOnce(initial.promise);
  const first = store.load("T", "A", row("A"));
  store.mergeManyFromSocket([job("1"), job("2"), job("3")]);
  initial.resolve([
    job("1", { modified: "2026-01-01", status: "waiting", data: "one" }),
    job("2", { status: "waiting", data: "two" }),
    job("3", { modified: "2026-01-03", status: "failed", data: "three" }),
  ]);
  await first;
  expect(store.taskJobReturns).toMatchObject([
    { id: "3", status: "failed", data: "three" },
    { id: "2", status: "success", data: "two" },
    { id: "1", status: "success", data: "one" },
  ]);
  expect(taskReturns).toHaveBeenCalledTimes(1);
});

it("ignores older events and keeps the output of a partial update without another GET", async () => {
  const store = new TaskJobReturnsStore(
    () => "T",
    () => ExecutionKind.Task
  );
  taskReturns.mockResolvedValueOnce([job("1", { data: "output" })]);
  await store.load("T", "A", row("A"));
  store.mergeManyFromSocket([
    job("1", { modified: "2026-01-01", status: "waiting" }),
    job("1", { modified: "2026-01-03", ttl: 30 }),
  ]);
  expect(store.taskJobReturns).toMatchObject([{ status: "success", data: "output", ttl: 30 }]);
  expect(taskReturns).toHaveBeenCalledTimes(1);
});

it("filters unrelated events and reads the missing output once for a batch", async () => {
  const store = new TaskJobReturnsStore(
    () => "T",
    () => ExecutionKind.Task
  );
  const waiting = { status: "waiting", modified: "2026-01-01" } as const;
  taskReturns
    .mockResolvedValueOnce([job("1", waiting), job("2", waiting)])
    .mockResolvedValueOnce([job("1", { data: "one" }), job("2", { data: "two" })]);
  await store.load("T", "A", row("A"));
  store.mergeManyFromSocket([
    job("3", { minion_id: "B" }),
    job("4", { salt_master: "another" }),
    job("5", { source: { type: "policy", id: "T" } }),
    job("6", { source: { type: "task", id: "other" } }),
    job("1"),
    job("2", { source: { type: "task_system", id: "T" } }),
    job("2"),
  ]);
  expect(store.taskJobReturns.map((item) => item.id)).toEqual(["2", "1"]);
  await waitFor(() => expect(store.taskJobReturns[0].data).toBe("two"));
  expect(taskReturns).toHaveBeenCalledTimes(2);
});

it("cancels the previous refresh without blocking or releasing the next client's request", async () => {
  const store = new TaskJobReturnsStore(
    () => "T",
    () => ExecutionKind.Task
  );
  const old = pendingRead();
  const current = pendingRead();
  await store.load("T", "A", row("A"));
  taskReturns.mockReturnValueOnce(old.promise);
  const previousRead = store.reloadTaskJobReturns();
  const previousRequest = taskReturns.mock.calls[1][1];
  store.reset();
  await store.load("T", "B", row("B"));
  taskReturns.mockReturnValueOnce(current.promise);
  const nextRead = store.reloadTaskJobReturns();
  expect(taskReturns).toHaveBeenCalledTimes(4);
  expect(previousRequest).toMatchObject({ signal: { aborted: true } });

  old.resolve([job("old")]);
  await previousRead;
  expect(store.taskJobReturns).toHaveLength(0);
  const secondRead = store.reloadTaskJobReturns();
  const thirdRead = store.reloadTaskJobReturns();
  expect(taskReturns).toHaveBeenCalledTimes(4);
  const latest = job("new", { minion_id: "B" });
  taskReturns.mockResolvedValueOnce([latest]);
  current.resolve([]);
  await Promise.all([nextRead, secondRead, thirdRead]);
  expect(taskReturns).toHaveBeenCalledTimes(5);
  expect(store.taskJobReturns).toMatchObject([{ id: "new" }]);
});
