import { ResponseError } from "@saltbox/saltbox-core-api-client";
import { notify } from "@saltbox/saltbox-frontend-common";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { ExecutionKind } from "saltbox-core/shared/execution";
import { taskTemplateService } from "saltbox-core/shared/services/task-template.service";
import { buildDefaultTaskTemplate } from "saltbox-core/shared/sls-templates";
import { apiCoreStore } from "saltbox-core/store";

import { taskCreationService } from "../service";

import { TaskCreate } from "./task-create";
import { TaskModal } from "./task-modal";

jest.mock("saltbox-core/shared/utils/template-schema-validation", () => ({
  getTemplateSchemaError: () => null,
}));
jest.mock("saltbox-core/store", () => ({
  apiCoreStore: {
    minionCollectionsApi: { minionCollectionPoliciesList: jest.fn().mockResolvedValue([]) },
    tasksApi: { taskTargetingMasters: jest.fn().mockResolvedValue([]) },
    policiesApi: { policyTargetingMasters: jest.fn().mockResolvedValue([]) },
  },
}));
jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "ru" } }),
}));
jest.mock("saltbox-core/features/template-picker", () => ({
  TemplatePickerModal: ({ isOpen, onSelectTemplate }) =>
    isOpen && (
      <button onClick={() => onSelectTemplate({ sourceId: "src", templateId: "demo" })}>
        Select template
      </button>
    ),
}));
jest.mock("./task-configuration-tab", () => ({
  TaskConfigurationTab: ({
    onSubmit,
    initialData,
    topContent,
    onReturnToTemplatePicker,
    initialShowAdvanced,
  }) => (
    <>
      {topContent}
      {initialShowAdvanced && <span>Batch size {initialData.batch_size}</span>}
      <button
        onClick={() =>
          onReturnToTemplatePicker({
            configuration: { ...initialData, batch_size: 7, save_pillars_as_default: false },
            showAdvanced: true,
          })
        }
      >
        Back to picker
      </button>
      <button onClick={() => onSubmit({ ...initialData, save_pillars_as_default: false })}>
        preview
      </button>
    </>
  ),
}));
jest.mock("saltbox-core/features/masters", () => ({
  MasterStatusBadge: () => null,
}));
jest.mock("saltbox-core/shared/components/collection-applied-filter-popover", () => ({
  CollectionAppliedFilterPopover: () => null,
}));

beforeEach(() => {
  const getComputedStyle = window.getComputedStyle.bind(window);
  jest.spyOn(window, "getComputedStyle").mockImplementation((element) => getComputedStyle(element));
});

afterEach(() => jest.restoreAllMocks());

it("loads a schema only on selection and restores the draft on reopening", async () => {
  const user = userEvent.setup();
  const load = jest.spyOn(taskTemplateService, "loadTemplateById").mockResolvedValue({
    ...buildDefaultTaskTemplate("test.ping"),
    id: "demo",
  });
  render(
    <TaskCreate
      isOpen
      context={{ executionKind: ExecutionKind.Task, slug: "K" }}
      onClose={jest.fn()}
      onTaskCreated={jest.fn()}
    />
  );
  await user.click(screen.getByRole("button", { name: "Select template" }));
  await user.click(await screen.findByRole("button", { name: "Back to picker" }));
  await waitFor(() => expect(screen.queryByText("Back to picker")).not.toBeInTheDocument());
  expect(load.mock.calls).toEqual([["src", "demo"]]);

  await user.click(screen.getByRole("button", { name: "Select template" }));
  expect(await screen.findByText("Batch size 7")).toBeInTheDocument();
  expect(load).toHaveBeenCalledTimes(2);
});

it("keeps the task preview when only the filter schema changes and passes targets to Scheduler", async () => {
  const user = userEvent.setup();
  const renderPluginButtons = jest.fn(() => <button>Schedule</button>);
  const minions = [{ minion_id: "pc", salt_master: "m1" }];
  const context = {
    executionKind: ExecutionKind.Task,
    slug: "K",
    minionList: minions,
    renderPluginButtons,
  };
  const props = {
    selection: { kind: "custom-function", fun: "test.ping" } as const,
    onReturnedToPicker: jest.fn(),
    onFlowDismissed: jest.fn(),
    onReturnToTemplatePicker: jest.fn(),
    onTaskCreated: jest.fn(),
  };
  const { rerender } = render(<TaskModal {...props} context={context} />);
  await user.click(await screen.findByRole("button", { name: "preview" }));
  const submit = await screen.findByRole("button", { name: "task-create.create-button" });
  await waitFor(() => expect(submit).toBeEnabled());
  rerender(<TaskModal {...props} context={{ ...context, queryFilterSchema: [] }} />);
  expect(apiCoreStore.tasksApi.taskTargetingMasters).toHaveBeenCalledTimes(1);
  expect(submit).toBeEnabled();
  expect(screen.getByRole("button", { name: "Schedule" })).toBeInTheDocument();
  expect(renderPluginButtons).toHaveBeenCalledWith(
    expect.objectContaining({
      taskCreateRequest: expect.objectContaining({
        targeting: { collection_slug: "K", minions },
      }),
    }),
    expect.anything()
  );
});

it("requires fresh confirmation of the filter before retrying a rejected task", async () => {
  const query = { os: "Linux" };
  const onCreated = jest.fn();
  jest.spyOn(notify, "success").mockImplementation(() => undefined);
  const create = jest
    .spyOn(taskCreationService, "createTask")
    .mockRejectedValueOnce(new ResponseError({ status: 403 } as Response))
    .mockResolvedValueOnce("T");
  render(
    <TaskModal
      selection={{ kind: "custom-function", fun: "test.ping" }}
      context={{ executionKind: ExecutionKind.Task, slug: "K", query }}
      onReturnedToPicker={jest.fn()}
      onFlowDismissed={jest.fn()}
      onReturnToTemplatePicker={jest.fn()}
      onTaskCreated={onCreated}
    />
  );
  fireEvent.click(await screen.findByText("preview"));
  const submit = await screen.findByRole("button", { name: "task-create.create-button" });
  await waitFor(() => expect(submit).toBeEnabled());
  fireEvent.click(submit);
  expect(
    await screen.findByText("task-create.confirm-apply-to-filtered-collection-description")
  ).toBeInTheDocument();
  expect(create).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("actions.yes"));
  await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(screen.queryByText("actions.yes")).not.toBeInTheDocument());
  expect(onCreated).not.toHaveBeenCalled();
  expect(submit).toBeEnabled();

  fireEvent.click(submit);
  const confirm = await screen.findByText("actions.yes");
  expect(create).toHaveBeenCalledTimes(1);
  fireEvent.click(confirm);
  await waitFor(() => expect(onCreated).toHaveBeenCalledWith("T"));
  expect(create).toHaveBeenCalledTimes(2);
  expect(create).toHaveBeenLastCalledWith(
    expect.objectContaining({ targeting: { collection_slug: "K", query } }),
    ExecutionKind.Task
  );
});

it("confirms the whole collection for a policy and rejects duplicate submissions", async () => {
  const buildRequest = jest.spyOn(taskCreationService, "buildCreateRequest");
  const create = jest
    .spyOn(taskCreationService, "createTask")
    .mockRejectedValueOnce(new TypeError("Failed to fetch"));
  const onCreated = jest.fn();
  render(
    <TaskModal
      selection={{ kind: "custom-function", fun: "test.ping" }}
      context={{ executionKind: ExecutionKind.Policy, slug: "K" }}
      onReturnedToPicker={jest.fn()}
      onFlowDismissed={jest.fn()}
      onReturnToTemplatePicker={jest.fn()}
      onTaskCreated={onCreated}
    />
  );
  expect(
    await screen.findByText("task-create.warning-apply-to-whole-collection")
  ).toBeInTheDocument();
  fireEvent.click(screen.getByText("preview"));
  const submit = await screen.findByRole("button", { name: "policy-create.create-button" });
  await waitFor(() => expect(submit).toBeEnabled());
  expect(apiCoreStore.policiesApi.policyTargetingMasters).toHaveBeenCalledTimes(1);
  expect(buildRequest).not.toHaveBeenCalled();
  const back = screen.getByRole("button", { name: "task-create.back-to-config" });
  fireEvent.click(submit);
  expect(back).toBeDisabled();
  expect(await screen.findByText("policy-create.confirm-description")).toBeInTheDocument();
  fireEvent.click(await screen.findByText("actions.no"));
  expect(create).not.toHaveBeenCalled();
  await waitFor(() => expect(back).toBeEnabled());
  await waitFor(() => expect(screen.queryByText("actions.yes")).not.toBeInTheDocument());
  fireEvent.click(submit);
  fireEvent.click(submit);
  fireEvent.click(await screen.findByText("actions.yes"));
  expect(await screen.findByText("task.creation-uncertain")).toBeInTheDocument();
  expect(screen.queryByText("policy-create.error-creating-policy")).not.toBeInTheDocument();
  expect(create).toHaveBeenCalledTimes(1);
  expect(buildRequest).toHaveBeenCalledTimes(1);
  expect(onCreated).not.toHaveBeenCalled();
  expect(screen.queryByText("policy-create.create-button")).not.toBeInTheDocument();
});
