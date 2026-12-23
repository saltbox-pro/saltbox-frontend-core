import {
  ResponseError,
  PolicyCondition,
  PolicySafeUpdateSchemaToJSON,
  type PolicyModel,
} from "@saltbox/saltbox-core-api-client";
import { waitFor } from "@testing-library/react";
import { when } from "mobx";

import { ExecutionKind } from "saltbox-core/shared/execution";
import { apiCoreStore } from "saltbox-core/store";
import { TaskStore } from "saltbox-core/store/task-store";

import { initialDraft, reconcile, valid } from "../helpers/policy-edit";

import { PolicyEditor } from "./policy-editor";

jest.mock("saltbox-core/shared/components/minion-base-drawer", () => ({}));
jest.mock("saltbox-core/store", () => ({
  apiCoreStore: {
    policiesApi: { policyRetrieve: jest.fn(), policyUpdate: jest.fn() },
    minionCollectionsApi: { minionCollectionPoliciesList: jest.fn() },
  },
}));
const read = jest.mocked(apiCoreStore.policiesApi.policyRetrieve);
const write = jest.mocked(apiCoreStore.policiesApi.policyUpdate);
const list = jest.mocked(apiCoreStore.minionCollectionsApi.minionCollectionPoliciesList);
let taskStore: TaskStore;
const report = jest.fn();
const policy = {
  id: "P",
  created: "a",
  modified: "a",
  target_collection: { slug: "s" },
  description: "old",
  weight: 1000,
  retry_delay: 60,
  max_retries: 0,
  batch_size: 0,
  max_jobs_count_at_same_time: 1,
} as PolicyModel;
const row = { id: "P", created: "a", modified: "a", weight: 1000 };
beforeEach(() => {
  jest.resetAllMocks();
  taskStore = new TaskStore(ExecutionKind.Policy, policy.id, jest.fn());
  read.mockResolvedValue(policy);
  list.mockResolvedValue([row]);
  write.mockResolvedValue({ ...policy, description: "new" });
});
async function start() {
  const editor = PolicyEditor.open(policy, taskStore, report);
  editor.edit();
  await when(() => !editor.checking);
  editor.change({ ...editor.draft, description: "new" });
  return editor;
}

it("keeps the opening requests when switching modes and discarding an early draft", async () => {
  let finish: (rows: (typeof row)[]) => void;
  list.mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    })
  );
  const editor = PolicyEditor.open(policy, taskStore, report);
  editor.edit();
  await when(() => !!editor.draft);
  editor.change({ ...editor.draft, description: "early" });
  editor.discard();
  expect(editor.checking).toBe(true);
  finish([row]);
  await when(() => !editor.checking);
  editor.edit();
  expect(editor.draft.description).toBe("old");
  expect(editor.placement.ready).toBe(true);
  expect(editor.dirty).toBe(false);
  expect(read).toHaveBeenCalledTimes(1);
  expect(list).toHaveBeenCalledTimes(1);
  expect(write).not.toHaveBeenCalled();
});

it("ignores a late parent selection after the draft is discarded", async () => {
  const editor = await start();
  const lateChange = { ...editor.draft, parent_id: "Q" };
  editor.discard();
  editor.change(lateChange);
  expect(editor.draft).toBeUndefined();
  editor.edit();
  expect(editor.draft).toEqual(initialDraft(policy));
  expect(write).not.toHaveBeenCalled();
});

it("uses the last checked card and tree after discarding a conflicting edit", async () => {
  const editor = await start();
  const changed = { ...policy, description: "remote", weight: 20 };
  read.mockResolvedValue(changed);
  list.mockResolvedValue([{ ...row, weight: 20 }]);
  await editor.check(true);
  expect(editor.conflicts).toHaveLength(1);
  editor.discard();
  editor.edit();
  expect(editor.draft).toMatchObject({ description: "remote", weight: "20" });
  expect(editor.placement.tree.byId.get("P").weight).toBe(20);
  expect(editor.conflicts).toHaveLength(0);
  expect(read).toHaveBeenCalledTimes(2);
  expect(list).toHaveBeenCalledTimes(2);
  expect(write).not.toHaveBeenCalled();
});

it("normalizes units, validates input and serializes explicit nulls without other keys", () => {
  const child = { ...policy, parent_id: "A", condition: PolicyCondition.Any };
  const draft = initialDraft(policy);
  draft.weight = "";
  draft.retry_delay = { unit: "minutes", value: 1 };
  expect(valid(draft)).toBe(true);
  expect(reconcile(policy, draft, policy, false).patch).toEqual({});
  expect(
    JSON.stringify(PolicySafeUpdateSchemaToJSON(reconcile(child, draft, child, false).patch))
  ).toBe('{"parent_id":null,"condition":null}');
  expect(
    reconcile(
      child,
      { ...initialDraft(child), condition: PolicyCondition.OnlySuccess },
      child,
      false
    ).patch
  ).toEqual({ parent_id: "A", condition: "only_success" });
  for (const weight of ["-", "1.5", "9007199254740992"])
    expect(valid({ ...draft, weight })).toBe(false);
  expect(valid({ ...draft, max_jobs_count_at_same_time: 0 })).toBe(false);
  expect(valid({ ...draft, max_retries: 0.5 })).toBe(false);
});

it("uses the placement default for missing weights without patching saved zero settings", async () => {
  const saved = { ...policy, weight: undefined, retry_delay: 0 };
  read.mockResolvedValue(saved);
  const editor = PolicyEditor.open(saved, taskStore, report);
  editor.edit();
  await when(() => !editor.checking);
  expect(editor.inconsistent).toBe(false);
  expect(editor.draft).toMatchObject({
    weight: "1000",
    batch_size: 0,
    max_retries: 0,
    retry_delay: { value: 0, unit: "seconds" },
  });
  expect(editor.dirty).toBe(false);
  editor.change({ ...editor.draft, weight: "0" });
  expect(editor.canSave).toBe(true);
  expect(editor.changes.patch).toStrictEqual({ weight: 0 });
  editor.close();
});

it("keeps server execution settings and patches only the changed parallel job limit", async () => {
  const editor = await start();
  editor.change({
    ...editor.draft,
    description: policy.description,
    max_jobs_count_at_same_time: 4,
  });
  const fresh = { ...policy, batch_size: 7, max_retries: 3, retry_delay: 0 };
  read.mockResolvedValue(fresh);
  write.mockResolvedValue({ ...fresh, max_jobs_count_at_same_time: 4 });
  await editor.check(true);
  expect(write.mock.calls[0][0]).toEqual({
    pid: policy.id,
    PolicySafeUpdateSchema: { max_jobs_count_at_same_time: 4 },
  });
  editor.close();
});

it("requires explicit migration resolution even for an unchanged pair", () => {
  const blocked = {
    ...policy,
    status: {
      type: "stopped",
      created: "a",
      modified: "a",
      data: { reason: "incompatible_dependencies" },
    },
  } as PolicyModel;
  const draft = initialDraft(blocked);
  expect(reconcile(blocked, { ...draft, description: "" }, blocked, false).patch).toEqual({
    description: "",
  });
  expect(reconcile(blocked, draft, blocked, true)).toMatchObject({
    patch: { parent_id: null, condition: null },
    outcome: "unchanged",
  });
  expect(
    reconcile(
      blocked,
      draft,
      { ...blocked, status: { ...blocked.status, data: { reason: "dependencies_resolved" } } },
      true
    ).outcome
  ).toBe("present");
});

it("ignores double submit and invalidates checks after changes or exit", async () => {
  const e = await start();
  const check = e.check(true);
  await e.check(true);
  e.change({ ...e.draft, weight: "-" });
  await check;
  expect(e.dirty).toBe(true);
  expect(e.canSave).toBe(false);
  e.change({ ...e.draft, weight: "50" });
  const late = e.check(true);
  e.close();
  await late;
  expect(read).toHaveBeenCalledTimes(3);
  expect(write).not.toHaveBeenCalled();
});

it.each([
  ["weight", { weight: 0 }],
  ["parent", { parent_id: "R" }],
  ["condition", { condition: PolicyCondition.OnlySuccess }],
] as const)(
  "retries a %s mismatch once and merges the pair after a manual read",
  async (_, mismatch) => {
    const e = await start();
    const parents = [
      { ...row, id: "Q" },
      { ...row, id: "R" },
    ];
    const settings = { weight: 200, parent_id: "Q", condition: PolicyCondition.Any };
    read.mockResolvedValue({ ...policy, ...settings });
    list.mockResolvedValue([...parents, { ...row, ...settings, ...mismatch }]);
    await e.check(true);
    expect(read).toHaveBeenCalledTimes(3);
    expect(list).toHaveBeenCalledTimes(3);
    expect(e.inconsistent).toBe(true);
    expect(e.canSave).toBe(false);
    await e.check(true);
    expect(read).toHaveBeenCalledTimes(3);
    expect(list).toHaveBeenCalledTimes(3);
    list.mockResolvedValue([...parents, { ...row, ...settings }]);
    await e.check();
    expect(write).not.toHaveBeenCalled();
    expect(e.draft).toMatchObject({ ...settings, weight: "200", description: "new" });
    expect(e.canSave).toBe(true);
    write.mockResolvedValueOnce({ ...policy, ...settings, description: "new" });
    await e.check(true);
    expect(write.mock.calls[0][0]).toEqual({
      pid: "P",
      PolicySafeUpdateSchema: { description: "new" },
    });
    await when(() => !e.checking);
  }
);

it("ignores differences in status and counters when checking the card against the tree", async () => {
  read.mockResolvedValue({
    ...policy,
    status: { type: "running", created: "a", modified: "b" },
    minions_count: { failed: 5 },
  });
  list.mockResolvedValue([{ ...row, status: { type: "stopped", created: "a", modified: "a" } }]);
  const e = await start();
  expect(e.canSave).toBe(true);
  expect(read).toHaveBeenCalledTimes(1);
  expect(list).toHaveBeenCalledTimes(1);
  expect(write).not.toHaveBeenCalled();
});

it("requires fresh confirmation for each changed neighbor and field", async () => {
  const e = await start();
  e.change({ ...e.draft, weight: "50" });
  for (const id of ["A", "B"]) {
    list.mockResolvedValue([row, { ...row, id }]);
    read.mockResolvedValue({ ...policy, description: id });
    await e.check(true);
    expect(e.warnings).toContain("changed");
    expect(e.conflicts[0].server).toBe(id);
    expect(write).not.toHaveBeenCalled();
  }
  await e.check(true);
  expect(write).toHaveBeenCalledTimes(1);
});

it("times out only the PATCH after 30 seconds and verifies it without resending", async () => {
  const e = await start();
  write.mockImplementationOnce((_, options: RequestInit) => {
    const { signal } = options;
    return new Promise((_, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason));
    });
  });
  read.mockResolvedValueOnce(policy).mockResolvedValue({ ...policy, description: "new" });
  jest.useFakeTimers();
  try {
    const saving = e.check(true);
    await jest.advanceTimersByTimeAsync(29_999);
    expect(e.writing).toBe(true);
    expect(read).toHaveBeenCalledTimes(2);
    await jest.advanceTimersByTimeAsync(1);
    expect(e.writing).toBe(false);
    await saving;
    expect(e.editing).toBe(false);
    expect(e.base.description).toBe("new");
    expect(read).toHaveBeenCalledTimes(3);
    expect(list).toHaveBeenCalledTimes(3);
    expect(report).toHaveBeenCalledWith("present", true);
    expect(write).toHaveBeenCalledTimes(1);
  } finally {
    jest.useRealTimers();
  }
});

it("reattaches after navigation and checks an unknown result by GET only", async () => {
  const e = await start();
  const fail = pendingWrite();
  const check = e.check(true);
  await when(() => e.writing);
  e.close();
  const page = new TaskStore(ExecutionKind.Policy, policy.id, jest.fn());
  const details = PolicyEditor.open(policy, page, report);
  expect(details.writing).toBe(true);
  read.mockRejectedValueOnce(new TypeError("offline"));
  fail();
  await check;
  expect(details.unknown).toBe(true);
  expect(details.draft.description).toBe("new");
  read.mockResolvedValue({ ...policy, description: "new" });
  details.edit();
  await when(() => !details.checking);
  expect(details.editing).toBe(false);
  expect(details.base.description).toBe("new");
  expect(list).toHaveBeenCalledTimes(4);
  expect(report).toHaveBeenCalledWith("present", true);
  expect(write).toHaveBeenCalledTimes(1);
});

it("blocks fractional seconds and keeps duration units when merging", () => {
  const draft = initialDraft(policy);
  draft.retry_delay = { unit: "minutes", value: 0.01 };
  expect(valid(draft)).toBe(false);
  draft.retry_delay.value = 0.5;
  const partial = reconcile(
    policy,
    { ...draft, description: "new" },
    { ...policy, description: "new" },
    false
  );
  expect(partial.draft.retry_delay).toEqual(draft.retry_delay);
  expect(partial.patch).toEqual({ retry_delay: 30 });
  expect(partial.outcome).toBe("partial");
});

it("rejects incomplete or rounded delay text and compares exact seconds", () => {
  const draft = initialDraft(policy);
  for (const value of ["", "-", "1.", "1,5", "1e2", "0.99999999999999999", "9007199254740991.1"]) {
    draft.retry_delay = { value, unit: "seconds" };
    expect(valid(draft)).toBe(false);
  }
  draft.retry_delay = { value: "100000000000000.02", unit: "minutes" };
  expect(valid(draft)).toBe(false);
  draft.retry_delay = { value: "01,000", unit: "minutes" };
  expect(valid(draft)).toBe(true);
  expect(reconcile(policy, draft, policy, false).patch).toEqual({});
  draft.retry_delay = { value: "0.0025", unit: "hours" };
  expect(reconcile(policy, draft, policy, false).patch).toEqual({ retry_delay: 9 });
});

it("keeps a removed parent visible until a new explicit choice", async () => {
  const e = await start();
  e.change({ ...e.draft, parent_id: "Q" });
  expect(e.draft.condition).toBe(PolicyCondition.Any);
  expect(e.canSave).toBe(false);
  e.change({ ...e.draft, parent_id: "" });
  expect(e.draft.condition).toBeUndefined();
  expect(e.canSave).toBe(true);
});

it.each(["removed", "descendant"])(
  "requires a new choice when the original parent becomes %s during a weight edit",
  async (change) => {
    const parent = { ...row, id: "Q" };
    const pair = { parent_id: parent.id, condition: PolicyCondition.OnlySuccess };
    read.mockResolvedValueOnce({ ...policy, ...pair });
    list.mockResolvedValueOnce([parent, { ...row, ...pair }]);
    const e = await start();
    e.change({ ...e.draft, description: policy.description, weight: "750" });
    if (change === "descendant") {
      list.mockResolvedValue([
        row,
        { ...parent, parent_id: row.id, condition: PolicyCondition.Any },
      ]);
    }

    await e.check(true);
    expect(e.draft).toMatchObject({ ...pair, weight: "750" });
    expect(e.canSave).toBe(false);
    await e.check(true);
    expect(write).not.toHaveBeenCalled();

    e.change({ ...e.draft, parent_id: "" });
    expect(e.canSave).toBe(true);
    await e.check(true);
    expect(write.mock.calls[0][0]).toEqual({ pid: "P", PolicySafeUpdateSchema: { weight: 750 } });
  }
);

it("accepts a removed parent without confirmation when only editing the description", async () => {
  const pair = { parent_id: "Q", condition: PolicyCondition.Any };
  read.mockResolvedValueOnce({ ...policy, ...pair });
  list.mockResolvedValueOnce([
    { ...row, id: "Q" },
    { ...row, ...pair },
  ]);
  const e = await start();
  await e.check(true);
  expect(write.mock.calls[0][0]).toEqual({
    pid: "P",
    PolicySafeUpdateSchema: { description: "new" },
  });
});

it("keeps unrelated conflicts and placement warnings until the relevant edit or next check", async () => {
  const e = await start();
  e.change({ ...e.draft, weight: "50" });
  read.mockResolvedValue({ ...policy, description: "theirs", weight: 200 });
  list.mockResolvedValue([
    { ...row, weight: 200 },
    { ...row, id: "Q" },
  ]);
  await e.check(true);
  expect(e.conflicts.map(({ key }) => key)).toEqual(["description", "weight"]);
  e.change({ ...e.draft, batch_size: 4 });
  expect(e.conflicts.map(({ key }) => key)).toEqual(["description", "weight"]);
  expect(e.warnings).toContain("changed");
  e.change({ ...e.draft, description: "theirs" });
  expect(e.conflicts.map(({ key }) => key)).toEqual(["weight"]);
  expect(e.warnings).toContain("changed");
  e.change({ ...e.draft, weight: "100" });
  expect(e.conflicts).toEqual([]);
  expect(e.warnings).toEqual([]);
  expect(write).not.toHaveBeenCalled();
});

it("checks actual placement without a second write after missing ID", async () => {
  const e = await start();
  list.mockResolvedValueOnce([row]).mockResolvedValueOnce([]);
  await e.check(true);
  await when(() => !e.checking);
  expect(e.notice).toBe("unverified");
  list.mockResolvedValueOnce([{ ...row, weight: 22 }]);
  await e.check();
  expect(e.moved).toBe(true);
  e.edit();
  expect(e.draft.weight).toBe("22");
  expect(e.dirty).toBe(false);
  expect(read).toHaveBeenCalledTimes(2);
  expect(list).toHaveBeenCalledTimes(4);
  expect(write).toHaveBeenCalledTimes(1);
});

it("forgets an unverified position when the dialog is closed", async () => {
  const e = await start();
  list.mockResolvedValueOnce([row]).mockResolvedValueOnce([]);
  await e.check(true);
  await when(() => !e.checking);
  expect(e.notice).toBe("unverified");
  e.close();

  read.mockResolvedValue({ ...policy, weight: 22, description: "current" });
  list.mockResolvedValue([{ ...row, weight: 22 }]);
  const reopened = PolicyEditor.open(policy, taskStore, report);
  await when(() => !reopened.checking);
  expect(reopened.base.description).toBe("current");
  expect(reopened.notice).toBe("");
  expect(read).toHaveBeenCalledTimes(3);
  expect(list).toHaveBeenCalledTimes(4);
  expect(write).toHaveBeenCalledTimes(1);
});

it("starts a separate draft after an unavailable final tree and checks it against both fresh reads", async () => {
  const e = await start();
  list.mockResolvedValueOnce([row]).mockResolvedValueOnce([]);
  await e.check(true);
  await when(() => !e.checking);
  e.edit();
  expect(e.editing).toBe(true);
  e.change({ ...e.draft, weight: "33" });
  expect(e.canSave).toBe(false);
  read.mockResolvedValue({ ...policy, description: "new", weight: 22 });
  list.mockResolvedValue([{ ...row, weight: 22 }]);
  await e.check();
  expect(e.notice).toBe("");
  expect(e.draft.weight).toBe("33");
  expect(e.conflicts).toEqual([{ key: "weight", server: 22, mine: 33 }]);
  expect(read).toHaveBeenCalledTimes(3);
  expect(list).toHaveBeenCalledTimes(4);
  expect(write).toHaveBeenCalledTimes(1);
});

it("detects a move between empty groups only when editing placement", async () => {
  const e = await start();
  const parent = { ...row, id: "Q" };
  read.mockResolvedValue({ ...policy, parent_id: "Q", condition: PolicyCondition.Any });
  list.mockResolvedValue([parent, { ...row, parent_id: "Q", condition: PolicyCondition.Any }]);
  e.change({ ...e.draft, weight: "50" });
  await e.check(true);
  expect(e.warnings).toContain("changed");
  expect(write).not.toHaveBeenCalled();
  expect(e.draft.parent_id).toBe("Q");
  e.discard();
});

it.each([401, 403, 404])(
  "keeps the write block across mode changes after PATCH %s",
  async (status) => {
    const e = await start();
    write.mockRejectedValueOnce(
      new ResponseError({ status, clone: () => ({ text: async () => "" }) } as Response)
    );
    await e.check(true);
    expect(e.writeError?.status).toBe(status);
    expect(e.draft.description).toBe("new");
    expect(e.canSave).toBe(false);
    e.discard();
    e.edit();
    expect(e.draft.description).toBe(policy.description);
    e.change({ ...e.draft, description: "different" });
    expect(e.writeError?.status).toBe(status);
    expect(e.canSave).toBe(false);
    await e.check(true);
    expect(write).toHaveBeenCalledTimes(1);
    e.discard();
    e.close();
    const reopened = await start();
    expect(reopened.canSave).toBe(true);
    reopened.discard();
  }
);

it("shows remaining differences after partial success and never repeats matching fields", async () => {
  const e = await start();
  e.change({ ...e.draft, batch_size: 5 });
  write.mockRejectedValueOnce(new TypeError("offline"));
  read.mockResolvedValueOnce(policy).mockResolvedValue({ ...policy, description: "new" });
  await e.check(true);
  expect(e.conflicts).toEqual([{ key: "batch_size", server: 0, mine: 5 }]);
  expect(write).toHaveBeenCalledTimes(1);
  await e.check(true);
  expect(write.mock.calls.at(-1)[0]).toEqual({
    pid: "P",
    PolicySafeUpdateSchema: { batch_size: 5 },
  });
});

function unavailable() {
  return new ResponseError({ status: 503, clone: () => ({ text: async () => "" }) } as Response);
}

it.each([
  { description: "new", batch_size: 5, remaining: {} },
  { description: "old", batch_size: 0, remaining: { description: "new", batch_size: 5 } },
  { description: "new", batch_size: 0, remaining: { batch_size: 5 } },
  { description: "other", batch_size: 5, remaining: { description: "new" } },
])(
  "checks PATCH 503 once for description=$description and batch=$batch_size",
  async ({ description, batch_size, remaining }) => {
    const e = await start();
    e.change({ ...e.draft, batch_size: 5 });
    read.mockResolvedValueOnce(policy).mockResolvedValue({ ...policy, description, batch_size });
    write.mockRejectedValueOnce(unavailable());
    await e.check(true);
    expect(write).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledTimes(3);
    expect(list).toHaveBeenCalledTimes(3);
    expect(e.unknown).toBe(false);
    expect(e.conflicts.map(({ key }) => key)).toEqual(Object.keys(remaining));
    expect(e.changes?.patch ?? {}).toEqual(remaining);
    expect(e.editing).toBe(Object.keys(remaining).length > 0);
    e.close();
  }
);

it("blocks writes after PATCH 503 and failed verification until reopening confirms the save", async () => {
  const e = await start();
  read.mockResolvedValueOnce(policy).mockRejectedValueOnce(unavailable());
  write.mockRejectedValueOnce(unavailable());
  await e.check(true);
  expect(e.unknown).toBe(true);
  expect(e.canSave).toBe(false);
  await e.check(true);
  expect(read).toHaveBeenCalledTimes(3);
  expect(list).toHaveBeenCalledTimes(3);
  e.close();
  read.mockResolvedValue({ ...policy, description: "new" });
  const reopened = PolicyEditor.open(policy, taskStore, report);
  await when(() => !reopened.checking);
  expect(reopened.unknown).toBe(false);
  expect(reopened.draft).toBeUndefined();
  expect(write).toHaveBeenCalledTimes(1);
  expect(read).toHaveBeenCalledTimes(4);
  expect(list).toHaveBeenCalledTimes(4);
  reopened.close();
});

function pendingWrite() {
  let reject: (error: Error) => void;
  write.mockImplementationOnce(
    () =>
      new Promise((_, fail) => {
        reject = fail;
      })
  );
  return (error: Error = new TypeError("offline")) => reject(error);
}

async function recoverAfterClose(editor: PolicyEditor, server: PolicyModel) {
  let finish: (value: PolicyModel) => void;
  write.mockImplementationOnce(async () => {
    read.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      })
    );
    throw new TypeError("offline");
  });
  const saving = editor.check(true);
  await when(() => editor.unknown && editor.checking);
  editor.close();
  finish(server);
  await saving;
}

async function editWeightAndDescription() {
  const parent = { ...row, id: "Q" };
  const pair = { parent_id: parent.id, condition: PolicyCondition.Any };
  const original = { ...policy, ...pair };
  const initialTree = [parent, { ...row, ...pair }];
  read.mockResolvedValue(original);
  list.mockResolvedValue(initialTree);
  const editor = await start();
  editor.change({ ...editor.draft, weight: "750" });

  const moved = { parent_id: "R", condition: PolicyCondition.OnlySuccess };
  const fresh = { ...policy, ...moved, weight: 750, description: "other" };
  const tree = (weight: number) => [
    { ...row, id: "R" },
    { ...row, ...moved, weight },
    { ...parent, parent_id: "P", condition: PolicyCondition.Any },
  ];
  list.mockResolvedValueOnce(initialTree).mockResolvedValue(tree(fresh.weight));
  return { editor, original, fresh, tree };
}

it.each(["while open", "while closed", "on reopening"])(
  "keeps the fresh dependency when the submitted weight is confirmed %s",
  async (timing) => {
    const { editor, original, fresh, tree } = await editWeightAndDescription();
    if (timing === "while open") {
      read.mockResolvedValueOnce(original).mockResolvedValue(fresh);
      write.mockRejectedValueOnce(new TypeError("offline"));
      await editor.check(true);
    } else {
      const weight = timing === "on reopening" ? original.weight : fresh.weight;
      list.mockResolvedValueOnce(tree(weight));
      await recoverAfterClose(editor, { ...fresh, weight });
      read.mockResolvedValue(fresh);
    }

    const active = timing === "while open" ? editor : PolicyEditor.open(fresh, taskStore, report);
    await when(() => !active.checking);
    active.edit();
    expect(active.draft).toMatchObject({
      parent_id: "R",
      condition: PolicyCondition.OnlySuccess,
      description: "new",
      weight: "750",
    });
    expect(active.conflicts).toEqual([{ key: "description", server: "other", mine: "new" }]);
    expect(active.warnings).toEqual([]);
    expect(active.canSave).toBe(true);
    expect(write).toHaveBeenCalledTimes(1);
    write.mockResolvedValueOnce({ ...fresh, description: "new" });
    await active.check(true);
    expect(write.mock.calls[1][0].PolicySafeUpdateSchema).toEqual({ description: "new" });
    await when(() => !active.checking);
    active.close();
  }
);

it("still requires a valid parent when the submitted weight remains unconfirmed", async () => {
  const { editor, original, fresh, tree } = await editWeightAndDescription();
  const server = { ...fresh, weight: original.weight };
  list.mockResolvedValue(tree(server.weight));
  await recoverAfterClose(editor, server);
  read.mockResolvedValue(server);
  const reopened = PolicyEditor.open(server, taskStore, report);
  await when(() => !reopened.checking);
  reopened.edit();
  expect(reopened.draft).toMatchObject({ parent_id: "Q", weight: "750", description: "new" });
  expect(reopened.canSave).toBe(false);
  await reopened.check(true);
  expect(write).toHaveBeenCalledTimes(1);
  reopened.change({ ...reopened.draft, parent_id: "R", condition: fresh.condition });
  expect(reopened.canSave).toBe(true);
  expect(reopened.changes.patch).toEqual({ description: "new", weight: 750 });
  reopened.discard();
});

it("shows a third value read while closed before overwriting it", async () => {
  const e = await start();
  const server = { ...policy, description: "other" };
  await recoverAfterClose(e, server);
  read.mockResolvedValue(server);
  const restored = PolicyEditor.open(policy, taskStore, report);
  restored.edit();
  await when(() => !restored.checking);
  const conflicts = restored.conflicts.slice();
  restored.discard();
  expect(conflicts).toEqual([{ key: "description", server: "other", mine: "new" }]);
  expect(write).toHaveBeenCalledTimes(1);
});

function blockedCard() {
  const card = new TaskStore(ExecutionKind.Policy, "P", jest.fn());
  card.updateTasks([
    {
      ...policy,
      status: {
        type: "stopped",
        created: "a",
        modified: "a",
        data: { reason: "incompatible_dependencies" },
      },
    } as PolicyModel,
  ]);
  return card;
}

it("prevents resolution in the card during navigation with a pending write and an unknown outcome", async () => {
  const card = blockedCard();
  const e = await start();
  const fail = pendingWrite();
  const check = e.check(true);
  await when(() => e.writing);
  e.close();
  const during = card.canResolveDependencies;
  read.mockRejectedValueOnce(new TypeError("offline"));
  fail();
  await check;
  const unknown = card.canResolveDependencies;
  read.mockResolvedValue({ ...policy, description: "new" });
  const restored = PolicyEditor.open(policy, card, report);
  restored.edit();
  await when(() => !restored.checking);
  expect([during, unknown, card.canResolveDependencies]).toEqual([false, false, true]);
  expect(write).toHaveBeenCalledTimes(1);
});

it("blocks the editor while the card resolves dependencies", async () => {
  const card = blockedCard();
  const e = await start();
  const saving = card.resolveDependencies(false);
  const allowed = e.canSave;
  await saving;
  expect(allowed).toBe(false);
  expect(e.canSave).toBe(true);
});

it("keeps all rejected values blocked until corrected, including after unrelated edits", async () => {
  const e = await start();
  e.change({ ...e.draft, batch_size: 5 });
  const detail = ["description", "batch_size"].map((key) => ({
    loc: ["body", key],
    msg: "Rejected " + key,
    type: "value_error",
  }));
  write.mockRejectedValueOnce(
    new ResponseError({
      status: 422,
      clone: () => ({ text: async () => JSON.stringify({ detail }) }),
    } as Response)
  );
  await e.check(true);
  const allowed = [e.canSave];
  e.change({ ...e.draft, max_retries: 1 });
  allowed.push(e.canSave);
  e.change({ ...e.draft, batch_size: 4 });
  allowed.push(e.canSave);
  const remaining = e.writeError?.validationItems?.length;
  const message = e.writeError?.serverMessage;
  e.change({ ...e.draft, description: "fixed" });
  allowed.push(e.canSave);
  e.discard();
  expect(allowed).toEqual([false, false, false, true]);
  expect(remaining).toBe(1);
  expect(message).toBe("Rejected description");
  expect(write).toHaveBeenCalledTimes(1);
});

it("ignores the final tree response after close and reloads the card and tree on open", async () => {
  const e = await start();
  let resolve: (rows: (typeof row)[]) => void;
  list.mockResolvedValueOnce([row]).mockImplementationOnce(
    () =>
      new Promise((done) => {
        resolve = done;
      })
  );
  await e.check(true);
  expect(e.verifying).toBe(true);
  e.close();
  read.mockResolvedValue({ ...policy, description: "new", weight: 22 });
  list.mockResolvedValue([{ ...row, weight: 22 }]);
  const reopened = PolicyEditor.open(policy, taskStore, report);
  expect(reopened).not.toBe(e);
  await when(() => !reopened.checking);
  resolve([]);
  await Promise.resolve();
  expect(reopened.base.weight).toBe(22);
  expect(reopened.notice).toBe("");
  expect(report.mock.calls).toEqual([["saved", true]]);
  expect(read).toHaveBeenCalledTimes(3);
  expect(list).toHaveBeenCalledTimes(4);
  expect(write).toHaveBeenCalledTimes(1);
});

it("allows entering description before the initial tree arrives without losing input", async () => {
  let resolve: (rows: (typeof row)[]) => void;
  list.mockImplementationOnce(
    () =>
      new Promise((done) => {
        resolve = done;
      })
  );
  const e = PolicyEditor.open(policy, taskStore, report);
  e.edit();
  await waitFor(() => expect(e.draft).toBeDefined());
  e.change({ ...e.draft, description: "early" });
  expect(e.canSave).toBe(false);
  resolve([row]);
  await waitFor(() => expect(e.canSave).toBe(true));
  expect(e.draft.description).toBe("early");
});

it("updates the card without starting a placement check when PATCH succeeds after navigation", async () => {
  const e = await start();
  let resolve: (value: PolicyModel) => void;
  write.mockImplementationOnce(
    () =>
      new Promise((done) => {
        resolve = done;
      })
  );
  const saving = e.check(true);
  await when(() => e.writing);
  e.close();
  const saved = { ...policy, description: "new" };
  resolve(saved);
  await saving;
  expect(taskStore.task).toMatchObject(saved);
  expect(report.mock.calls).toEqual([["saved", true]]);
  expect(list).toHaveBeenCalledTimes(2);
  expect(write).toHaveBeenCalledTimes(1);
});

it.each([false, true])(
  "drops a rejected draft after navigating away (return before response: %s)",
  async (early) => {
    const e = await start();
    const reject = pendingWrite();
    const saving = e.check(true);
    await when(() => e.writing);
    e.close();
    const page = new TaskStore(ExecutionKind.Policy, policy.id, jest.fn());
    const open = () => PolicyEditor.open(policy, page, report);
    const pending = early && open();
    if (pending) expect(pending.locked).toBe(true);
    reject(new ResponseError({ status: 422, clone: () => ({ text: async () => "" }) } as Response));
    await saving;
    const restored = pending || open();
    await when(() => !restored.checking);
    restored.edit();
    expect(restored.draft.description).toBe("old");
    expect(restored.writeError).toBeUndefined();
    expect(restored.dirty).toBe(false);
    expect(write).toHaveBeenCalledTimes(1);
    restored.discard();
  }
);

it("keeps a 422 in the form until corrected and forgets it on explicit discard", async () => {
  const e = await start();
  write.mockRejectedValueOnce(
    new ResponseError({
      status: 422,
      clone: () => ({ text: async () => JSON.stringify({ detail: "Invalid request" }) }),
    } as Response)
  );
  read.mockResolvedValueOnce(policy).mockResolvedValue({ ...policy, batch_size: 7 });
  await e.check(true);
  expect(e.draft).toMatchObject({ description: "new", batch_size: 7 });
  expect(e.writeError?.status).toBe(422);
  expect(e.canSave).toBe(false);
  await e.check(true);
  expect(write).toHaveBeenCalledTimes(1);
  e.change({ ...e.draft, description: "different" });
  expect(e.canSave).toBe(true);
  e.change({ ...e.draft, description: "new" });
  expect(e.canSave).toBe(false);
  e.discard();
  e.close();
  const reopened = PolicyEditor.open(policy, taskStore, report);
  await when(() => !reopened.checking);
  reopened.edit();
  expect(reopened.draft.description).toBe("old");
  expect(reopened.writeError).toBeUndefined();
});

it("blocks another save in the window receiving a late denial even after navigation", async () => {
  const e = await start();
  const reject = pendingWrite();
  const saving = e.check(true);
  await when(() => e.writing);
  e.close();
  const page = new TaskStore(ExecutionKind.Policy, policy.id, jest.fn());
  const reopened = PolicyEditor.open(policy, page, report);
  reject(new ResponseError({ status: 403, clone: () => ({ text: async () => "" }) } as Response));
  await saving;
  reopened.edit();
  expect(reopened.draft.description).toBe("old");
  reopened.change({ ...reopened.draft, description: "changed" });
  expect(reopened.canSave).toBe(false);
  expect(reopened.writeError?.status).toBe(403);
  expect(write).toHaveBeenCalledTimes(1);
});

it("opens a fresh snapshot after closing during the 422 refresh and ignores its late result", async () => {
  const e = await start();
  let finish: (value: PolicyModel) => void;
  write.mockImplementationOnce(async () => {
    read.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      })
    );
    throw new ResponseError({ status: 422, clone: () => ({ text: async () => "" }) } as Response);
  });
  const saving = e.check(true);
  await when(() => e.writeError?.status === 422 && e.checking);
  e.discard();
  e.close();
  read.mockClear().mockResolvedValue({ ...policy, description: "fresh", weight: 20 });
  list.mockClear().mockResolvedValue([{ ...row, weight: 20 }]);
  const reopened = PolicyEditor.open(policy, taskStore, report);
  await when(() => !reopened.checking);
  finish({ ...policy, description: "late" });
  await saving;
  reopened.edit();
  expect(read).toHaveBeenCalledTimes(1);
  expect(list).toHaveBeenCalledTimes(1);
  expect(reopened.draft).toMatchObject({ description: "fresh", weight: "20" });
  expect(reopened.placement.tree.byId.get("P").weight).toBe(20);
  expect(reopened.writeError).toBeUndefined();
  expect(write).toHaveBeenCalledTimes(1);
});

it.each(["new", "old", "other"])(
  "restores only the outstanding change when the matched description is now '%s'",
  async (description) => {
    const e = await start();
    e.change({ ...e.draft, batch_size: 4 });
    await recoverAfterClose(e, { ...policy, description: "new" });
    expect(report).toHaveBeenCalledWith("partial", false);
    read.mockResolvedValue({ ...policy, description });
    const restored = PolicyEditor.open(policy, taskStore, report);
    restored.edit();
    await when(() => !restored.checking);
    expect(restored.draft.description).toBe(description);
    expect(restored.changes.patch).toEqual({ batch_size: 4 });
    expect(report.mock.calls).toEqual([["partial", false]]);
    await restored.check(true);
    expect(write.mock.calls.at(-1)[0]).toEqual({
      pid: "P",
      PolicySafeUpdateSchema: { batch_size: 4 },
    });
    await when(() => !restored.checking);
    restored.close();
  }
);

it("uses the fresh tree when the rest of a partial write is present on reopening", async () => {
  const e = await start();
  e.change({ ...e.draft, batch_size: 4 });
  await recoverAfterClose(e, { ...policy, description: "new" });

  read.mockResolvedValue({ ...policy, description: "new", batch_size: 4, weight: 12 });
  list.mockResolvedValue([{ ...row, weight: 12 }]);
  const restored = PolicyEditor.open(policy, taskStore, report);
  await when(() => !restored.checking);
  expect(restored.draft).toBeUndefined();
  expect(restored.placement.tree?.byId.get("P")?.weight).toBe(12);
  expect(report.mock.calls).toEqual([["partial", false]]);
  expect(write).toHaveBeenCalledTimes(1);
});

it("removes changes confirmed on a later details read from the next manual PATCH", async () => {
  const e = await start();
  e.change({ ...e.draft, batch_size: 4, max_retries: 3 });
  await recoverAfterClose(e, { ...policy, description: "new" });
  read.mockResolvedValueOnce({ ...policy, description: "new", batch_size: 4 });
  const details = PolicyEditor.open(policy, taskStore, report);
  await when(() => !details.checking);
  details.close();

  const editor = PolicyEditor.open(policy, taskStore, report);
  await when(() => !editor.checking);
  editor.edit();
  expect(editor.draft).toMatchObject({ description: "old", batch_size: 0, max_retries: 3 });
  expect(editor.conflicts.map(({ key }) => key)).toEqual(["max_retries"]);
  expect(report.mock.calls).toEqual([["partial", false]]);
  write.mockResolvedValueOnce({ ...policy, max_retries: 3 });
  await editor.check(true);
  expect(write).toHaveBeenCalledTimes(2);
  expect(write.mock.calls.at(-1)[0]).toEqual({
    pid: "P",
    PolicySafeUpdateSchema: { max_retries: 3 },
  });
});

it("keeps a selected dependency pending if its values match but migration is still blocked", async () => {
  const blocked = blockedCard().task as PolicyModel;
  const parent = { ...row, id: "Q" };
  const pair = { parent_id: "Q", condition: PolicyCondition.Any };
  read.mockResolvedValue(blocked);
  list.mockResolvedValue([row, parent]);
  const e = await start();
  e.change({ ...e.draft, parent_id: "Q" });
  const server = { ...blocked, ...pair, description: "new" };
  list.mockResolvedValueOnce([row, parent]).mockResolvedValue([parent, { ...row, ...pair }]);
  await recoverAfterClose(e, server);
  read.mockResolvedValue(server);

  const restored = PolicyEditor.open(blocked, taskStore, report);
  restored.edit();
  await when(() => !restored.checking);
  expect(restored.changes?.patch).toEqual(pair);
  expect(report.mock.calls).toEqual([["partial", false]]);
  expect(write).toHaveBeenCalledTimes(1);
  restored.discard();
});

it("keeps a policy write reserved if the editor closes while verifying a failed PATCH", async () => {
  const e = await start();
  const card = blockedCard();
  const fail = pendingWrite();
  const saving = e.check(true);
  await when(() => e.writing);
  let reject: (error: Error) => void;
  read.mockImplementationOnce(
    () =>
      new Promise((_, fail) => {
        reject = fail;
      })
  );
  fail();
  await when(() => e.unknown && e.checking);
  e.close();
  reject(new TypeError("offline"));
  await saving;
  await card.resolveDependencies(false);
  expect(write).toHaveBeenCalledTimes(1);
  const restored = PolicyEditor.open(policy, card, report);
  expect(restored.checking && restored.unknown).toBe(true);
  expect(PolicyEditor.open(policy, card, report)).toBe(restored);
  await when(() => !restored.checking);
  expect(read).toHaveBeenCalledTimes(4);
  expect(list).toHaveBeenCalledTimes(4);
  restored.edit();
  expect(restored.draft.description).toBe("new");
  expect(restored.canSave).toBe(true);
  expect(card.canResolveDependencies).toBe(true);
  restored.discard();
});
