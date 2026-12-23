import { PolicyCondition, ResponseError, type PolicyModel } from "@saltbox/saltbox-core-api-client";
import { enCommon, ruCommon } from "@saltbox/saltbox-frontend-common";
import { act, fireEvent, render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createInstance } from "i18next";
import { observable, runInAction } from "mobx";

import en from "saltbox-core/locales/en/base.json";
import ru from "saltbox-core/locales/ru/base.json";
import { apiCoreStore, type TaskStore } from "saltbox-core/store";
import { mockVirtualTableLayout } from "saltbox-core/test-utils/mock-virtual-table-layout";

import { TaskDetailsModal } from "./task-details-modal";

jest.mock("saltbox-core/store", () => ({
  apiCoreStore: {
    policiesApi: {
      policyRetrieve: jest.fn(),
      policyUpdate: jest.fn(),
      policyTargetingMasters: jest.fn(),
    },
    tasksApi: { taskTargetingMasters: jest.fn() },
    minionCollectionsApi: { minionCollectionPoliciesList: jest.fn() },
  },
}));
const mockTranslate = jest.fn<string, [string, Record<string, unknown>?]>();
jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: mockTranslate, i18n: { language: "ru" } }),
}));
jest.mock("saltbox-core/shared/components/collection-applied-filter-popover", () => ({
  CollectionAppliedFilterPopover: () => null,
}));
mockVirtualTableLayout();
const controllers = jest.mocked(apiCoreStore.policiesApi.policyTargetingMasters);
beforeEach(() => {
  mockTranslate.mockImplementation((key) => key);
  const getStyle = window.getComputedStyle.bind(window);
  jest.spyOn(window, "getComputedStyle").mockImplementation((element) => getStyle(element));
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.resetAllMocks();
});

async function openDetails(overrides: Partial<PolicyModel> = {}) {
  const user = userEvent.setup();
  const task = {
    id: "P",
    weight: 1000,
    created: "a",
    modified: "a",
    description: "original",
    target_collection: { slug: "s" },
    fun: "test.echo",
    batch_size: 0,
    max_retries: 0,
    max_jobs_count_at_same_time: 1,
    retry_delay: 60,
    ...overrides,
  } as PolicyModel;
  const store = observable({
    task,
    isPolicy: true,
    kind: "policy",
    updateTasks([updated]: PolicyModel[]) {
      this.task = updated;
    },
  });
  jest.mocked(apiCoreStore.policiesApi.policyRetrieve).mockResolvedValue(task);
  jest
    .mocked(apiCoreStore.minionCollectionsApi.minionCollectionPoliciesList)
    .mockResolvedValue([{ id: "P", created: "a", modified: "a", weight: 1000 }]);
  render(<TaskDetailsModal taskStore={store as unknown as TaskStore} />);
  await user.click(screen.getByText("policy.show-details"));
  return { user, task, store };
}

async function openEditor() {
  const { user, task } = await openDetails();
  await user.click(await screen.findByText("actions.edit"));
  const field = await screen.findByDisplayValue("original");
  return { field, user, task };
}

it("allows edits from the visible card on a temporary GET failure and merges them on retry", async () => {
  const read = jest.mocked(apiCoreStore.policiesApi.policyRetrieve);
  read.mockRejectedValueOnce(new ResponseError({ status: 503 } as Response));
  const { user, task } = await openDetails();
  await user.click(await screen.findByText("actions.edit"));
  const retry = await screen.findByText("policy-edit.retry");
  const field = await screen.findByDisplayValue("original");
  await user.type(field, "!");
  const save = screen.getByRole("button", { name: "actions.save" });
  expect(save).toBeDisabled();
  let finish: (policy: PolicyModel) => void;
  read.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      })
  );
  await user.click(retry);
  await user.type(field, "?");
  await act(async () => finish({ ...task, batch_size: 7 }));
  await waitFor(() => expect(save).toBeEnabled());
  expect(field).toHaveValue("original!?");
  expect(screen.getByRole("spinbutton", { name: /task-create.batch-size/ })).toHaveValue("7");
  expect(apiCoreStore.policiesApi.policyUpdate).not.toHaveBeenCalled();
}, 15000);

it.each([403, 404])("does not fall back to a cached form on GET %s", async (status) => {
  jest
    .mocked(apiCoreStore.policiesApi.policyRetrieve)
    .mockRejectedValueOnce(new ResponseError({ status } as Response));
  const { user } = await openDetails();
  const message = status === 403 ? "policy-edit.denied" : "policy-edit.missing";
  expect(await screen.findByText(message)).toBeInTheDocument();
  await user.click(await screen.findByText("actions.edit"));
  expect(await screen.findByRole("button", { name: "actions.save" })).toBeDisabled();
  expect(screen.getByText(message)).toBeVisible();
  expect(screen.queryByDisplayValue("original")).not.toBeInTheDocument();
  expect(apiCoreStore.policiesApi.policyRetrieve).toHaveBeenCalledTimes(1);
});

it("distinguishes a missing collection tree from a missing policy in both modes", async () => {
  const list = jest.mocked(apiCoreStore.minionCollectionsApi.minionCollectionPoliciesList);
  list.mockRejectedValueOnce(new ResponseError({ status: 404 } as Response));
  const { user } = await openDetails();
  await waitFor(() => expect(screen.getByText("policy-placement.load-error")).toBeVisible());
  expect(screen.getByText("original")).toBeVisible();
  await user.click(screen.getByText("actions.edit"));
  const field = await screen.findByDisplayValue("original");
  expect(screen.getByText("policy-placement.load-error")).toBeVisible();
  expect(screen.queryByText("policy-edit.missing")).not.toBeInTheDocument();
  await user.type(field, "!");
  const save = screen.getByRole("button", { name: "actions.save" });
  expect(save).toBeDisabled();
  await user.click(screen.getByText("policy-edit.retry"));
  await waitFor(() => expect(save).toBeEnabled());
  expect(field).toHaveValue("original!");
  expect(list).toHaveBeenCalledTimes(2);
}, 15000);

it("clears the rejected parent error when changing condition and keeps other field errors", async () => {
  const pair = { parent_id: "A", condition: PolicyCondition.Any };
  const row = { id: "A", created: "a", modified: "a", weight: 1000 };
  const list = jest.mocked(apiCoreStore.minionCollectionsApi.minionCollectionPoliciesList);
  const tree = [row, { ...row, id: "P", ...pair }];
  list.mockResolvedValueOnce(tree);
  const { user, task } = await openDetails(pair);
  list.mockResolvedValue(tree);
  const detail = ["parent_id", "description"].map((key) => ({
    loc: ["body", key],
    msg: "Rejected " + key,
    type: "value_error",
  }));
  jest.mocked(apiCoreStore.policiesApi.policyUpdate).mockRejectedValueOnce(
    new ResponseError({
      status: 422,
      clone: () => ({ text: async () => JSON.stringify({ detail }) }),
    } as Response)
  );
  await user.click(await screen.findByText("actions.edit"));
  const field = await screen.findByDisplayValue("original");
  await user.type(field, "!");
  const condition = screen.getByRole("combobox", { name: "execution.filter-fields.condition" });
  await user.click(condition);
  await user.click(await screen.findByText("policy-placement.success"));
  const save = screen.getByRole("button", { name: "actions.save" });
  await user.click(save);
  expect(await screen.findByText("Rejected parent_id")).toBeVisible();
  await user.click(condition);
  await user.click(await screen.findByText("policy-placement.any"));
  await waitFor(() => expect(screen.queryByText("Rejected parent_id")).not.toBeInTheDocument());
  expect(screen.getAllByText("Rejected description").length).toBeGreaterThan(0);
  expect(save).toBeDisabled();
  await user.type(field, "!");
  expect(save).toBeEnabled();
  const write = jest.mocked(apiCoreStore.policiesApi.policyUpdate);
  write.mockResolvedValueOnce({ ...task, description: "original!!" });
  await user.click(save);
  await screen.findByText("actions.edit");
  expect(write.mock.calls.at(-1)[0]).toEqual({
    pid: "P",
    PolicySafeUpdateSchema: { description: "original!!" },
  });
}, 15000);

it("shares the opening snapshot across modes and reads a new pair only after reopening", async () => {
  const read = jest.mocked(apiCoreStore.policiesApi.policyRetrieve);
  const list = jest.mocked(apiCoreStore.minionCollectionsApi.minionCollectionPoliciesList);
  const { user, task, store } = await openDetails();
  await screen.findByRole("table", { name: "policy-placement.position" });
  expect(read).toHaveBeenCalledTimes(1);
  expect(list).toHaveBeenCalledTimes(1);
  const remote = {
    ...task,
    description: "remote",
    weight: 20,
    status: { type: "running", data: {}, created: "b", modified: "b" },
  } as PolicyModel;
  read.mockResolvedValue(remote);
  list.mockResolvedValue([{ id: "P", created: "a", modified: "b", weight: 20 }]);
  act(() => runInAction(() => store.updateTasks([{ ...remote, description: "event" }])));
  expect(screen.getByText("original")).toBeVisible();
  for (let attempt = 0; attempt < 2; attempt++) {
    await user.click(await screen.findByText("actions.edit"));
    expect(await screen.findByDisplayValue("original")).toBeVisible();
    const weight = screen.getByRole("spinbutton", { name: /policy-placement.order/ });
    expect(weight).toHaveValue("1000");
    fireEvent.change(weight, { target: { value: "30" } });
    expect(screen.queryByText("policy-edit.active")).not.toBeInTheDocument();
    fireEvent.change(weight, { target: { value: "1000" } });
    await user.click(screen.getByText("actions.cancel"));
    expect(await screen.findByText("original")).toBeVisible();
    expect(screen.getByRole("row", { current: true })).toHaveTextContent("1000");
  }
  expect(read).toHaveBeenCalledTimes(1);
  expect(list).toHaveBeenCalledTimes(1);
  fireEvent.keyDown(screen.getByText("policy.details-title"), { key: "Escape", keyCode: 27 });
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  await user.click(screen.getByText("policy.show-details"));
  await waitFor(() => expect(screen.getByText("remote")).toBeVisible());
  expect(await screen.findByRole("row", { current: true })).toHaveTextContent("20");
  await user.click(screen.getByText("actions.edit"));
  const weight = await screen.findByRole("spinbutton", { name: /policy-placement.order/ });
  fireEvent.change(weight, { target: { value: "30" } });
  expect(await screen.findByText("policy-edit.active")).toBeVisible();
  expect(read).toHaveBeenCalledTimes(2);
  expect(list).toHaveBeenCalledTimes(2);
}, 15000);

it("switches to editing and back on cancel without replacing the dialog", async () => {
  const { user } = await openDetails();
  const details = await screen.findByRole("dialog", { name: "policy.details-title" });
  const dialog = within(details);
  const edit = dialog.getByRole("button", { name: "actions.edit" });
  expect(dialog.getByText("policy.details-title")).toAppearBefore(edit);
  expect(edit).toAppearBefore(dialog.getByText("task.details.template-info"));

  await user.click(edit);
  const editor = await screen.findByRole("dialog", { name: "policy-edit.title" });
  expect(editor).toBe(details);
  expect(screen.getAllByRole("dialog")).toHaveLength(1);
  await waitFor(() => expect(within(editor).getByText("policy-edit.title")).toHaveFocus());
  expect(await within(editor).findByDisplayValue("original")).toBeInTheDocument();
  expect(within(editor).queryByText("actions.edit")).not.toBeInTheDocument();

  await user.click(within(editor).getByRole("button", { name: "actions.cancel" }));
  const returned = await screen.findByRole("dialog", { name: "policy.details-title" });
  expect(returned).toBe(editor);
  expect(screen.getAllByRole("dialog")).toHaveLength(1);
  expect(await dialog.findByRole("button", { name: "actions.edit" })).toBeInTheDocument();
  expect(dialog.getByText("policy.details-title")).toHaveFocus();
  expect(dialog.queryByDisplayValue("original")).not.toBeInTheDocument();
  expect(apiCoreStore.policiesApi.policyUpdate).not.toHaveBeenCalled();
});

it("updates the title immediately and ignores a second edit click during fade-out", async () => {
  await openDetails();
  const position = await screen.findByRole("table", { name: "policy-placement.position" });
  const edit = screen.getByRole("button", { name: "actions.edit" });

  fireEvent.click(edit);
  expect(screen.getByText("policy-edit.title")).toBeInTheDocument();
  expect(screen.queryByText("policy.details-title")).not.toBeInTheDocument();
  expect(position).toBeInTheDocument();
  fireEvent.click(edit);
  expect(apiCoreStore.policiesApi.policyRetrieve).toHaveBeenCalledTimes(1);

  expect(await screen.findByDisplayValue("original")).toBeInTheDocument();
  expect(position).not.toBeInTheDocument();
  expect(apiCoreStore.policiesApi.policyUpdate).not.toHaveBeenCalled();
});

it("disables the parent picker while the editor fades out after cancel", async () => {
  await openEditor();
  const parent = screen.getByRole("combobox", { name: "policy-placement.parent" });
  expect(parent).toBeEnabled();

  fireEvent.click(screen.getByText("actions.cancel"));
  await screen.findByText("policy.details-title");
  expect(parent).toBeInTheDocument();
  expect(parent).toBeDisabled();
  await screen.findByText("actions.edit");
  expect(parent).not.toBeInTheDocument();
  expect(apiCoreStore.policiesApi.policyUpdate).not.toHaveBeenCalled();
});

it("shows refreshed details in the same dialog after saving", async () => {
  const { field, user, task } = await openEditor();
  const editor = screen.getByRole("dialog", { name: "policy-edit.title" });
  const write = jest.mocked(apiCoreStore.policiesApi.policyUpdate);
  write.mockResolvedValueOnce({ ...task, description: "original!" });
  await user.type(field, "!");
  await user.click(within(editor).getByRole("button", { name: "actions.save" }));
  const details = await screen.findByRole("dialog", { name: "policy.details-title" });
  expect(details).toBe(editor);
  expect(await within(details).findByText("original!")).toBeInTheDocument();
  expect(screen.getAllByRole("dialog")).toHaveLength(1);
  expect(write).toHaveBeenCalledTimes(1);
  await user.click(await screen.findByText("actions.edit"));
  expect(await screen.findByDisplayValue("original!")).toBeVisible();
  expect(apiCoreStore.policiesApi.policyRetrieve).toHaveBeenCalledTimes(2);
  expect(apiCoreStore.minionCollectionsApi.minionCollectionPoliciesList).toHaveBeenCalledTimes(3);
});

it("retries only the final tree in details and uses the actual position for the next edit", async () => {
  const { field, user, task } = await openEditor();
  const read = jest.mocked(apiCoreStore.policiesApi.policyRetrieve);
  const list = jest.mocked(apiCoreStore.minionCollectionsApi.minionCollectionPoliciesList);
  const write = jest.mocked(apiCoreStore.policiesApi.policyUpdate);
  const row = { id: "P", created: "a", modified: "a", weight: 1000 };
  list.mockResolvedValueOnce([row]).mockRejectedValueOnce(new TypeError("offline"));
  write.mockResolvedValueOnce({ ...task, description: "original!" });
  await user.type(field, "!");
  await user.click(screen.getByRole("button", { name: "actions.save" }));
  expect(await screen.findByRole("button", { name: "actions.edit" })).toBeEnabled();
  expect(screen.getByText("policy-edit.unverified")).toBeVisible();
  list.mockResolvedValue([{ ...row, weight: 22 }]);
  await user.click(screen.getByRole("button", { name: "actions.retry" }));
  expect(await screen.findByText("policy-edit.moved")).toBeVisible();
  await user.click(screen.getByRole("button", { name: "actions.edit" }));
  expect(await screen.findByDisplayValue("original!")).toBeVisible();
  expect(screen.getByRole("spinbutton", { name: /policy-placement.order/ })).toHaveValue("22");
  expect(read).toHaveBeenCalledTimes(2);
  expect(list).toHaveBeenCalledTimes(4);
  expect(write).toHaveBeenCalledTimes(1);
}, 15000);

it("shows the description first and the policy position between execution settings and targets", async () => {
  const tree = [{ id: "P", created: "a", modified: "a", weight: 1000 }];
  let finish: (value: typeof tree) => void;
  jest.mocked(apiCoreStore.minionCollectionsApi.minionCollectionPoliciesList).mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    })
  );
  await openDetails();
  const details = await screen.findByRole("dialog");
  const dialog = within(details);
  const skeleton = dialog.getByText("", { selector: ".ant-skeleton-active" });
  await waitFor(() => expect(skeleton).toBeVisible());
  expect(dialog.getByText("task.details.system-parameters")).toAppearBefore(skeleton);
  expect(skeleton).toAppearBefore(dialog.getByText("task.details.target-info"));
  await act(async () => finish(tree));
  const position = await dialog.findByRole("table", { name: "policy-placement.position" });
  expect(skeleton).not.toBeInTheDocument();
  expect(dialog.getByText("task.details.system-parameters")).toAppearBefore(position);
  expect(position).toAppearBefore(dialog.getByText("task.details.target-info"));
  const general = dialog.getAllByRole("table")[0];
  const rows = within(general).getAllByRole("row");
  expect(rows[0]).toHaveTextContent("execution.filter-fields.description");
  expect(rows[0]).toHaveTextContent("original");
  expect(rows[1]).toHaveTextContent("task.details.template-title");
  expect(dialog.getAllByText("execution.filter-fields.description")).toHaveLength(1);
  expect(position).toHaveTextContent("policy-placement.root");
  expect(within(position).queryByRole("link")).not.toBeInTheDocument();
  expect(dialog.queryByText("execution.filter-fields.condition")).not.toBeInTheDocument();
});

it.each(["template-A", null])(
  "keeps controllers out of policy details before and after editing (template %s)",
  async (templateId) => {
    const { user } = await openDetails({ task_template_id: templateId });
    const dialog = within(await screen.findByRole("dialog"));
    await dialog.findByRole("table", { name: "policy-placement.position" });
    await waitFor(() => expect(dialog.getByText("task.details.target-info")).toBeVisible());
    expect(dialog.queryByText("masters.title")).not.toBeInTheDocument();

    await user.click(dialog.getByText("actions.edit"));
    const editor = within(await screen.findByRole("dialog", { name: "policy-edit.title" }));
    await editor.findByDisplayValue("original");
    await user.click(editor.getByText("actions.cancel"));
    const returned = within(await screen.findByRole("dialog", { name: "policy.details-title" }));
    expect(await returned.findByText("task.details.target-info")).toBeInTheDocument();
    expect(returned.queryByText("masters.title")).not.toBeInTheDocument();
    expect(controllers).not.toHaveBeenCalled();
    expect(apiCoreStore.tasksApi.taskTargetingMasters).not.toHaveBeenCalled();
  }
);

it("does not load controllers for a regular task", async () => {
  const store = {
    task: { id: "T", fun: "test.echo", target_collection: { slug: "s" } },
    isPolicy: false,
    kind: "task",
  } as unknown as TaskStore;
  render(<TaskDetailsModal taskStore={store} />);
  await userEvent.setup().click(screen.getByText("task.show-details"));
  await waitFor(() => expect(screen.getByText("task.details.target-info")).toBeVisible());
  expect(screen.queryByText("masters.title")).not.toBeInTheDocument();
  expect(controllers).not.toHaveBeenCalled();
  expect(apiCoreStore.tasksApi.taskTargetingMasters).not.toHaveBeenCalled();
  expect(apiCoreStore.policiesApi.policyRetrieve).not.toHaveBeenCalled();
  expect(apiCoreStore.minionCollectionsApi.minionCollectionPoliciesList).not.toHaveBeenCalled();
});

it("shows the parent as plain text with condition and weight only in the policy position", async () => {
  const parent = { id: "A", description: "Parent", created: "a", modified: "a", weight: 1000 };
  const placement = { parent_id: parent.id, condition: PolicyCondition.Any, weight: 2500 };
  jest
    .mocked(apiCoreStore.minionCollectionsApi.minionCollectionPoliciesList)
    .mockResolvedValueOnce([parent, { ...parent, id: "P", description: "Child", ...placement }]);
  await openDetails(placement);
  const dialog = within(await screen.findByRole("dialog"));
  const position = within(await dialog.findByRole("table", { name: "policy-placement.position" }));
  await waitFor(() => expect(position.getByText("A")).toBeVisible());
  expect(position.getByLabelText("policy-placement.parent")).toBeVisible();
  expect(position.queryByRole("link")).not.toBeInTheDocument();
  const current = within(position.getByRole("row", { current: true }));
  expect(current.getByText("test.echo")).toBeVisible();
  expect(dialog.getByRole("table", { name: "policy-placement.position" })).not.toHaveTextContent(
    /Parent|Child/
  );
  expect(current.getByTitle("minions.policies.condition-any")).toBeInTheDocument();
  expect(current.getByText("2500")).toBeInTheDocument();
  expect(dialog.queryByText("policy-placement.parent")).not.toBeInTheDocument();
  expect(dialog.queryByText("execution.filter-fields.condition")).not.toBeInTheDocument();
  expect(dialog.queryByText("policy-placement.order")).not.toBeInTheDocument();
});

it("keeps the input on canceling discard and returns to the same policy without PATCH", async () => {
  const { field, user } = await openEditor();
  expect(screen.getByRole("button", { name: "actions.save" })).toBeDisabled();
  await user.type(field, "!");
  const position = await screen.findByRole("table", { name: "policy-placement.position" });
  expect(within(position).getByRole("row", { current: true })).toHaveTextContent("test.echo · P");
  expect(position).not.toHaveTextContent("original");
  await user.click(screen.getByText("actions.cancel"));
  const confirm = (await screen.findAllByText("unsaved-changes.title"))[0];
  const dialog = screen.getAllByRole("dialog").at(-1);
  await user.click(within(dialog).getByText("actions.cancel"));
  await waitFor(() => expect(confirm).not.toBeInTheDocument());
  expect(field).toHaveValue("original!");
  await user.click(screen.getByText("actions.cancel"));
  await user.click(await screen.findByText("actions.close"));
  await waitFor(() => expect(screen.getByText("actions.edit")).toBeVisible());
  expect(screen.getByText("original")).toBeVisible();
  expect(apiCoreStore.policiesApi.policyRetrieve).toHaveBeenCalledTimes(1);
  expect(apiCoreStore.minionCollectionsApi.minionCollectionPoliciesList).toHaveBeenCalledTimes(1);
  expect(apiCoreStore.policiesApi.policyUpdate).not.toHaveBeenCalled();
}, 15000);

it("blocks all exits only during PATCH and allows closing before the position GET finishes", async () => {
  const { field, user, task } = await openEditor();
  const write = jest.mocked(apiCoreStore.policiesApi.policyUpdate);
  const list = jest.mocked(apiCoreStore.minionCollectionsApi.minionCollectionPoliciesList);
  let resolve: (value: PolicyModel) => void;
  write.mockReturnValueOnce(
    new Promise((done) => {
      resolve = done;
    })
  );
  await user.type(field, "!");
  act(() => field.blur());
  const save = screen.getByRole("button", { name: "actions.save" });
  fireEvent.click(save);
  await waitFor(() => expect(write).toHaveBeenCalledTimes(1));
  const title = screen.getByText("policy-edit.title");
  const dialog = screen.getByRole("dialog");
  expect(title).toHaveFocus();
  expect(within(dialog).queryByRole("button", { name: "Close" })).not.toBeInTheDocument();
  expect(field).toBeDisabled();
  expect(save).toBeDisabled();
  expect(screen.getByRole("button", { name: "actions.cancel" })).toBeDisabled();
  fireEvent.keyDown(title, { key: "Escape", keyCode: 27 });
  fireEvent.click(screen.getByText("", { selector: ".ant-modal-wrap" }));
  expect(dialog).toBeVisible();
  expect(screen.queryByText("unsaved-changes.title")).not.toBeInTheDocument();

  let finish: () => void;
  list.mockReturnValueOnce(
    new Promise((done) => {
      finish = () => done([]);
    })
  );
  await act(async () => resolve({ ...task, description: "original!" }));
  const detailsTitle = await screen.findByText("policy.details-title");
  expect(list).toHaveBeenCalledTimes(3);
  expect(within(dialog).getByRole("button", { name: "Close" })).toBeVisible();
  fireEvent.keyDown(detailsTitle, { key: "Escape", keyCode: 27 });
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  await act(async () => finish());
  expect(write).toHaveBeenCalledTimes(1);
}, 15000);

it("protects the rejected input on close after a 422 and clears it on confirmed discard", async () => {
  const { field, user } = await openEditor();
  const write = jest.mocked(apiCoreStore.policiesApi.policyUpdate);
  const detail = [{ loc: ["body", "description"], msg: "Rejected input", type: "value_error" }];
  write.mockRejectedValueOnce(
    new ResponseError({
      status: 422,
      clone: () => ({ text: async () => JSON.stringify({ detail }) }),
    } as Response)
  );
  await user.type(field, "!");
  await user.click(screen.getByRole("button", { name: "actions.save" }));
  await screen.findAllByText("Rejected input");
  expect(field).toHaveValue("original!");
  expect(field).toBeEnabled();
  expect(screen.getByRole("button", { name: "actions.save" })).toBeDisabled();
  await user.click(screen.getByRole("button", { name: "Close" }));
  await screen.findAllByText("unsaved-changes.title");
  await user.click(await screen.findByText("actions.close"));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  await user.click(screen.getByText("policy.show-details"));
  await user.click(await screen.findByText("actions.edit"));
  expect(await screen.findByDisplayValue("original")).toBeVisible();
  expect(screen.queryByText("Rejected input")).not.toBeInTheDocument();
  expect(write).toHaveBeenCalledTimes(1);
}, 15000);

it("does not overwrite a reverted description after partial recovery in the background", async () => {
  const { field, user, task } = await openEditor();
  const read = jest.mocked(apiCoreStore.policiesApi.policyRetrieve);
  const write = jest.mocked(apiCoreStore.policiesApi.policyUpdate);
  await user.type(field, "!");
  const batch = screen.getByRole("spinbutton", { name: /task-create.batch-size/ });
  await user.clear(batch);
  await user.type(batch, "4");
  let finish: (value: PolicyModel) => void;
  write.mockImplementationOnce(async () => {
    read.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      })
    );
    throw new TypeError("offline");
  });
  await user.click(screen.getByRole("button", { name: "actions.save" }));
  await waitFor(() => expect(read).toHaveBeenCalledTimes(3));
  fireEvent.click(screen.getByText("", { selector: ".ant-modal-wrap" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(write.mock.calls[0][0].PolicySafeUpdateSchema).toEqual({
    description: "original!",
    batch_size: 4,
  });

  await act(async () => finish({ ...task, description: "original!" }));
  await user.click(screen.getByText("policy.show-details"));
  await user.click(await screen.findByText("actions.edit"));
  await screen.findByDisplayValue("4");
  write.mockResolvedValue({ ...task, batch_size: 4 });
  await user.click(screen.getByRole("button", { name: "actions.save" }));
  await waitFor(() => expect(write).toHaveBeenCalledTimes(2));
  expect(write.mock.calls[1][0].PolicySafeUpdateSchema).toEqual({ batch_size: 4 });
}, 15000);

it("finishes the initial tree read after declining discard with an early draft", async () => {
  const list = jest.mocked(apiCoreStore.minionCollectionsApi.minionCollectionPoliciesList);
  const rows = [{ id: "P", created: "a", modified: "a", weight: 1000 }];
  let finish: (value: typeof rows) => void;
  const pending = new Promise<typeof rows>((resolve) => {
    finish = resolve;
  });
  list.mockReturnValueOnce(pending);
  const { user, field } = await openEditor();
  const skeleton = within(screen.getByRole("dialog")).getByText("", {
    selector: ".ant-skeleton-active",
  });
  await waitFor(() => expect(skeleton).toBeVisible());
  expect(field).toAppearBefore(skeleton);
  await user.type(field, "!");
  await user.click(screen.getByText("actions.cancel"));
  const confirm = (await screen.findAllByText("unsaved-changes.title"))[0];
  await user.click(within(screen.getAllByRole("dialog").at(-1)).getByText("actions.cancel"));
  await waitFor(() => expect(confirm).not.toBeInTheDocument());
  await act(async () => finish(rows));
  expect(skeleton).not.toBeInTheDocument();
  expect(screen.getByRole("table", { name: "policy-placement.position" })).toBeVisible();
  expect(field).toHaveValue("original!");
  expect(screen.getByRole("button", { name: "actions.save" })).toBeEnabled();
  expect(apiCoreStore.policiesApi.policyUpdate).not.toHaveBeenCalled();
}, 15000);

it.each([
  ["ru", "На сервере 1 мин, введено 2 мин"],
  ["en", "Server value 1 min, entered value 2 min"],
])("shows both retry delays with units in the %s conflict", async (lng, message) => {
  const i18n = createInstance();
  await i18n.init({
    lng,
    defaultNS: "base",
    resources: { ru: { base: ru, common: ruCommon }, en: { base: en, common: enCommon } },
  });
  const { user, task } = await openDetails({ retry_delay: 30 });
  await user.click(await screen.findByText("actions.edit"));
  const delay = await screen.findByRole("spinbutton", { name: /task-create.retry-delay/ });
  await user.click(screen.getByRole("combobox", { name: "task-create.retry-delay" }));
  await user.click(await screen.findByText("duration-input.units.minutes"));
  await user.clear(delay);
  await user.type(delay, "2");
  mockTranslate.mockImplementation((key, options) =>
    key === "policy-edit.conflict" || options?.ns === "common" ? i18n.t(key, options) : key
  );
  const write = jest.mocked(apiCoreStore.policiesApi.policyUpdate);
  jest
    .mocked(apiCoreStore.policiesApi.policyRetrieve)
    .mockResolvedValue({ ...task, retry_delay: 60 });
  const save = screen.getByRole("button", { name: "actions.save" });
  await user.click(save);
  expect(await screen.findByText(message, { exact: false })).toBeVisible();
  expect(write).not.toHaveBeenCalled();
  write.mockResolvedValueOnce({ ...task, retry_delay: 120 });
  await user.click(save);
  await waitFor(() => expect(write).toHaveBeenCalledTimes(1));
  expect(write.mock.calls[0][0].PolicySafeUpdateSchema).toEqual({ retry_delay: 120 });
});

it("rejects fractional seconds and patches only the converted minute delay", async () => {
  const { user, task } = await openEditor();
  const write = jest.mocked(apiCoreStore.policiesApi.policyUpdate);
  write.mockResolvedValueOnce({ ...task, retry_delay: 30 });
  const delay = screen.getByRole("spinbutton", { name: /task-create.retry-delay/ });
  const save = screen.getByRole("button", { name: "actions.save" });
  await user.clear(delay);
  await user.type(delay, "1,5");
  await user.tab();
  expect(delay).toHaveValue("1,5");
  expect(save).toBeDisabled();
  await user.click(screen.getByRole("combobox", { name: "task-create.retry-delay" }));
  await user.click(await screen.findByText("duration-input.units.minutes"));
  await user.clear(delay);
  await user.type(delay, "0.5");
  await user.click(save);
  await waitFor(() =>
    expect(write.mock.calls[0][0]).toEqual({
      pid: "P",
      PolicySafeUpdateSchema: { retry_delay: 30 },
    })
  );
  expect(write).toHaveBeenCalledTimes(1);
}, 15000);

it("shows both position and migration warnings before confirming a changed weight", async () => {
  const { user, task } = await openEditor();
  const row = { id: task.id, created: "a", modified: "a", weight: task.weight };
  const write = jest.mocked(apiCoreStore.policiesApi.policyUpdate);
  const fresh = {
    ...task,
    status: {
      type: "stopped",
      created: "b",
      modified: "b",
      data: { reason: "incompatible_dependencies" },
    },
  } as PolicyModel;
  jest.mocked(apiCoreStore.policiesApi.policyRetrieve).mockResolvedValue(fresh);
  jest
    .mocked(apiCoreStore.minionCollectionsApi.minionCollectionPoliciesList)
    .mockResolvedValue([row, { ...row, id: "Q" }]);
  write.mockResolvedValueOnce({ ...fresh, weight: 50 });
  const input = screen.getByRole("spinbutton", { name: /policy-placement.order/ });
  fireEvent.change(input, { target: { value: "50" } });
  const save = screen.getByRole("button", { name: "actions.save" });
  await user.click(save);
  expect(await screen.findByText("policy-edit.migrationChanged")).toBeVisible();
  expect(screen.getByText("policy-placement.changed")).toBeVisible();
  expect(write).not.toHaveBeenCalled();
  await user.click(save);
  await waitFor(() => expect(write).toHaveBeenCalledTimes(1));
  expect(write.mock.calls[0][0]).toEqual({ pid: "P", PolicySafeUpdateSchema: { weight: 50 } });
}, 15000);

it.each([true, false])(
  "automatically checks an unknown write on reopen (GET succeeds: %s)",
  async (success) => {
    const { field, user } = await openEditor();
    const read = jest.mocked(apiCoreStore.policiesApi.policyRetrieve);
    const list = jest.mocked(apiCoreStore.minionCollectionsApi.minionCollectionPoliciesList);
    const write = jest.mocked(apiCoreStore.policiesApi.policyUpdate);
    write.mockImplementationOnce(async () => {
      read.mockRejectedValueOnce(new TypeError("offline"));
      throw new TypeError("offline");
    });
    await user.type(field, "!");
    await user.click(screen.getByRole("button", { name: "actions.save" }));
    await screen.findByText("policy-edit.unknown");
    fireEvent.keyDown(screen.getByText("policy-edit.title"), { key: "Escape", keyCode: 27 });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    read.mockClear();
    list.mockClear();
    if (!success) read.mockRejectedValueOnce(new TypeError("offline"));
    await user.click(screen.getByText("policy.show-details"));
    await waitFor(() => expect(read).toHaveBeenCalledTimes(1));
    expect(list).toHaveBeenCalledTimes(1);
    if (!success) {
      await waitFor(() => expect(screen.getByText("policy-edit.unknown")).toBeVisible());
      expect(screen.queryByRole("button", { name: "actions.edit" })).not.toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "policy-edit.retry" }));
    } else {
      await user.click(await screen.findByRole("button", { name: "actions.edit" }));
    }
    expect(await screen.findByDisplayValue("original!")).toBeVisible();
    expect(screen.getByRole("button", { name: "actions.save" })).toBeEnabled();
    expect(read).toHaveBeenCalledTimes(success ? 1 : 2);
    expect(list).toHaveBeenCalledTimes(success ? 1 : 2);
    expect(write).toHaveBeenCalledTimes(1);
  },
  15000
);
