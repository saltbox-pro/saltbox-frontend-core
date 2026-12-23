import {
  JobReturnModelFromJSON,
  PolicyModelFromJSON,
  PolicyStatusModelFromJSON,
  PolicyMinionListResponseFromJSON,
  PolicySafeUpdateSchemaToJSON,
  ResponseError,
  TaskModelFromJSON,
} from "@saltbox/saltbox-core-api-client";
import { waitFor } from "@testing-library/react";

import {
  ExecutionKind,
  getPolicyMigration,
  isPolicyExecution,
} from "saltbox-core/shared/execution";
import { apiCoreStore } from "saltbox-core/store";

import { TaskStore } from "./task-store";

jest.mock("saltbox-core/shared/components/minion-base-drawer", () => ({}));
jest.mock("saltbox-core/store", () => ({
  apiCoreStore: {
    tasksApi: {
      taskRun: jest.fn(),
      taskRetrieve: jest.fn(),
      tasksMinions: jest.fn(),
    },
    policiesApi: {
      policyRun: jest.fn(),
      policyStop: jest.fn(),
      policyRestartFailed: jest.fn(),
      policyRetrieve: jest.fn(),
      policiesStatuses: jest.fn(),
      policiesMinions: jest.fn(),
      policyJobsReturns: jest.fn(),
      policyUpdate: jest.fn(),
    },
  },
}));
const api = jest.mocked(apiCoreStore.policiesApi);
beforeEach(() => {
  jest.resetAllMocks();
});

const policy = (data: object = {}, modified = "2026-01-01", type = "stopped") =>
  PolicyModelFromJSON({
    id: "P",
    modified,
    status: { type, data },
    minions_count: { failed: 2 },
    parent_id: null,
    condition: null,
    weight: 0,
  });
const removed = { reason: "target_query_removed" };
const conflict = {
  reason: "incompatible_dependencies",
  conflict_type: "only_failed",
  requirements: [{ task_id: "old", result_type: "only_failed" }],
  target_query_removed: true,
};

function makeStore(data: object = {}, confirm = jest.fn().mockResolvedValue(true)) {
  const store = new TaskStore(ExecutionKind.Policy, "P", confirm);
  store.updateTasks([policy(data)]);
  api.policiesMinions.mockResolvedValue({ data: [], total: 0 });
  return store;
}

const minion = (id: string, status = "failed", modified = "2026-01-01") =>
  PolicyMinionListResponseFromJSON({
    id,
    status,
    modified,
    minion_inner_id: id,
    minion_id: id,
    master: "master",
  });

function deferred<T>() {
  let resolve: (value: T) => void;
  let reject: (error: Error) => void;
  const promise = new Promise<T>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

it("distinguishes a root after deserialization from a task with a filter", () => {
  expect(isPolicyExecution(policy())).toBe(true);
  expect(isPolicyExecution(TaskModelFromJSON({ id: "T", target_query: { active: true } }))).toBe(
    false
  );
});
it.each([
  "multiple_parents",
  "self_reference",
  "missing_parent",
  "other_collection",
  "cycle",
  "invalid_condition",
  "only_failed",
  "future",
])("diagnoses %s and keeps both warnings", (conflict_type) => {
  expect(getPolicyMigration({ ...conflict, conflict_type })).toEqual({
    blocked: true,
    filterRemoved: true,
    conflict: conflict_type === "future" ? "unknown" : conflict_type,
    requirements: [{ taskId: "old", resultType: "only_failed" }],
  });
});
it("blocks all launches, permits a TTL-only PATCH, and never starts after resolution", async () => {
  const confirm = jest.fn();
  const store = makeStore(conflict, confirm);
  expect(store.canRun).toBe(false);
  await store.handleRunTask();
  await store.handleRestartFailed();
  await store.handleRestartFailedMinion("C");
  expect(confirm).not.toHaveBeenCalled();
  expect(api.policyRun).not.toHaveBeenCalled();
  expect(api.policyRestartFailed).not.toHaveBeenCalled();
  api.policyUpdate.mockResolvedValue(policy(conflict));
  await store.updateTaskTtl(null);
  expect(
    JSON.parse(
      JSON.stringify(
        PolicySafeUpdateSchemaToJSON(api.policyUpdate.mock.calls[0][0].PolicySafeUpdateSchema)
      )
    )
  ).toStrictEqual({ ttl_task: null });
  expect(store.canRestartFailed).toBe(false);
  store.updateTasks([policy({ reason: "dependencies_resolved" }, "2026-01-02")]);
  expect(store.canRun).toBe(true);
  expect(store.canRestartFailed).toBe(true);
  expect(api.policyRun).not.toHaveBeenCalled();
});
it("keeps Stop available on a running policy with blocked launches", async () => {
  const store = makeStore();
  store.updateTasks([policy(conflict, "2026-01-02", "running")]);
  expect(store.canRun).toBe(false);
  expect(store.canRestartFailed).toBe(false);
  expect(store.canStop).toBe(true);
  api.policyStop.mockResolvedValueOnce(policy(conflict, "2026-01-03", "stopping"));
  const stopping = store.handleStopTask();
  expect(store.canStop).toBe(false);
  await store.handleStopTask();
  await stopping;
  expect(api.policyStop).toHaveBeenCalledTimes(1);
  expect(store.canStop).toBe(false);
});
it("asks again on retry and never expands a missing minion ID to all failures", async () => {
  const confirm = jest.fn().mockResolvedValue(false);
  const store = makeStore(removed, confirm);
  await store.handleRunTask();
  await store.handleRestartFailed();
  await store.handleRestartFailedMinion("C");
  expect(confirm).toHaveBeenCalledTimes(3);
  expect(api.policyRun).not.toHaveBeenCalled();
  expect(api.policyRestartFailed).not.toHaveBeenCalled();
  await expect(store.handleRestartFailedMinion("")).rejects.toThrow();
  confirm.mockResolvedValue(true);
  api.policyRestartFailed.mockResolvedValue(policy(removed));
  await store.handleRestartFailedMinion("C");
  await store.handleRestartFailed();
  expect(api.policyRestartFailed.mock.calls.map(([req]) => req)).toEqual([
    { pid: "P", RestartFailedBody: { minions_by_ids: ["C"] } },
    { pid: "P", RestartFailedBody: {} },
  ]);
});
it.each(["handleRunTask", "handleRestartFailed"] as const)(
  "rechecks %s after confirmation",
  async (action) => {
    const confirm = jest.fn().mockResolvedValue(true);
    const store = makeStore(removed, confirm);
    const pending = store[action]();
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(store.canRun).toBe(false);
    expect(store.canRestartFailed).toBe(false);
    store.updateTasks([policy(conflict, "2026-01-02")]);
    await pending;
    expect(api.policyRun).not.toHaveBeenCalled();
    expect(api.policyRestartFailed).not.toHaveBeenCalled();
  }
);
it.each(["2026-01-01", "2026-01-02"])(
  "applies the conflict after a 409 with modified %s",
  async (modified) => {
    const store = makeStore();
    const error = new ResponseError({ status: 409 } as Response);
    api.policyRun.mockRejectedValueOnce(error);
    api.policyRetrieve.mockResolvedValueOnce(policy(conflict, modified));
    await expect(store.handleRunTask()).rejects.toBe(error);
    await waitFor(() => expect(store.migration?.blocked).toBe(true));
    expect(api.policyRetrieve).toHaveBeenCalledWith({ pid: "P" });
    await store.handleRunTask();
    await store.handleRestartFailed();
    expect(api.policyRun).toHaveBeenCalledTimes(1);
    expect(api.policyRestartFailed).not.toHaveBeenCalled();
  }
);
it.each(["2026-01-01", "2026-01-02"])(
  "keeps partial updates from %s without masking the status of the GET in flight",
  async (modified) => {
    const store = makeStore();
    api.policyRetrieve.mockResolvedValueOnce(policy(conflict));
    store.reload();
    const change = { ...policy({}, modified), weight: 150 };
    delete change.status;
    store.updateTasks([change]);
    await waitFor(() => expect(store.taskLoad.status).toBe("success"));
    expect(store.task).toMatchObject({ weight: 150 });
    expect(store.migration?.blocked).toBe(true);
  }
);

it.each([ExecutionKind.Task, ExecutionKind.Policy])(
  "clears a missing %s after a failed action until a successful retry",
  async (kind) => {
    const tasks = jest.mocked(apiCoreStore.tasksApi);
    const store = new TaskStore(kind, "P", jest.fn());
    store.taskLoad.bind();
    const missing = new ResponseError({ status: 404 } as Response);
    const row = PolicyMinionListResponseFromJSON({ id: "row", status: "failed" });
    const list = { data: [row], total: 1 };
    const task = TaskModelFromJSON({
      id: "P",
      modified: "2026-01-01",
      status: { type: "created" },
    });
    if (kind === ExecutionKind.Policy) {
      api.policyRetrieve.mockResolvedValueOnce(policy()).mockRejectedValueOnce(missing);
      api.policiesMinions.mockResolvedValue(list);
      api.policyRun.mockRejectedValueOnce(missing);
    } else {
      tasks.taskRetrieve.mockResolvedValueOnce(task).mockRejectedValueOnce(missing);
      tasks.tasksMinions.mockResolvedValue({ data: [], total: 0 });
      tasks.taskRun.mockRejectedValueOnce(missing);
    }

    store.reload();
    await waitFor(() => expect(store.taskMinionsLoad.status).toBe("success"));
    expect(store.task?.id).toBe("P");
    if (kind === ExecutionKind.Policy) {
      expect(api.policyRetrieve).toHaveBeenCalledWith({ pid: "P" });
      expect(api.policiesMinions).toHaveBeenCalledWith(expect.objectContaining({ pid: "P" }));
    } else {
      expect(tasks.taskRetrieve).toHaveBeenCalledWith({ tid: "P" });
      expect(tasks.tasksMinions).toHaveBeenCalledWith(expect.objectContaining({ tid: "P" }));
    }
    await expect(store.handleRunTask()).rejects.toBe(missing);
    await waitFor(() => expect(store.taskLoad.error?.status).toBe(404));
    expect(store.taskLoad.isInitialLoad).toBe(true);
    store.updateTasks([kind === ExecutionKind.Policy ? policy() : task]);
    store.updateMinions([row]);
    expect(store.task).toBeNull();
    expect(store.totalMinions).toBe(0);
    expect(store.minions).toEqual([]);
    expect(store.canRestartFailed).toBe(false);
    await store.handleRunTask();
    expect(kind === ExecutionKind.Policy ? api.policyRun : tasks.taskRun).toHaveBeenCalledTimes(1);
    if (kind === ExecutionKind.Policy) api.policyRetrieve.mockResolvedValueOnce(policy(conflict));
    else tasks.taskRetrieve.mockResolvedValueOnce(task);
    store.taskLoad.retry();
    await waitFor(() => expect(store.task?.id).toBe("P"));
    if (kind === ExecutionKind.Policy) expect(store.migration?.blocked).toBe(true);
    store.taskLoad.unbind();
  }
);

it("keeps the card available after a temporary refresh error", async () => {
  const store = makeStore();
  store.taskLoad.bind();
  api.policyRetrieve
    .mockResolvedValueOnce(policy())
    .mockRejectedValueOnce(new ResponseError({ status: 503 } as Response));
  await store.taskLoad.run();
  store.reload();
  await waitFor(() => expect(store.taskLoad.error?.status).toBe(503));
  expect(store.taskLoad.isInitialLoad).toBe(false);
  expect(store.task?.id).toBe("P");
  store.taskLoad.unbind();
});

it.each(["refresh", "retry"])(
  "blocks a missing card on %s and allows a later retry",
  async (mode) => {
    const store = makeStore();
    store.taskLoad.bind();
    api.policyRetrieve.mockResolvedValueOnce(policy());
    api.policiesMinions.mockResolvedValueOnce({ data: [minion("a")], total: 1 });
    await store.taskLoad.run();
    await waitFor(() => expect(store.totalMinions).toBe(1));
    store.setTaskJobReturnsContext(store.minions[0]);
    if (mode === "retry") {
      api.policyRetrieve.mockRejectedValueOnce(new ResponseError({ status: 503 } as Response));
      store.reload();
      await waitFor(() => expect(store.taskLoad.error?.status).toBe(503));
    }
    api.policyRetrieve.mockRejectedValueOnce(new ResponseError({ status: 404 } as Response));
    if (mode === "retry") store.taskLoad.retry();
    else store.reload();
    await waitFor(() => expect(store.taskLoad.error?.status).toBe(404));
    expect(store.taskLoad.isInitialLoad).toBe(true);
    expect(store.task).toBeNull();
    expect(store.minions).toEqual([]);
    expect(store.totalMinions).toBe(0);
    expect(store.taskJobReturnsContext).toBeNull();
    await store.handleRunTask();
    await store.handleRestartFailed();
    expect(api.policyRun).not.toHaveBeenCalled();
    expect(api.policyRestartFailed).not.toHaveBeenCalled();
    expect(api.policyRetrieve).toHaveBeenCalledTimes(mode === "retry" ? 3 : 2);
    api.policyRetrieve.mockResolvedValueOnce(policy(conflict));
    store.taskLoad.retry();
    await waitFor(() => expect(store.migration?.blocked).toBe(true));
    store.taskLoad.unbind();
  }
);

it("ignores an obsolete 404 after a newer card load", async () => {
  const store = makeStore();
  const stale = deferred<ReturnType<typeof policy>>();
  api.policyRetrieve.mockReturnValueOnce(stale.promise).mockResolvedValueOnce(policy(conflict));
  const pending = store.taskLoad.run();
  await store.taskLoad.run();
  stale.reject(new ResponseError({ status: 404 } as Response));
  await pending;
  expect(store.taskLoad.error).toBeNull();
  expect(store.migration?.blocked).toBe(true);
});

it.each([ExecutionKind.Task, ExecutionKind.Policy])(
  "disables actions for a %s without status",
  async (kind) => {
    const store = new TaskStore(kind, "P", jest.fn());
    const raw = { id: "P", modified: "2026-01-01", minions_count: { failed: 1 } };
    store.updateTasks([
      kind === ExecutionKind.Policy ? PolicyModelFromJSON(raw) : TaskModelFromJSON(raw),
    ]);
    expect(store.migration).toBeNull();
    expect(store.canRestartFailed).toBe(false);
    await store.handleRunTask();
    await store.handleStopTask();
    expect(api.policyRun).not.toHaveBeenCalled();
    expect(apiCoreStore.tasksApi.taskRun).not.toHaveBeenCalled();
  }
);

it("refreshes the results of the open row after reconnect and skips the closed drawer", async () => {
  const store = makeStore();
  const row = minion("a");
  api.policyRetrieve.mockResolvedValue(policy());
  api.policyJobsReturns
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce([JobReturnModelFromJSON({ id: "job" })]);
  store.applyTaskJobReturnsDrawerMinionFromTableRow(row, row.id);
  await store.loadTaskJobReturns(row.id);
  expect(api.policyJobsReturns.mock.calls[0][0]).toEqual({
    pid: "P",
    policy_minion_mongo_id: row.id,
  });
  store.reload();
  await waitFor(() => expect(store.taskJobReturns).toHaveLength(1));
  expect(api.policyJobsReturns).toHaveBeenCalledTimes(2);
  store.resetTaskJobReturns();
  store.reload();
  await waitFor(() => expect(store.taskLoad.status).toBe("success"));
  expect(api.policyJobsReturns).toHaveBeenCalledTimes(2);
});

it("does not refresh another row opened during reconnect", async () => {
  const store = makeStore();
  const reconnect = deferred<ReturnType<typeof policy>>();
  api.policyRetrieve.mockReturnValueOnce(reconnect.promise);
  api.policyJobsReturns.mockResolvedValue([]);
  store.setTaskJobReturnsContext(minion("a"));
  store.reload();
  store.resetTaskJobReturns();
  store.applyTaskJobReturnsDrawerMinionFromTableRow(minion("b"), "b");
  await store.loadTaskJobReturns("b");
  reconnect.resolve(policy());
  await waitFor(() => expect(store.taskLoad.status).toBe("success"));
  expect(api.policyJobsReturns).toHaveBeenCalledTimes(1);
});

it("reconciles an open drawer after a slow initial response across reconnect", async () => {
  const store = makeStore();
  const initial = deferred<Awaited<ReturnType<typeof api.policyJobsReturns>>>();
  api.policyRetrieve.mockResolvedValueOnce(policy());
  api.policyJobsReturns
    .mockReturnValueOnce(initial.promise)
    .mockResolvedValueOnce([JobReturnModelFromJSON({ id: "job" })]);
  store.applyTaskJobReturnsDrawerMinionFromTableRow(minion("a"), "a");
  const pending = store.loadTaskJobReturns("a");
  store.reload();
  await waitFor(() => expect(store.taskLoad.status).toBe("success"));
  initial.resolve([]);
  await pending;
  await waitFor(() => expect(store.taskJobReturns).toHaveLength(1));
  expect(api.policyJobsReturns).toHaveBeenCalledTimes(2);
});

it("replaces a previous failure after restart when the list has the same modified", async () => {
  const store = makeStore();
  api.policiesMinions
    .mockResolvedValueOnce({ data: [minion("a")], total: 1 })
    .mockResolvedValueOnce({ data: [minion("a", "pending")], total: 1 });
  api.policyRestartFailed.mockResolvedValueOnce(policy({}, "2026-01-02", "running"));
  store.loadMinions();
  await waitFor(() => expect(store.minions[0]?.status).toBe("failed"));

  await store.handleRestartFailed();
  await waitFor(() => expect(store.taskMinionsLoad.status).toBe("success"));
  expect(store.minions[0].status).toBe("pending");
  expect(api.policiesMinions).toHaveBeenCalledTimes(2);
});

it.each(["2026-01-01", "2026-01-02"])(
  "applies only the fields received during the list request for event %s",
  async (modified) => {
    const store = makeStore();
    const slow = deferred<Awaited<ReturnType<typeof api.policiesMinions>>>();
    api.policiesMinions
      .mockResolvedValueOnce({ data: [minion("a"), minion("b")], total: 2 })
      .mockReturnValueOnce(slow.promise);
    store.loadMinions();
    await waitFor(() => expect(store.totalMinions).toBe(2));

    store.loadMinions();
    const partial = { ...minion("b", "failed", modified), count_runs: 2 };
    delete partial.status;
    store.updateMinions([minion("a", "success", modified), partial]);
    slow.resolve({ data: [minion("a", "pending"), minion("b", "pending")], total: 2 });
    await waitFor(() => expect(store.taskMinionsLoad.status).toBe("success"));
    expect(store.minions).toMatchObject([
      { status: "success" },
      { status: "pending", count_runs: 2 },
    ]);
    expect(api.policiesMinions).toHaveBeenCalledTimes(2);
  }
);

it("does not replay a visible event from a superseded request over the next list", async () => {
  const store = makeStore();
  const slow = deferred<Awaited<ReturnType<typeof api.policiesMinions>>>();
  api.policiesMinions
    .mockResolvedValueOnce({ data: [minion("a", "pending")], total: 1 })
    .mockReturnValueOnce(slow.promise)
    .mockResolvedValueOnce({ data: [minion("a", "success")], total: 1 });
  store.loadMinions();
  await waitFor(() => expect(store.minions[0]?.status).toBe("pending"));
  store.loadMinions();
  store.updateMinions([minion("a", "failed")]);
  expect(store.minions[0].status).toBe("failed");
  store.loadMinions();
  await waitFor(() => expect(store.minions[0].status).toBe("success"));
  slow.resolve({ data: [minion("a", "pending")], total: 1 });
  await slow.promise;
  expect(store.minions[0].status).toBe("success");
});

it("retains the page for stale and off-page events until a visible row changes", async () => {
  const store = makeStore();
  const slow = deferred<Awaited<ReturnType<typeof api.policiesMinions>>>();
  api.policiesMinions
    .mockResolvedValueOnce({ data: [minion("a")], total: 2 })
    .mockReturnValueOnce(slow.promise);
  store.loadMinions();
  await waitFor(() => expect(store.totalMinions).toBe(2));
  const page = store.minions;
  store.updateMinions([minion("a")]);
  expect(store.minions).toBe(page);
  store.updateMinions([minion("a", "pending", "2025-12-31")]);
  expect(store.minions).toBe(page);
  expect(api.policiesMinions).toHaveBeenCalledTimes(1);
  store.updateMinions([minion("b")]);
  expect(store.minions).toBe(page);
  expect(api.policiesMinions).toHaveBeenCalledTimes(2);
  store.updateMinions([minion("a", "success", "2026-01-02")]);
  expect(store.minions).not.toBe(page);
  expect(store.minions[0].status).toBe("success");
  slow.resolve({ data: [minion("a")], total: 2 });
  await waitFor(() => expect(store.taskMinionsLoad.status).toBe("success"));
  expect(store.minions[0].status).toBe("success");
});

it("keeps a successful row out of the failed page even if REST is still behind", async () => {
  const store = makeStore();
  const failed = { data: [minion("a")], total: 1 };
  api.policiesMinions.mockResolvedValue(failed);
  store.setMinionCategoryFilter("failed");
  await waitFor(() => expect(store.totalMinions).toBe(1));
  store.updateMinions([minion("a", "success", "2026-01-02")]);
  expect(store.minions).toEqual([]);
  await waitFor(() => expect(store.taskMinionsLoad.status).toBe("success"));
  expect(store.minions).toEqual([]);
  expect(store.totalMinions).toBe(0);
  expect(api.policiesMinions).toHaveBeenCalledTimes(3);
});

it("coalesces off-page batches into one trailing request and fills the filtered page", async () => {
  const store = makeStore();
  const slow = deferred<Awaited<ReturnType<typeof api.policiesMinions>>>();
  api.policiesMinions
    .mockReturnValueOnce(slow.promise)
    .mockResolvedValueOnce({ data: [minion("b")], total: 1 });
  store.setMinionCategoryFilter("failed");
  for (const id of ["a", "c", "d"]) {
    store.updateMinions([minion(id, "success", "2026-01-02")]);
  }
  expect(api.policiesMinions).toHaveBeenCalledTimes(1);
  slow.resolve({ data: [minion("a")], total: 2 });
  await waitFor(() => expect(store.minions[0]?.id).toBe("b"));
  expect(store.totalMinions).toBe(1);
  expect(api.policiesMinions).toHaveBeenCalledTimes(2);
});

it.each(["2026-01-01", "2026-01-02"])(
  "preserves an event from %s when a row first appears in the trailing response",
  async (modified) => {
    const store = makeStore();
    const slow = deferred<Awaited<ReturnType<typeof api.policiesMinions>>>();
    api.policiesMinions
      .mockReturnValueOnce(slow.promise)
      .mockResolvedValueOnce({ data: [minion("a")], total: 1 });
    store.loadMinions();
    store.updateMinions([minion("a", "success", modified)]);
    slow.resolve({ data: [], total: 0 });
    await waitFor(() => expect(store.minions[0]?.status).toBe("success"));
    expect(api.policiesMinions).toHaveBeenCalledTimes(2);
  }
);

it("reconciles an event once even if the request in flight fails", async () => {
  const store = makeStore();
  const slow = deferred<Awaited<ReturnType<typeof api.policiesMinions>>>();
  api.policiesMinions
    .mockReturnValueOnce(slow.promise)
    .mockResolvedValueOnce({ data: [minion("a")], total: 1 });
  store.taskMinionsLoad.bind();
  store.loadMinions();
  store.updateMinions([minion("a")]);
  slow.reject(new ResponseError({ status: 503 } as Response));
  await waitFor(() => expect(store.totalMinions).toBe(1));
  expect(api.policiesMinions).toHaveBeenCalledTimes(2);
  store.taskMinionsLoad.unbind();
});

it.each(["filter", "page"])(
  "changes the %s immediately and drops the previous queued refresh",
  async (change) => {
    const store = makeStore();
    const slow = deferred<Awaited<ReturnType<typeof api.policiesMinions>>>();
    const status = change === "filter" ? "success" : "failed";
    api.policiesMinions
      .mockReturnValueOnce(slow.promise)
      .mockResolvedValue({ data: [minion("b", status)], total: 51 });
    store.setMinionCategoryFilter("failed");
    store.updateMinions([minion("a")]);
    if (change === "filter") store.setMinionCategoryFilter("success");
    else store.handleMinionsLazyLoad({ pageIndex: 1, pageSize: 50 }, store.minionsSorting);
    expect(api.policiesMinions).toHaveBeenCalledTimes(2);
    expect(api.policiesMinions.mock.calls[1][0].TaskMinionListBody).toMatchObject({
      query: { status },
      skip: change === "page" ? 50 : 0,
    });
    await waitFor(() => expect(store.minions[0]?.id).toBe("b"));
    slow.resolve({ data: [minion("a")], total: 1 });
    await slow.promise;
    expect(store.minions[0]?.id).toBe("b");
    expect(api.policiesMinions).toHaveBeenCalledTimes(2);
  }
);

it("keeps newer socket events across late GET, run and minion list responses", async () => {
  const store = makeStore();
  api.policyRun.mockResolvedValue(policy());
  const running = store.handleRunTask();
  store.updateTasks([policy(conflict, "2026-01-03"), { ...policy({}, "2026-01-05"), id: "other" }]);
  await running;
  api.policyRetrieve.mockResolvedValueOnce(policy({}, "2026-01-02"));
  const row = (id: string, modified: string, status: string) =>
    PolicyMinionListResponseFromJSON({ id, modified, status, minion_inner_id: null });
  api.policiesMinions.mockResolvedValueOnce({
    data: [row("a", "2026-01-01", "pending"), row("b", "2026-01-01", "pending")],
    total: 2,
  });
  store.reload();
  store.updateMinions([row("a", "2026-01-04", "unreachable"), row("a", "2026-01-02", "blocked")]);
  await waitFor(() => expect(store.totalMinions).toBe(2));
  expect(store.task?.id).toBe("P");
  expect(store.migration?.blocked).toBe(true);
  expect(store.minions.map((m) => m.status)).toEqual(["unreachable", "pending"]);
});

it("merges partial events with the first GET and clears the dependency only for explicit nulls", async () => {
  const store = new TaskStore(ExecutionKind.Policy, "P", jest.fn());
  const base = { ...policy(conflict), parent_id: "root", condition: "any" as const };
  api.policyRetrieve.mockResolvedValueOnce(base);
  api.policiesMinions.mockResolvedValueOnce({ data: [], total: 0 });
  store.reload();
  const delta = { ...base, modified: "2026-01-02", weight: 200 };
  delete delta.condition;
  delete delta.parent_id;
  delete delta.status;
  store.updateTasks([delta]);
  await waitFor(() => expect(store.task?.id).toBe("P"));
  expect(store.task).toMatchObject({ weight: 200, parent_id: "root", condition: "any" });
  expect(store.migration?.blocked).toBe(true);
  store.updateTasks([{ ...delta, modified: "2026-01-03", parent_id: null, condition: null }]);
  expect(store.task).toMatchObject({ parent_id: null, condition: null });
  expect(store.migration?.blocked).toBe(true);
});
it.each([
  [true, { parent_id: "root", condition: "any" }],
  [false, { parent_id: null, condition: null }],
])("confirms the migrated dependency (keep=%s) with an explicit pair", async (keep, expected) => {
  const store = makeStore();
  store.updateTasks([{ ...policy(conflict, "2026-01-02"), parent_id: "root", condition: "any" }]);
  expect(store.migratedDependency).toEqual({ parentId: "root", condition: "any" });
  api.policyUpdate.mockResolvedValueOnce(policy({ reason: "dependencies_resolved" }, "2026-01-03"));
  await store.resolveDependencies(keep);
  expect(
    JSON.parse(
      JSON.stringify(
        PolicySafeUpdateSchemaToJSON(api.policyUpdate.mock.calls[0][0].PolicySafeUpdateSchema)
      )
    )
  ).toStrictEqual(expected);
  expect(store.migration).toMatchObject({ blocked: false, filterRemoved: true });
  expect(store.canRun).toBe(true);
  expect(api.policyRun).not.toHaveBeenCalled();
});
it("does not offer to keep a dependency that migration reset", async () => {
  const store = makeStore(conflict);
  expect(store.migratedDependency).toBeNull();
  await expect(store.resolveDependencies(true)).rejects.toThrow();
  expect(api.policyUpdate).not.toHaveBeenCalled();
});
it("skips resolution without a conflict and reloads the card after a stale parent", async () => {
  await makeStore(removed).resolveDependencies(false);
  expect(api.policyUpdate).not.toHaveBeenCalled();

  const store = makeStore();
  store.updateTasks([{ ...policy(conflict, "2026-01-02"), parent_id: "root", condition: "any" }]);
  api.policyUpdate.mockRejectedValueOnce(new ResponseError({ status: 422 } as Response));
  api.policyRetrieve.mockResolvedValueOnce(policy(conflict, "2026-01-03"));
  await expect(store.resolveDependencies(true)).rejects.toBeInstanceOf(ResponseError);
  await waitFor(() => expect(store.migratedDependency).toBeNull());
  expect(store.migration?.blocked).toBe(true);
  expect(store.isResolveDependenciesLoading).toBe(false);
});

const resolved = { reason: "dependencies_resolved" };
it("still requires scope confirmation after resolving an independent dependency conflict", async () => {
  const confirm = jest.fn().mockResolvedValue(false);
  const store = makeStore(conflict, confirm);
  api.policyUpdate.mockResolvedValueOnce(policy(resolved, "2026-01-03", "stopping"));
  await store.resolveDependencies(false);
  store.updateTasks([policy(resolved, "2026-01-04")]);
  await store.handleRunTask();
  await store.handleRestartFailed();
  await store.handleRestartFailedMinion("C");
  expect(confirm).toHaveBeenCalledTimes(3);
  expect(api.policyRun).not.toHaveBeenCalled();
  expect(api.policyRestartFailed).not.toHaveBeenCalled();
  expect(api.policiesStatuses).not.toHaveBeenCalled();
});

it.each([true, false])(
  "restores filter removal (%s) from history on a cold load",
  async (removed) => {
    api.policiesStatuses.mockResolvedValueOnce({
      data: [PolicyStatusModelFromJSON({ data: { ...conflict, target_query_removed: removed } })],
      total: 1,
    });
    const store = makeStore(resolved);
    expect(store.canRun).toBe(false);
    expect(store.canRestartFailed).toBe(false);
    await waitFor(() => expect(store.canRun).toBe(true));
    expect(!!store.migration?.filterRemoved).toBe(removed);
    expect(api.policiesStatuses).toHaveBeenCalledTimes(1);
  }
);

it("ignores stale history and requires scope confirmation if history is unavailable", async () => {
  api.policiesStatuses.mockRejectedValueOnce(new Error("offline"));
  const confirm = jest.fn().mockResolvedValue(false);
  const store = makeStore(resolved, confirm);
  await waitFor(() => expect(store.scopeUnknown).toBe(true));
  await store.handleRunTask();
  expect(confirm).toHaveBeenCalledTimes(1);
  api.policiesStatuses.mockRejectedValueOnce(new Error("offline"));
  const other = makeStore(resolved);
  other.updateTasks([policy({}, "2026-01-02")]);
  await Promise.resolve();
  expect(other.scopeUnknown).toBe(false);
  expect(other.migration).toBeNull();
});
