import { ResponseError } from "@saltbox/saltbox-core-api-client";
import { notify } from "@saltbox/saltbox-frontend-common";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { ExecutionKind } from "saltbox-core/shared/execution";
import { apiCoreStore } from "saltbox-core/store";
import { mockVirtualTableLayout } from "saltbox-core/test-utils/mock-virtual-table-layout";

import { TaskModal } from "./task-modal";

jest.mock("saltbox-core/shared/utils/template-params-schema", () => ({
  getTemplateParamsSchema: () => ({ isFieldless: true }),
}));
jest.mock("saltbox-core/store", () => ({
  apiCoreStore: {
    minionCollectionsApi: { minionCollectionPoliciesList: jest.fn() },
    tasksApi: {
      taskTargetingMasters: jest.fn().mockResolvedValue([]),
      taskCreate: jest.fn().mockResolvedValue({ id: "T" }),
    },
    policiesApi: {
      policyTargetingMasters: jest.fn().mockResolvedValue([]),
      policyCreate: jest.fn().mockResolvedValue({ id: "N" }),
    },
  },
}));
jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "ru" } }),
}));
jest.mock("saltbox-core/shared/utils/template-schema-validation", () => ({
  getTemplateSchemaError: () => null,
}));
jest.mock("saltbox-core/features/masters", () => ({ MasterStatusBadge: () => null }));
jest.mock("saltbox-core/shared/components/collection-applied-filter-popover", () => ({
  CollectionAppliedFilterPopover: () => null,
}));
jest.mock("./task-data-form", () => {
  const { useImperativeHandle } = jest.requireActual("react");
  return {
    TaskDataForm: ({ ref }) => {
      useImperativeHandle(ref, () => ({ validate: () => true, getData: () => ({}) }));
      return null;
    },
  };
});

const list = jest.mocked(apiCoreStore.minionCollectionsApi.minionCollectionPoliciesList);
const create = jest.mocked(apiCoreStore.policiesApi.policyCreate);
const parent = { id: "P", created: "", modified: "", description: "Parent", weight: 100 };
const child = { ...parent, id: "C", description: "Child", parent_id: "P" };
const created = { ...child, id: "N", weight: 0 };

mockVirtualTableLayout();

beforeEach(() => {
  HTMLElement.prototype.scroll = jest.fn();
  const getStyle = window.getComputedStyle.bind(window);
  jest.spyOn(window, "getComputedStyle").mockImplementation((element) => getStyle(element));
  jest.spyOn(notify, "success").mockImplementation(() => undefined);
  jest.spyOn(notify, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
});

async function openForm(executionKind: ExecutionKind = ExecutionKind.Policy) {
  const onCreated = jest.fn();
  render(
    <TaskModal
      selection={{ kind: "custom-function", fun: "test.ping" }}
      context={{ executionKind, slug: "K" }}
      onReturnedToPicker={jest.fn()}
      onFlowDismissed={jest.fn()}
      onReturnToTemplatePicker={jest.fn()}
      onTaskCreated={onCreated}
    />
  );
  const next = await screen.findByRole("button", { name: "task-create.next-to-overview" });
  await waitFor(() => expect(next).toBeEnabled());
  return { onCreated, next };
}

async function confirm(next: HTMLElement, buttonLabel = "policy-create.create-button") {
  fireEvent.click(next);
  const submit = await screen.findByRole("button", { name: buttonLabel });
  await waitFor(() => expect(submit).toBeEnabled());
  fireEvent.click(submit);
  fireEvent.click(await screen.findByText("actions.yes"));
  await waitFor(() => expect(screen.queryByText("actions.yes")).not.toBeInTheDocument());
}

async function selectParent() {
  const user = userEvent.setup();
  await user.click(screen.getByRole("combobox", { name: "policy-placement.parent" }));
  await user.click(await screen.findByTitle("Parent · P"));
  expect(await screen.findByText("policy-placement.any")).toBeInTheDocument();
}

it("keeps collection numbers when searching the parent tree and allows clearing the parent", async () => {
  list.mockResolvedValueOnce([parent, { ...parent, id: "Q" }, { ...child, description: "Child" }]);
  await openForm();
  const user = userEvent.setup();
  const input = screen.getByRole("combobox", { name: "policy-placement.parent" });
  await user.click(input);
  await user.type(input, "№3");
  expect(await screen.findByTitle("Parent · P")).toBeVisible();
  expect(screen.queryByTitle("Parent · Q")).not.toBeInTheDocument();
  await user.click(await screen.findByTitle("Child · C"));
  expect(await screen.findByText("policy-placement.any")).toBeVisible();
  expect(screen.getByRole("row", { current: true })).toHaveTextContent("№4");
  await user.click(input);
  await user.click(await screen.findByText("policy-placement.root"));
  expect(
    screen.queryByRole("combobox", { name: "execution.filter-fields.condition" })
  ).not.toBeInTheDocument();
  expect(screen.getByRole("row", { current: true })).toHaveTextContent("№3");
}, 15000);

it("keeps an explicit condition when reselecting or replacing the parent", async () => {
  const other = { ...parent, id: "Q" };
  list.mockResolvedValue([parent, other]);
  const { next } = await openForm();
  const user = userEvent.setup();
  await selectParent();
  await user.click(screen.getByRole("combobox", { name: "execution.filter-fields.condition" }));
  await user.click(await screen.findByText("policy-placement.success"));
  const input = screen.getByRole("combobox", { name: "policy-placement.parent" });
  await user.click(input);
  const tree = within(await screen.findByRole("tree"));
  await user.click(tree.getByTitle("Parent · P"));
  expect(screen.getByRole("row", { current: true })).toContainElement(
    screen.getByTitle("minions.policies.condition-only-success")
  );
  await user.click(input);
  await user.click(await screen.findByTitle("Parent · Q"));
  await confirm(next);
  await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
  expect(create.mock.calls[0][0].PolicyCreateRequestSchema).toMatchObject({
    parent_id: "Q",
    condition: "only_success",
  });
}, 15000);

it("retains the draft when the group changes and rechecks before writing exactly once", async () => {
  list
    .mockResolvedValueOnce([parent])
    .mockResolvedValueOnce([parent, child])
    .mockResolvedValueOnce([parent, child])
    .mockResolvedValueOnce([parent, created, child]);
  const { next, onCreated } = await openForm();
  await selectParent();
  const description = screen.getByRole("textbox", { name: "execution.filter-fields.description" });
  const weight = screen.getByRole("spinbutton", { name: /policy-placement.order/ });
  const current = () => screen.getByRole("row", { current: true });
  expect(current()).toHaveTextContent("test.ping");
  fireEvent.change(description, { target: { value: "Install" } });
  expect(current()).toHaveTextContent("Install");
  fireEvent.change(description, { target: { value: "  " } });
  expect(current()).toHaveTextContent("test.ping");
  fireEvent.change(description, { target: { value: "Install" } });
  fireEvent.change(weight, { target: { value: "0" } });
  expect(list).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("switch"));
  await confirm(next);
  expect(await screen.findByText("policy-placement.changed")).toBeVisible();
  expect(create).not.toHaveBeenCalled();
  expect(description).toHaveValue("Install");
  expect(weight).toHaveValue("0");
  await confirm(next);
  await waitFor(() => expect(onCreated).toHaveBeenCalledWith("N"));
  expect(screen.queryByText("policy-placement.open")).not.toBeInTheDocument();
  expect(onCreated).toHaveBeenCalledTimes(1);
  expect(list).toHaveBeenCalledTimes(4);
  expect(create).toHaveBeenCalledTimes(1);
  expect(create).toHaveBeenCalledWith({
    PolicyCreateRequestSchema: expect.objectContaining({
      targeting: { collection_slug: "K" },
      weight: 0,
      parent_id: "P",
      condition: "any",
      description: "Install",
    }),
  });
}, 15000);

it.each([
  { weight: "375", siblingWeight: 350, changed: true, position: "№3" },
  { weight: "0", siblingWeight: 150, changed: false, position: "№2" },
])(
  "compares the current weight $weight on read retry without writing",
  async ({ weight, siblingWeight, changed, position }) => {
    const rows = [parent, { ...child, weight: 400 }];
    list
      .mockResolvedValueOnce(rows)
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce([parent, { ...child, weight: siblingWeight }]);
    const { next } = await openForm();
    await selectParent();
    const input = screen.getByRole("spinbutton", { name: /policy-placement.order/ });
    fireEvent.change(input, { target: { value: "200" } });
    await confirm(next);
    const retry = await screen.findByRole("button", { name: "actions.retry" });
    expect(next).toBeDisabled();
    fireEvent.change(input, { target: { value: weight } });
    fireEvent.click(retry);
    await waitFor(() => expect(next).toBeEnabled());
    expect(screen.getByRole("row", { current: true })).toHaveTextContent(position);
    expect(!!screen.queryByText("policy-placement.changed")).toBe(changed);
    expect(list).toHaveBeenCalledTimes(3);
    expect(create).not.toHaveBeenCalled();
  },
  15000
);

it("prevents creation with a missing parent until a replacement is chosen", async () => {
  list.mockResolvedValueOnce([parent]).mockResolvedValueOnce([]);
  const { next } = await openForm();
  await selectParent();
  await confirm(next);
  expect(await screen.findByText("policy-placement.removed")).toBeVisible();
  expect(screen.queryByText("policy-placement.changed")).not.toBeInTheDocument();
  fireEvent.click(next);
  await waitFor(() => expect(notify.error).toHaveBeenCalled());
  expect(create).not.toHaveBeenCalled();
});

it("previews and saves the default weight after clearing an explicit value", async () => {
  const equal = { ...child, weight: 1000 };
  const saved = { ...created, weight: 1000 };
  list
    .mockResolvedValueOnce([parent, equal])
    .mockResolvedValueOnce([parent, equal])
    .mockResolvedValueOnce([parent, equal, saved]);
  const { next, onCreated } = await openForm();
  const weight = screen.getByRole("spinbutton", { name: /policy-placement.order/ });
  expect(weight).toHaveValue("1000");
  await selectParent();
  fireEvent.change(weight, { target: { value: "0" } });
  expect(screen.getByRole("row", { current: true })).toHaveTextContent("№2");
  await userEvent.setup().clear(weight);
  fireEvent.blur(weight);
  expect(weight).toHaveValue("");
  expect(weight).toHaveAttribute("placeholder", "1000");
  const draft = screen.getByRole("row", { current: true });
  expect(draft).toHaveTextContent("№3");
  expect(draft).toHaveTextContent("1000");
  await confirm(next);
  await waitFor(() => expect(onCreated).toHaveBeenCalledWith("N"));
  expect(create.mock.calls[0][0].PolicyCreateRequestSchema.weight).toBe(1000);
});

it("keeps fractional input invalid on blur and Enter and steps through zero", async () => {
  list.mockResolvedValue([]);
  const { next } = await openForm();
  const user = userEvent.setup();
  const weight = screen.getByRole("spinbutton", { name: /policy-placement.order/ });
  for (const value of ["1.5", "-1,5", "9007199254740991.1", "1e-150"]) {
    fireEvent.change(weight, { target: { value } });
    fireEvent.keyDown(weight, { key: "Enter" });
    fireEvent.blur(weight);
    expect(await screen.findByText("policy-placement.invalid-weight")).toBeVisible();
    expect(weight).toHaveValue(value);
    expect(
      screen.queryByRole("table", { name: "policy-placement.position" })
    ).not.toBeInTheDocument();
  }
  await user.click(next);
  expect(
    screen.queryByRole("button", { name: "policy-create.create-button" })
  ).not.toBeInTheDocument();
  expect(create).not.toHaveBeenCalled();

  await user.clear(weight);
  await user.type(weight, "-1");
  expect(weight).toHaveValue("-1");
  await user.keyboard("{ArrowUp}");
  expect(weight).toHaveValue("0");
  await user.keyboard("{ArrowDown}");
  expect(weight).toHaveValue("-1");
  expect(await screen.findByRole("table", { name: "policy-placement.position" })).toBeVisible();
});

it("blocks an unsafe weight and binds validation errors from a rejected POST", async () => {
  list.mockResolvedValue([]);
  create.mockRejectedValueOnce(
    new ResponseError({
      status: 422,
      clone: () => ({
        text: async () =>
          JSON.stringify({
            detail: [
              { loc: ["body", "weight"], msg: "Bad weight" },
              { loc: ["body"], msg: "Invalid pair" },
            ],
          }),
      }),
    } as Response)
  );
  const { next } = await openForm();
  const weight = screen.getByRole("spinbutton", { name: /policy-placement.order/ });
  fireEvent.change(weight, { target: { value: "9007199254740992" } });
  expect(await screen.findByText("policy-placement.weight-out-of-range")).toBeVisible();
  expect(create).not.toHaveBeenCalled();
  fireEvent.change(weight, { target: { value: "-1" } });
  const scroll = jest.spyOn(Element.prototype, "scrollTop", "set");
  weight.addEventListener("focus", () => scroll.mockClear(), { once: true });
  await confirm(next);
  expect(create.mock.calls[0][0].PolicyCreateRequestSchema.weight).toBe(-1);
  expect(await screen.findByText("Bad weight")).toBeVisible();
  expect(screen.getByText(/Invalid pair/)).toBeInTheDocument();
  expect(weight).toHaveValue("-1");
  await waitFor(() => expect(weight).toHaveFocus());
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  expect(scroll).not.toHaveBeenCalledWith(0);
  expect(list).toHaveBeenCalledTimes(3);
});

it("validates the job TTL in seconds when the duration unit changes", async () => {
  list.mockResolvedValue([]);
  const { next } = await openForm();
  const user = userEvent.setup();
  const ttl = screen.getByRole("spinbutton", { name: /^task-create\.ttl( |$)/ });
  fireEvent.change(ttl, { target: { value: "169" } });
  await user.click(screen.getAllByText("duration-input.units.seconds")[1]);
  await user.click(await screen.findByText("duration-input.units.hours"));
  expect(await screen.findByText("task-create.ttl-error-max")).toBeVisible();
  fireEvent.click(next);
  await waitFor(() => expect(notify.error).toHaveBeenCalled());
  expect(screen.queryByText("policy-create.create-button")).not.toBeInTheDocument();
  expect(ttl).toHaveValue("169");
  fireEvent.change(ttl, { target: { value: "168" } });
  await confirm(next);
  expect(create.mock.calls[0][0].PolicyCreateRequestSchema.ttl_jobs).toBe(604800);
}, 15000);

it("requires a retry delay and preserves zero durations for ordinary tasks", async () => {
  const { next, onCreated } = await openForm(ExecutionKind.Task);
  const delay = screen.getByRole("spinbutton", { name: /task-create.retry-delay/ });
  const jobs = screen.getByRole("spinbutton", { name: /^task-create\.ttl( |$)/ });
  const task = screen.getByRole("spinbutton", { name: /task-create.ttl-task/ });
  expect(delay).toHaveValue("10");
  fireEvent.change(delay, { target: { value: "" } });
  fireEvent.click(next);
  expect(await screen.findByText("task-create.retry-delay-error-required")).toBeVisible();
  fireEvent.change(delay, { target: { value: "0" } });
  fireEvent.change(jobs, { target: { value: "0" } });
  fireEvent.change(task, { target: { value: "120" } });
  fireEvent.change(task, { target: { value: "" } });
  await confirm(next, "task-create.create-button");
  await waitFor(() => expect(onCreated).toHaveBeenCalledWith("T"));
  expect(apiCoreStore.tasksApi.taskCreate).toHaveBeenCalledWith({
    TaskCreateRequestSchema: expect.objectContaining({
      retry_delay: 0,
      ttl_jobs: 0,
      ttl_task: undefined,
    }),
  });
  expect(list).not.toHaveBeenCalled();
  expect(create).not.toHaveBeenCalled();
}, 15000);

it("shows duration errors at the inputs, focuses the first error and preserves the values", async () => {
  list.mockResolvedValue([]);
  create.mockRejectedValueOnce(
    new ResponseError({
      status: 422,
      clone: () => ({
        text: async () =>
          JSON.stringify({
            detail: [
              { loc: ["body", "retry_delay"], msg: "Bad delay" },
              { loc: ["body", "ttl_jobs"], msg: "Bad job TTL" },
              { loc: ["body", "ttl_task"], msg: "Bad task TTL" },
            ],
          }),
      }),
    } as Response)
  );
  const { next } = await openForm();
  const delay = screen.getByRole("spinbutton", { name: /task-create.retry-delay/ });
  const jobs = screen.getByRole("spinbutton", { name: /^task-create\.ttl( |$)/ });
  const task = screen.getByRole("spinbutton", { name: /policy-create.ttl-task/ });
  fireEvent.change(delay, { target: { value: "0" } });
  fireEvent.change(jobs, { target: { value: "60" } });
  fireEvent.change(task, { target: { value: "120" } });
  fireEvent.click(screen.getByRole("switch"));
  await confirm(next);
  await waitFor(() => expect(delay).toHaveFocus());
  await waitFor(() => {
    expect(delay).toHaveAccessibleDescription("Bad delay");
    expect(jobs).toHaveAccessibleDescription("Bad job TTL");
    expect(task).toHaveAccessibleDescription("Bad task TTL");
  });
  expect(delay).toHaveValue("0");
  expect(jobs).toHaveValue("60");
  expect(task).toHaveValue("120");
  fireEvent.change(jobs, { target: { value: "30" } });
  await waitFor(() => expect(jobs).not.toHaveAttribute("aria-invalid", "true"));
  expect(task).toHaveAccessibleDescription("Bad task TTL");
  fireEvent.change(task, { target: { value: "180" } });
  await waitFor(() => expect(task).not.toHaveAttribute("aria-invalid", "true"));
  expect(create).toHaveBeenCalledTimes(1);
}, 15000);

it("retries only the final read after a successful root creation", async () => {
  list
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce([])
    .mockRejectedValueOnce(new TypeError("Failed to fetch"))
    .mockResolvedValueOnce([{ ...parent, id: "N", weight: 1000 }]);
  const { next, onCreated } = await openForm();
  expect(
    screen.queryByRole("combobox", { name: "execution.filter-fields.condition" })
  ).not.toBeInTheDocument();
  await confirm(next);
  expect(await screen.findByText("policy-placement.unverified")).toBeVisible();
  fireEvent.click(screen.getByText("actions.retry"));
  await waitFor(() =>
    expect(screen.queryByText("policy-placement.unverified")).not.toBeInTheDocument()
  );
  expect(list).toHaveBeenCalledTimes(4);
  expect(create).toHaveBeenCalledTimes(1);
  const body = create.mock.calls[0][0].PolicyCreateRequestSchema;
  expect(body.weight).toBe(1000);
  expect(body).not.toHaveProperty("condition");
  expect(body).not.toHaveProperty("parent_id");
  fireEvent.click(screen.getByText("policy-placement.open"));
  await waitFor(() => expect(onCreated).toHaveBeenCalledWith("N"));
});

it("keeps the result open when the saved position differs from the preview", async () => {
  list
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce([parent, { ...parent, id: "N", weight: 1000 }]);
  const { next, onCreated } = await openForm();
  await confirm(next);
  expect(await screen.findByText("policy-placement.actual-order")).toBeVisible();
  expect(onCreated).not.toHaveBeenCalled();
  expect(screen.getByRole("row", { current: true })).toHaveTextContent("№2");
  fireEvent.click(screen.getByText("policy-placement.open"));
  await waitFor(() => expect(onCreated).toHaveBeenCalledWith("N"));
  expect(create).toHaveBeenCalledTimes(1);
});
