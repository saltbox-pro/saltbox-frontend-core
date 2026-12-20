import {
  PolicyListResponseSchemaFromJSON,
  PolicyModelFromJSON,
  ResponseError,
  TaskModelFromJSON,
} from "@saltbox/saltbox-core-api-client";
import { notify, notifyAppError } from "@saltbox/saltbox-frontend-common";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import type { ExecutionListItem } from "saltbox-core/shared/execution";
import { apiCoreStore } from "saltbox-core/store";

import { TaskBulkActionsDropdown } from "./task-bulk-actions-dropdown";

jest.mock("saltbox-core/store", () => ({
  apiCoreStore: {
    policiesApi: { policiesBulkStop: jest.fn(), policyRetrieve: jest.fn() },
    tasksApi: { tasksBulkStop: jest.fn(), taskRetrieve: jest.fn() },
  },
}));
jest.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, values?: object) => (values ? key + JSON.stringify(values) : key),
  }),
}));
jest.mock("@saltbox/saltbox-frontend-common", () => ({
  ...jest.requireActual("@saltbox/saltbox-frontend-common"),
  ActionDropdown: ({ menu, disabled }) => (
    <button disabled={disabled || menu.items[0].disabled} onClick={menu.items[0].onClick}>
      stop
    </button>
  ),
  notify: { success: jest.fn(), error: jest.fn(), warning: jest.fn() },
  notifyAppError: jest.fn(),
}));

const policies = jest.mocked(apiCoreStore.policiesApi);
const tasks = jest.mocked(apiCoreStore.tasksApi);
const row = (id: string, type = "running") =>
  PolicyListResponseSchemaFromJSON({ id, status: { type }, modified: "2026-01-01" });

beforeEach(() => {
  const getStyle = window.getComputedStyle.bind(window);
  jest.spyOn(window, "getComputedStyle").mockImplementation((element) => getStyle(element));
});

afterEach(() => jest.restoreAllMocks());

async function openConfirmation(isPolicy: boolean) {
  const user = userEvent.setup();
  const reload = jest.fn().mockResolvedValue([]);
  const dropdown = (selectedTasks: ExecutionListItem[], policy = isPolicy) => (
    <TaskBulkActionsDropdown isPolicy={policy} selectedTasks={selectedTasks} onCompleted={reload} />
  );
  const { rerender } = render(dropdown([row("a"), row("b")]));
  await user.click(screen.getByText("stop"));
  const confirm = await screen.findByText("actions.stop");
  return {
    user,
    reload,
    confirm,
    update: (items: ExecutionListItem[], policy = isPolicy) => rerender(dropdown(items, policy)),
  };
}

it("discards a stale confirmation and stops only the remaining tasks after fresh consent", async () => {
  const { user, reload, confirm, update } = await openConfirmation(false);
  update([row("a", "finished"), row("b")]);
  fireEvent.click(confirm);
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(notify.warning).toHaveBeenCalledWith("tasks-bulk.selection-changed");
  expect(tasks.tasksBulkStop).not.toHaveBeenCalled();
  expect(tasks.taskRetrieve).not.toHaveBeenCalled();
  expect(reload).not.toHaveBeenCalled();

  tasks.tasksBulkStop.mockResolvedValueOnce([{ task_id: "b", status: "stopping" }]);
  await user.click(screen.getByText("stop"));
  expect(await screen.findByText(/tasks-bulk.stop-confirm-description/)).toHaveTextContent(
    '"count":1'
  );
  await user.click(screen.getByText("actions.stop"));
  expect(tasks.tasksBulkStop).toHaveBeenCalledTimes(1);
  expect(tasks.tasksBulkStop).toHaveBeenCalledWith({ TaskBulkStopBody: { task_ids: ["b"] } });
  expect(reload).toHaveBeenCalledTimes(1);
});

it("closes confirmation without requests when no policies can be stopped", async () => {
  const { update, reload } = await openConfirmation(true);
  update([row("a", "stopped"), row("b", "stopping")]);
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(screen.getByText("stop")).toBeDisabled();
  expect(notify.warning).toHaveBeenCalledWith("tasks-bulk.none-stoppable");
  expect(policies.policiesBulkStop).not.toHaveBeenCalled();
  expect(policies.policyRetrieve).not.toHaveBeenCalled();
  expect(reload).not.toHaveBeenCalled();
});

it("ignores later selection changes after the user cancels", async () => {
  const { user, update, reload } = await openConfirmation(true);
  await user.click(screen.getByText("actions.cancel"));
  update([row("b")]);
  expect(notify.warning).not.toHaveBeenCalled();
  expect(policies.policiesBulkStop).not.toHaveBeenCalled();
  expect(reload).not.toHaveBeenCalled();
});

it.each([
  { reason: "a different ID", ids: ["a", "c"], isPolicy: true },
  { reason: "an extra ID", ids: ["a", "b", "c"], isPolicy: true },
  { reason: "a different kind", ids: ["a", "b"], isPolicy: false },
])("requires fresh consent for $reason", async ({ ids, isPolicy }) => {
  const { update, reload } = await openConfirmation(true);
  update(
    ids.map((id) => row(id)),
    isPolicy
  );
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(notify.warning).toHaveBeenCalledWith("tasks-bulk.selection-changed");
  expect(policies.policiesBulkStop).not.toHaveBeenCalled();
  expect(tasks.tasksBulkStop).not.toHaveBeenCalled();
  expect(reload).not.toHaveBeenCalled();
});

it("keeps consent for the same eligible IDs across reordering and status updates", async () => {
  const { update, confirm, reload } = await openConfirmation(true);
  policies.policiesBulkStop.mockResolvedValueOnce([
    { policy_id: "b", status: "stopped" },
    { policy_id: "a", status: "stopping" },
  ]);
  update([row("b", "wait_minions"), row("a")]);
  fireEvent.click(confirm);
  fireEvent.click(confirm);
  update([]);
  await waitFor(() => expect(notify.success).toHaveBeenCalledTimes(1));
  expect(policies.policiesBulkStop).toHaveBeenCalledTimes(1);
  expect(reload).toHaveBeenCalledTimes(1);
  expect(notify.warning).not.toHaveBeenCalled();
});

async function submit(isPolicy: boolean, onCompleted: jest.Mock) {
  render(
    <TaskBulkActionsDropdown
      isPolicy={isPolicy}
      selectedTasks={[row("a"), row("b"), row("c"), row("d", "stopped")]}
      onCompleted={onCompleted}
    />
  );
  fireEvent.click(screen.getByText("stop"));
  fireEvent.click(await screen.findByText("actions.stop"));
}

it("refreshes once and makes no individual reads for a complete response", async () => {
  const reload = jest.fn().mockResolvedValue([]);
  policies.policiesBulkStop.mockResolvedValueOnce([
    { policy_id: "c", status: "stopping" },
    { policy_id: "b", status: "stopped" },
    { policy_id: "a", status: "stopping" },
  ]);
  await submit(true, reload);
  await waitFor(() => expect(notify.success).toHaveBeenCalledTimes(1));
  expect(reload).toHaveBeenCalledTimes(1);
  expect(policies.policiesBulkStop).toHaveBeenCalledTimes(1);
  expect(policies.policyRetrieve).not.toHaveBeenCalled();
});

it.each([true, false])(
  "checks only missing off-page IDs after bulk stop (policy %s)",
  async (isPolicy) => {
    const reload = jest.fn().mockResolvedValue([row("b", "running")]);
    if (isPolicy) {
      policies.policiesBulkStop.mockResolvedValueOnce([{ policy_id: "c", status: "stopping" }]);
      policies.policyRetrieve.mockResolvedValueOnce(PolicyModelFromJSON(row("a", "stopped")));
    } else {
      tasks.tasksBulkStop.mockResolvedValueOnce([{ task_id: "c", status: "stopping" }]);
      tasks.taskRetrieve.mockResolvedValueOnce(TaskModelFromJSON(row("a", "stopped")));
    }
    await submit(isPolicy, reload);
    await waitFor(() => expect(notify.warning).toHaveBeenCalledTimes(1));
    expect(reload).toHaveBeenCalledTimes(1);
    const retrieve = isPolicy ? policies.policyRetrieve : tasks.taskRetrieve;
    expect(retrieve).toHaveBeenCalledTimes(1);
    expect(retrieve).toHaveBeenCalledWith(isPolicy ? { pid: "a" } : { tid: "a" });
    expect(isPolicy ? policies.policiesBulkStop : tasks.tasksBulkStop).toHaveBeenCalledWith(
      isPolicy
        ? { PolicyBulkStopBody: { policy_ids: ["a", "b", "c"] } }
        : { TaskBulkStopBody: { task_ids: ["a", "b", "c"] } }
    );
    expect(notify.warning).toHaveBeenCalledWith(
      expect.objectContaining({
        title: expect.stringContaining('"succeeded":1'),
        description: expect.stringContaining("a (task.stopped), b (task.running)"),
      })
    );
  }
);

it("shows the policy waiting status for an omitted ID on the page", async () => {
  policies.policiesBulkStop.mockResolvedValueOnce([
    { policy_id: "a", status: "stopping" },
    { policy_id: "b", status: "stopping" },
  ]);
  const reload = jest.fn().mockResolvedValue([row("c", "wait_minions")]);
  await submit(true, reload);
  await waitFor(() =>
    expect(notify.warning).toHaveBeenCalledWith(
      expect.objectContaining({ description: expect.stringContaining("c (task.wait-minions)") })
    )
  );
  expect(policies.policyRetrieve).not.toHaveBeenCalled();
});

it("uses the fallback for unknown page and detail statuses without exposing translation keys", async () => {
  policies.policiesBulkStop.mockResolvedValueOnce([{ policy_id: "c", status: "stopping" }]);
  policies.policyRetrieve.mockResolvedValueOnce(PolicyModelFromJSON(row("a", "future_status")));
  const reload = jest.fn().mockResolvedValue([row("b", "other_status")]);
  await submit(true, reload);
  await waitFor(() =>
    expect(notify.warning).toHaveBeenCalledWith(
      expect.objectContaining({
        description: expect.stringContaining(
          "a (tasks-bulk.unknown-status), b (tasks-bulk.unknown-status)"
        ),
      })
    )
  );
  expect(policies.policyRetrieve).toHaveBeenCalledTimes(1);
});

it("warns when every omitted ID is stopping or stopped without crediting the original request", async () => {
  tasks.tasksBulkStop.mockResolvedValueOnce([]);
  tasks.taskRetrieve.mockResolvedValueOnce(TaskModelFromJSON(row("c", "stopped")));
  const reload = jest.fn().mockResolvedValue([row("a", "stopped"), row("b", "stopping")]);
  await submit(false, reload);
  await waitFor(() =>
    expect(notify.warning).toHaveBeenCalledWith(
      expect.objectContaining({
        title: expect.stringContaining('"succeeded":0,"failed":0,"skipped":1,"missing":3'),
        description: expect.stringContaining(
          "a (task.stopped), b (task.stopping), c (task.stopped)"
        ),
      })
    )
  );
  expect(notify.success).not.toHaveBeenCalled();
  expect(notify.error).not.toHaveBeenCalled();
  expect(tasks.taskRetrieve).toHaveBeenCalledTimes(1);
  expect(reload).toHaveBeenCalledTimes(1);
});

it("reports an omitted ID separately from a missing object or a failed check", async () => {
  policies.policiesBulkStop.mockResolvedValueOnce([]);
  policies.policyRetrieve
    .mockRejectedValueOnce(new ResponseError({ status: 404 } as Response))
    .mockRejectedValueOnce(new TypeError("Failed to fetch"));
  const reload = jest.fn().mockResolvedValue([row("c", "stopping")]);
  await submit(true, reload);
  await waitFor(() => expect(notify.error).toHaveBeenCalledTimes(1));
  expect(notify.error).toHaveBeenCalledWith(
    expect.objectContaining({
      description: expect.stringContaining(
        "a (tasks-bulk.not-found), b (tasks-bulk.unknown-status), c (task.stopping)"
      ),
    })
  );
  expect(policies.policiesBulkStop).toHaveBeenCalledTimes(1);
  expect(policies.policyRetrieve).toHaveBeenCalledTimes(2);
  expect(reload).toHaveBeenCalledTimes(1);
});

it.each([
  { status: 0, unknown: true },
  { status: 503, unknown: true },
  { status: 500, unknown: true },
  { status: 499, unknown: false },
  { status: 403, unknown: false },
])("handles bulk stop error $status without replaying the action", async ({ status, unknown }) => {
  const reload = jest.fn().mockResolvedValue([]);
  policies.policiesBulkStop.mockRejectedValueOnce(
    status ? new ResponseError({ status } as Response) : new TypeError("Failed to fetch")
  );
  await submit(true, reload);
  await waitFor(() => expect(notifyAppError).toHaveBeenCalledTimes(1));
  expect(notifyAppError).toHaveBeenCalledWith(
    expect.objectContaining({ status }),
    expect.stringContaining(unknown ? "tasks-bulk.unknown-result" : "tasks-bulk.stop-error")
  );
  expect(reload).toHaveBeenCalledTimes(unknown ? 1 : 0);
  expect(policies.policiesBulkStop).toHaveBeenCalledTimes(1);
  expect(policies.policyRetrieve).not.toHaveBeenCalled();
});
