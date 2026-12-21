import { PolicyModelFromJSON } from "@saltbox/saltbox-core-api-client";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { ExecutionKind } from "saltbox-core/shared/execution";
import { apiCoreStore } from "saltbox-core/store";
import { TaskStore } from "saltbox-core/store/task-store";

import { PolicyDependencyResolution } from "./policy-dependency-resolution";

jest.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock("saltbox-core/shared/components/minion-base-drawer", () => ({}));
jest.mock("saltbox-core/store", () => ({
  apiCoreStore: {
    policiesApi: {
      policyUpdate: jest.fn(),
      policiesMinions: jest.fn(),
    },
  },
}));

const api = jest.mocked(apiCoreStore.policiesApi);

const policy = (data: object, extra: object = {}, modified = "2026-01-01") =>
  PolicyModelFromJSON({
    id: "P",
    modified,
    status: { type: "stopped", data },
    minions_count: {},
    parent_id: null,
    condition: null,
    weight: 0,
    ...extra,
  });
const conflict = { reason: "incompatible_dependencies", conflict_type: "only_failed" };

function mountForPolicy(task: ReturnType<typeof policy>) {
  const store = new TaskStore(ExecutionKind.Policy, "P", jest.fn());
  store.updateTasks([task]);
  render(<PolicyDependencyResolution taskStore={store} />);
  return store;
}

beforeEach(() => {
  jest.resetAllMocks();
  api.policiesMinions.mockResolvedValue({ data: [], total: 0 });
});

it("renders nothing without a dependency conflict", () => {
  const { container } = render(
    <PolicyDependencyResolution
      taskStore={(() => {
        const store = new TaskStore(ExecutionKind.Policy, "P", jest.fn());
        store.updateTasks([policy({ reason: "target_query_removed" })]);
        return store;
      })()}
    />
  );
  expect(container).toBeEmptyDOMElement();
});

it("offers only running without a dependency when migration reset the parent", () => {
  mountForPolicy(policy(conflict));
  expect(screen.queryByRole("button", { name: /task.dependency.keep/ })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: /task.dependency.confirm-none/ })).toBeEnabled();
});

it("saves the migrated pair only after confirmation", async () => {
  const user = userEvent.setup();
  const store = mountForPolicy(policy(conflict, { parent_id: "root", condition: "any" }));
  api.policyUpdate.mockResolvedValueOnce(
    policy(
      { reason: "dependencies_resolved" },
      { parent_id: "root", condition: "any" },
      "2026-01-02"
    )
  );

  await user.click(screen.getByRole("button", { name: /task.dependency.keep/ }));
  expect(await screen.findByText("task.dependency.keep-question")).toBeInTheDocument();
  expect(api.policyUpdate).not.toHaveBeenCalled();

  await user.click(screen.getByRole("button", { name: "actions.confirm" }));
  await waitFor(() => expect(store.migration).toBeNull());
  expect(api.policyUpdate).toHaveBeenCalledWith({
    pid: "P",
    PolicySafeUpdateSchema: { parent_id: "root", condition: "any" },
  });
  expect(screen.queryByRole("button", { name: /task.dependency/ })).not.toBeInTheDocument();
});
