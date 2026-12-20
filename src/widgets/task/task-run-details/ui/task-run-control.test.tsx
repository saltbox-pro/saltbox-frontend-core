import { PolicyModelFromJSON, ResponseError } from "@saltbox/saltbox-core-api-client";
import { notifyAppError } from "@saltbox/saltbox-frontend-common";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { ExecutionKind } from "saltbox-core/shared/execution";
import { apiCoreStore } from "saltbox-core/store";
import { TaskStore } from "saltbox-core/store/task-store";

import { TaskRunControl } from "./task-run-control";

jest.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock("@saltbox/saltbox-frontend-common", () => ({
  ...jest.requireActual("@saltbox/saltbox-frontend-common"),
  notifyAppError: jest.fn(),
}));
jest.mock("saltbox-core/shared/components/minion-base-drawer", () => ({}));
jest.mock("saltbox-core/store", () => ({
  apiCoreStore: {
    policiesApi: {
      policyRetrieve: jest.fn(),
      policiesMinions: jest.fn(),
      policyStop: jest.fn(),
    },
  },
}));

it.each(["running", "wait_minions"])("disables Stop during a %s card refresh", async (type) => {
  const user = userEvent.setup();
  const api = jest.mocked(apiCoreStore.policiesApi);
  const store = new TaskStore(ExecutionKind.Policy, "P", jest.fn());
  const policy = PolicyModelFromJSON({
    id: "P",
    modified: "2026-01-01",
    status: { type },
    minions_count: { failed: 1 },
  });
  store.updateTasks([policy]);
  api.policyRetrieve.mockResolvedValueOnce(policy);
  api.policiesMinions.mockResolvedValueOnce({ data: [], total: 0 });
  api.policyStop.mockResolvedValueOnce(
    PolicyModelFromJSON({ ...policy, status: { type: "stopping" } })
  );
  render(<TaskRunControl taskStore={store} />);
  const stop = screen.getByTitle("actions.stop");
  expect(stop).toBeEnabled();
  act(() => store.reload());
  expect(stop).toBeDisabled();
  expect(screen.getByTitle("task.restart-failed")).toBeDisabled();
  await act(async () => {
    await store.handleStopTask();
  });
  expect(api.policyStop).not.toHaveBeenCalled();
  await waitFor(() => expect(stop).toBeEnabled());
  await user.click(stop);
  expect(api.policyStop).toHaveBeenCalledTimes(1);
  expect(api.policyStop).toHaveBeenCalledWith({ pid: "P" });
  expect(stop).toBeDisabled();
});

it.each([
  [503, "task.action-uncertain"],
  [400, "task.stop-error"],
])("reports a stop failure with status %i as %s", async (status, message) => {
  const user = userEvent.setup();
  const api = jest.mocked(apiCoreStore.policiesApi);
  const store = new TaskStore(ExecutionKind.Policy, "P", jest.fn());
  const policy = PolicyModelFromJSON({
    id: "P",
    modified: "2026-01-01",
    status: { type: "running" },
  });
  store.updateTasks([policy]);
  api.policyRetrieve.mockResolvedValue(policy);
  api.policiesMinions.mockResolvedValue({ data: [], total: 0 });
  api.policyStop.mockRejectedValueOnce(new ResponseError({ status } as Response));
  render(<TaskRunControl taskStore={store} />);

  await user.click(screen.getByTitle("actions.stop"));

  await waitFor(() =>
    expect(jest.mocked(notifyAppError)).toHaveBeenCalledWith(expect.anything(), message)
  );
});
