import { PolicyStatusCode, type PolicyForCollectionSchema } from "@saltbox/saltbox-core-api-client";
import { act, render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";

import { ExecutionKind } from "saltbox-core/shared/execution";
import { apiCoreStore } from "saltbox-core/store";
import { TasksFilterStore } from "saltbox-core/store/tasks-filter-store";
import { mockVirtualTableLayout } from "saltbox-core/test-utils/mock-virtual-table-layout";

import { MinionsTaskView } from "./minions-task-view";

const mockDisconnect = jest.fn();
const mockConnect = jest.fn(
  (
    _url: string,
    _token: () => string,
    _receive: (events: object[]) => void,
    _reconnect: () => void
  ) => mockDisconnect
);
jest.mock("saltbox-core/shared/execution/connect-execution-socket", () => ({
  connectExecutionSocket: (...args: Parameters<typeof mockConnect>) => mockConnect(...args),
}));
jest.mock("saltbox-core/store", () => ({
  get TasksStore() {
    return jest.requireActual("saltbox-core/store/tasks-store").TasksStore;
  },
  appStore: {},
  apiCoreStore: {
    env: { ws_server_url: "ws://localhost" },
    minionCollectionsApi: { minionCollectionPoliciesList: jest.fn() },
    policiesApi: {
      policiesList: jest.fn().mockResolvedValue({ data: [{ id: "selected" }], total: 180 }),
    },
    tasksApi: { tasksList: jest.fn().mockResolvedValue({ data: [], total: 0 }) },
  },
}));
jest.mock("saltbox-core/shared/hooks/useExecutionFilterSchema", () => ({
  useExecutionFilterSchema: () => [],
}));
jest.mock("saltbox-core/shared/components/task/table", () => {
  const { createSelectColumn } = jest.requireActual("@saltbox/saltbox-frontend-common");
  return {
    TASK_TABLE_DEFAULT_HIDDEN_COLUMN_IDS: [],
    useTaskTableColumns: () => [
      createSelectColumn("page"),
      { accessorKey: "id", header: "ID" },
      { accessorKey: "weight", header: "Weight", sortDescFirst: false },
    ],
  };
});
jest.mock("saltbox-core/features/task-bulk-actions", () => ({
  TaskBulkActionsDropdown: () => null,
}));
jest.mock("@saltbox/saltbox-frontend-common", () => ({
  ...jest.requireActual("@saltbox/saltbox-frontend-common"),
  SaltBoxQueryBuilderContainer: () => null,
}));
jest.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, args?: { templateName: string; taskId: string }) =>
      key === "task.page-title" ? args.templateName + " #" + args.taskId : key,
    i18n: { language: "ru" },
  }),
}));

mockVirtualTableLayout();
const list = jest.mocked(apiCoreStore.minionCollectionsApi.minionCollectionPoliciesList);
const table = jest.mocked(apiCoreStore.policiesApi.policiesList);
const tree = "minions.policies.view-tree";
const tableView = "minions.policies.view-table";
const empty = "minions.policies.collection-empty";
const search = "minions.policies.tree-search";
const row = { created: "", modified: "", weight: 100 };
const policies: PolicyForCollectionSchema[] = [
  { ...row, id: "P", task_template: { id: "T", name: "template", title: { ru: "Корень" } } },
  {
    ...row,
    id: "Q",
    description: "Политика без шаблона",
    status: { type: PolicyStatusCode.Created, created: "", modified: "", data: {} },
  },
  { ...row, id: "Z", parent_id: "P", condition: "only_success" },
  { ...row, id: "A", parent_id: "P", condition: "any" },
  { ...row, id: "B", parent_id: "Q", description: "Политика без шаблона", condition: "any" },
  { ...row, id: "C", parent_id: "Z", condition: "any" },
];

beforeEach(() => {
  list.mockReset();
});

function setup(executionKind: ExecutionKind = ExecutionKind.Policy) {
  const filterStore = new TasksFilterStore([]);
  filterStore.searchFilters = {
    combinator: "and",
    rules: [{ field: "fun", operator: "=", value: "test.ping" }],
  };
  const view = (slug: string) => (
    <MemoryRouter>
      <MinionsTaskView slug={slug} executionKind={executionKind} filterStore={filterStore} />
    </MemoryRouter>
  );
  const { rerender, unmount } = render(view("test"));
  return { user: userEvent.setup(), switchCollection: () => rerender(view("other")), unmount };
}

it("restores the filtered third page and sorting without restoring selection", async () => {
  list.mockResolvedValueOnce([]);
  const { user } = setup();
  expect(list).not.toHaveBeenCalled();
  await screen.findByText("selected");
  await user.click(screen.getByText("Weight"));
  await user.click(screen.getByText("3"));
  const rowCheckbox = () =>
    within(screen.getByRole("row", { name: /selected/ })).getByRole("checkbox");
  await user.click(rowCheckbox());
  expect(rowCheckbox()).toBeChecked();
  await user.click(screen.getByText(tree));
  expect(await screen.findByText(empty)).toBeVisible();
  expect(screen.queryByText("selected")).not.toBeInTheDocument();
  expect(list).toHaveBeenCalledWith({ slug: "test" });
  await user.click(screen.getByText(tableView));
  await screen.findByText("selected");
  expect(table).toHaveBeenLastCalledWith({
    TaskListBody: {
      query: { fun: "test.ping", "target_collection.slug": "test" },
      sort: { weight: 1 },
      skip: 100,
      limit: 50,
    },
  });
  expect(rowCheckbox()).not.toBeChecked();
});

it("shows a failed return to the table and retries the same filtered page", async () => {
  list.mockResolvedValueOnce([]);
  const { user } = setup();
  await screen.findByText("selected");
  await user.click(screen.getByText("3"));
  await user.click(screen.getByText(tree));
  await screen.findByText(empty);
  table.mockRejectedValueOnce(new Error("network"));
  await user.click(screen.getByText(tableView));
  expect(await screen.findByRole("alert")).toBeVisible();
  expect(screen.queryByText("selected")).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: /actions\.retry/ }));
  expect(await screen.findByText("selected")).toBeVisible();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(table).toHaveBeenLastCalledWith({
    TaskListBody: expect.objectContaining({
      query: { fun: "test.ping", "target_collection.slug": "test" },
      skip: 100,
      limit: 50,
    }),
  });
});

it("keeps the switcher focused when changing views with the keyboard", async () => {
  list.mockResolvedValueOnce(policies);
  const { user } = setup();
  await screen.findByText("selected");
  const option = (name: string) => screen.getByRole("radio", { name });
  act(() => option(tableView).focus());
  await user.keyboard("{ArrowRight}");
  await screen.findByText("№1");
  expect(option(tree)).toHaveFocus();
  await user.keyboard("{ArrowLeft}");
  await screen.findByText("selected");
  expect(option(tableView)).toHaveFocus();
});

it("disables refresh during a pending tree request while keeping the tree visible", async () => {
  let resolve: (rows: PolicyForCollectionSchema[]) => void;
  list.mockResolvedValueOnce(policies).mockReturnValueOnce(
    new Promise((done) => {
      resolve = done;
    })
  );
  const { user } = setup();
  await user.click(screen.getByText(tree));
  await screen.findByText("№1");
  const refresh = () => screen.getByRole("button", { name: "actions.refresh" });
  await user.click(refresh());
  expect(refresh()).toBeDisabled();
  expect(refresh()).toHaveAttribute("aria-busy", "true");
  expect(screen.getByText("№1")).toBeVisible();
  await user.click(refresh());
  expect(list).toHaveBeenCalledTimes(2);
  await act(async () => resolve(policies));
  expect(refresh()).toBeEnabled();
  expect(refresh()).toHaveAttribute("aria-busy", "false");
});

it("renders Core positions, equal weights and conditions across three levels with collection links", async () => {
  list.mockResolvedValueOnce(policies);
  const { user } = setup();
  await user.click(screen.getByText(tree));
  const root = await screen.findByRole("link", { name: /Корень/ });
  expect(root).toHaveAttribute("href", "/core/minions/test/policies/P");
  expect(screen.getAllByText(/^№/).map((node) => node.textContent)).toEqual([
    "№1",
    "№3",
    "№6",
    "№4",
    "№2",
    "№5",
  ]);
  expect(
    within(screen.getByRole("row", { name: /Корень/ })).queryByTitle(/condition-/)
  ).not.toBeInTheDocument();
  expect(screen.getByTitle("minions.policies.condition-only-success")).toBeVisible();
  expect(screen.getAllByTitle("minions.policies.condition-any")).toHaveLength(3);
  expect(screen.getByRole("link", { name: "Политика без шаблона #Q" })).toHaveAttribute(
    "href",
    "/core/minions/test/policies/Q"
  );
  expect(screen.getByText("task.created")).toBeVisible();
  expect(screen.getAllByText("100")).toHaveLength(6);
  expect(screen.getAllByRole("checkbox")).toHaveLength(policies.length + 1);
  await user.click(screen.getAllByRole("button", { name: "fast-table.collapse-row" })[0]);
  expect(screen.queryByText("№6")).not.toBeInTheDocument();
  expect(screen.getByText("№5")).toBeVisible();
  list.mockResolvedValueOnce([{ ...policies[0], weight: 60 }, ...policies.slice(1)]);
  await user.click(screen.getByRole("button", { name: "actions.refresh" }));
  expect(await screen.findByText("60")).toBeVisible();
  expect(screen.queryByText("№6")).not.toBeInTheDocument();
  expect(screen.getByText("№5")).toBeVisible();
});

it("finds a policy under collapsed ancestors locally and keeps its position and link", async () => {
  const nested = { ...policies[5], description: "Проверка [DNS]" };
  list.mockResolvedValueOnce([...policies.slice(0, 5), nested]);
  const { user } = setup();
  await user.click(screen.getByText(tree));
  await screen.findByText("№6");
  await user.click(screen.getAllByRole("button", { name: "fast-table.collapse-row" })[1]);
  await user.click(screen.getAllByRole("button", { name: "fast-table.collapse-row" })[0]);
  expect(screen.queryByText("№6")).not.toBeInTheDocument();

  const input = screen.getByRole("textbox", { name: search });
  await user.type(input, "  [[dns]  ");
  const match = await screen.findByRole("link", { name: "Проверка [DNS] #C" });
  expect(match).toHaveAttribute("href", "/core/minions/test/policies/C");
  expect(screen.getAllByRole("link")).toHaveLength(3);
  expect(screen.getByText("minions.policies.tree-matches 1")).toBeVisible();
  expect(screen.getByText("№1")).toBeVisible();
  expect(screen.getByText("№3")).toBeVisible();
  expect(screen.getByText("№6")).toBeVisible();
  await user.clear(input);
  expect(await screen.findAllByRole("link")).toHaveLength(6);
  expect(list).toHaveBeenCalledTimes(1);
});

it("includes descendants of a matching localized title and clears the query on collection change", async () => {
  list.mockResolvedValueOnce(policies).mockResolvedValueOnce([policies[1]]);
  const { user, switchCollection } = setup();
  await user.click(screen.getByText(tree));
  await screen.findByText("№1");
  await user.type(screen.getByRole("textbox", { name: search }), "корЕНЬ");
  expect(await screen.findByText("minions.policies.tree-matches 1")).toBeVisible();
  expect(screen.getAllByRole("link").map((link) => link.textContent)).toEqual([
    "Корень #P",
    "Z",
    "C",
    "A",
  ]);
  switchCollection();
  expect(await screen.findByRole("link", { name: "Политика без шаблона #Q" })).toBeVisible();
  expect(screen.getByRole("textbox", { name: search })).toHaveValue("");
});

it("reapplies the local ID search to refreshed rows and distinguishes no matches from no policies", async () => {
  list
    .mockResolvedValueOnce(policies)
    .mockResolvedValueOnce([
      ...policies,
      { ...row, id: "new-id", parent_id: "Q", condition: "any", description: "Проверка" },
    ]);
  const { user } = setup();
  await user.click(screen.getByText(tree));
  await screen.findByText("№1");
  const input = screen.getByRole("textbox", { name: search });
  await user.type(input, "NEW-ID");
  expect(await screen.findByText("collection.search-no-results")).toBeVisible();
  expect(screen.queryByText(empty)).not.toBeInTheDocument();
  expect(list).toHaveBeenCalledTimes(1);

  await user.click(screen.getByRole("button", { name: "actions.refresh" }));
  expect(await screen.findByRole("link", { name: "Проверка #new-id" })).toBeVisible();
  expect(input).toHaveValue("NEW-ID");
  expect(list).toHaveBeenCalledTimes(2);
});

it("does not replace another collection with a late response", async () => {
  let resolve: (rows: PolicyForCollectionSchema[]) => void;
  list
    .mockReturnValueOnce(
      new Promise((done) => {
        resolve = done;
      })
    )
    .mockResolvedValueOnce([]);
  const { user, switchCollection } = setup();
  await user.click(screen.getByText(tree));
  switchCollection();
  expect(await screen.findByText(empty)).toBeVisible();
  await act(async () => resolve(policies));
  expect(screen.getByText(empty)).toBeVisible();
  expect(list).toHaveBeenLastCalledWith({ slug: "other" });
});

it("shows a failed initial request separately from an empty collection", async () => {
  list.mockRejectedValueOnce(new Error("network")).mockResolvedValueOnce([]);
  const { user } = setup();
  await user.click(screen.getByText(tree));
  expect(await screen.findByRole("alert")).toBeVisible();
  expect(screen.queryByText(empty)).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "actions.refresh" }));
  expect(await screen.findByText(empty)).toBeVisible();
});

it("refreshes only for matching policies and reconnects, coalescing changes during a request", async () => {
  let resolve: (rows: PolicyForCollectionSchema[]) => void;
  list
    .mockResolvedValueOnce(policies)
    .mockReturnValueOnce(
      new Promise((done) => {
        resolve = done;
      })
    )
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce(policies);
  const { user, unmount } = setup();
  await user.click(screen.getByText(tree));
  await screen.findByText("№1");
  const [, , receive, reconnect] = mockConnect.mock.calls.at(-1);
  const event = (slug: string, message_tag = "policy") => ({
    message_tag,
    payload: { id: "P", target_collection: { slug } },
  });
  act(() => receive([event("other"), event("test", "task")]));
  expect(list).toHaveBeenCalledTimes(1);
  act(() => receive([event("test")]));
  act(() => receive([event("test"), event("test")]));
  expect(list).toHaveBeenCalledTimes(2);
  await act(async () => resolve(policies));
  expect(await screen.findByText(empty)).toBeVisible();
  expect(list).toHaveBeenCalledTimes(3);
  act(() => reconnect());
  await waitFor(() => expect(screen.getByText("№1")).toBeVisible());
  unmount();
  expect(mockDisconnect).toHaveBeenCalledTimes(2);
});

it("cancels the queued reload when leaving a tree during the manual refresh", async () => {
  let resolve: (rows: PolicyForCollectionSchema[]) => void;
  list.mockResolvedValueOnce(policies).mockReturnValueOnce(
    new Promise((done) => {
      resolve = done;
    })
  );
  const { user } = setup();
  await user.click(screen.getByText(tree));
  await screen.findByText("№1");
  const [, , receive] = mockConnect.mock.calls.at(-1);
  act(() => receive([{ message_tag: "policy", payload: { id: "unknown" } }]));
  expect(list).toHaveBeenCalledTimes(1);
  await user.click(screen.getByRole("button", { name: "actions.refresh" }));
  act(() => receive([{ message_tag: "policy", payload: { id: "P" } }]));
  await user.click(screen.getByText(tableView));
  await act(async () => resolve([]));
  expect(list).toHaveBeenCalledTimes(2);
  expect(await screen.findByText("selected")).toBeVisible();
});

it("keeps the task tab table-only", async () => {
  setup(ExecutionKind.Task);
  expect(screen.queryByText(tree)).not.toBeInTheDocument();
  expect(await screen.findByText("ID")).toBeVisible();
});
