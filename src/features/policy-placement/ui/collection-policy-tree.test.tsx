import { PolicyStatusCode, type PolicyForCollectionSchema } from "@saltbox/saltbox-core-api-client";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";

import { apiCoreStore } from "saltbox-core/store";
import { mockVirtualTableLayout } from "saltbox-core/test-utils/mock-virtual-table-layout";

import { CollectionPolicyTree } from "./collection-policy-tree";

jest.mock("saltbox-core/shared/execution/connect-execution-socket", () => ({
  connectExecutionSocket: () => jest.fn(),
}));
jest.mock("saltbox-core/store", () => ({
  apiCoreStore: {
    minionCollectionsApi: { minionCollectionPoliciesList: jest.fn() },
    policiesApi: { policiesBulkStop: jest.fn(), policyRetrieve: jest.fn() },
  },
}));
jest.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, args?: { count?: number }) =>
      args?.count == null ? key : key + " " + args.count,
    i18n: { language: "ru" },
  }),
}));
jest.mock("@saltbox/saltbox-frontend-common", () => ({
  ...jest.requireActual("@saltbox/saltbox-frontend-common"),
  notify: { success: jest.fn(), warning: jest.fn(), error: jest.fn() },
}));

mockVirtualTableLayout();
const list = jest.mocked(apiCoreStore.minionCollectionsApi.minionCollectionPoliciesList);
const stop = jest.mocked(apiCoreStore.policiesApi.policiesBulkStop);
const status = (type: PolicyStatusCode) => ({ type, created: "", modified: "" });
const base = { created: "", modified: "", status: status(PolicyStatusCode.Running) };
const policies: PolicyForCollectionSchema[] = [
  { ...base, id: "root" },
  { ...base, id: "other" },
  {
    ...base,
    id: "match",
    parent_id: "root",
    condition: "any",
    status: status(PolicyStatusCode.WaitMinions),
  },
  {
    ...base,
    id: "sibling",
    parent_id: "root",
    condition: "any",
    status: status(PolicyStatusCode.Created),
  },
  { ...base, id: "child", parent_id: "match", condition: "any" },
];

const checkbox = (id: string) =>
  within(screen.getByRole("row", { name: new RegExp(id) })).getByRole("checkbox");
const all = () => screen.getByRole("checkbox", { name: /minions.policies.tree-select-/ });
const actions = () => screen.getByRole("button", { name: /action-dropdown-button.actions/ });
const search = () => screen.getByRole("textbox", { name: "minions.policies.tree-search" });

async function setup() {
  const user = userEvent.setup();
  list.mockResolvedValueOnce(policies);
  render(
    <MemoryRouter>
      <CollectionPolicyTree slug="test" toolbar={null} />
    </MemoryRouter>
  );
  await screen.findByText("root");
  return user;
}

beforeEach(() => {
  list.mockReset();
  stop.mockReset();
  const getStyle = window.getComputedStyle.bind(window);
  jest.spyOn(window, "getComputedStyle").mockImplementation((element) => getStyle(element));
});

afterEach(() => jest.restoreAllMocks());

it("reveals new search paths on refresh without reopening a manually collapsed branch", async () => {
  const user = await setup();
  await user.type(search(), "match");
  await waitFor(() => expect(checkbox("root")).toBeDisabled());
  await user.click(screen.getAllByRole("button", { name: "fast-table.collapse-row" })[0]);
  expect(screen.queryByText("match")).not.toBeInTheDocument();

  list.mockResolvedValueOnce([
    ...policies,
    { ...base, id: "middle", parent_id: "other", condition: "any" },
    { ...base, id: "new-match", parent_id: "middle", condition: "any" },
  ]);
  await user.click(screen.getByRole("button", { name: "actions.refresh" }));
  expect(await screen.findByText("new-match")).toBeVisible();
  expect(checkbox("other")).toBeDisabled();
  expect(checkbox("middle")).toBeDisabled();
  expect(screen.queryByText("match")).not.toBeInTheDocument();
  expect(checkbox("new-match")).not.toBeChecked();
});

it("reveals the next match after a refresh with no results", async () => {
  const user = await setup();
  await user.type(search(), "child");
  await waitFor(() => expect(checkbox("root")).toBeDisabled());
  await user.click(screen.getAllByRole("button", { name: "fast-table.collapse-row" })[0]);
  list.mockResolvedValueOnce(policies.slice(0, 2));
  await user.click(screen.getByRole("button", { name: "actions.refresh" }));
  expect(await screen.findByText("collection.search-no-results")).toBeVisible();
  expect(all()).toBeDisabled();

  list.mockResolvedValueOnce([...policies.slice(0, 2), { ...policies[4], parent_id: "other" }]);
  await user.click(screen.getByRole("button", { name: "actions.refresh" }));
  expect(await screen.findByText("child")).toBeVisible();
  expect(checkbox("other")).toBeDisabled();
  expect(all()).not.toBeChecked();
});

it("names the selection scope and each policy, including partial and context rows", async () => {
  const user = await setup();
  expect(all()).toHaveAccessibleName("minions.policies.tree-select-all");
  expect(checkbox("root")).toHaveAccessibleName(/root/);
  expect(checkbox("child")).toHaveAccessibleName("child");
  await user.click(checkbox("child"));
  expect(checkbox("match")).toHaveAccessibleName(/match/);
  await user.type(search(), "match");
  await waitFor(() => expect(checkbox("root")).toBeDisabled());
  expect(checkbox("root")).toHaveAccessibleName(/root/);
  expect(all()).toHaveAccessibleName("minions.policies.tree-select-results");
  await user.click(all());
  expect(all()).toHaveFocus();
  await user.keyboard(" ");
  expect(actions()).toBeDisabled();
  await user.clear(search());
  await user.type(search(), "other");
  await waitFor(() => expect(screen.queryByText("root")).not.toBeInTheDocument());
  expect(all()).toHaveAccessibleName("minions.policies.tree-select-results");
});

it("selects collapsed descendants, skips unavailable statuses and keeps selection on cancel", async () => {
  const user = await setup();
  expect(actions()).toBeDisabled();
  await user.click(screen.getAllByRole("button", { name: "fast-table.collapse-row" })[1]);
  await user.click(screen.getByRole("button", { name: "fast-table.collapse-row" }));
  await user.click(checkbox("root"));
  expect(checkbox("other")).not.toBeChecked();
  const summary = screen.getByRole("status");
  expect(summary).toHaveTextContent("selected-items-counter.selected");
  expect(within(summary).getByTitle("4")).toBeVisible();
  expect(summary).not.toHaveTextContent("selected-items-counter.selected-on-page");
  await user.click(actions());
  await user.click(await screen.findByText("actions.stop"));
  const dialog = within(await screen.findByRole("dialog"));
  await waitFor(() => expect(dialog.getByText("tasks-bulk.skipped-description 1")).toBeVisible());
  expect(dialog.getByText("tasks-bulk.stop-confirm-description 3")).toBeVisible();
  await user.click(dialog.getByText("actions.cancel"));
  expect(stop).not.toHaveBeenCalled();
  expect(checkbox("root")).toBeChecked();
  await user.click(checkbox("root"));
  expect(actions()).toBeDisabled();
});

it("shows partial selection up to the collapsed root and toggles only that branch", async () => {
  const user = await setup();
  await user.click(all());
  await user.click(checkbox("child"));
  expect(checkbox("child")).not.toBeChecked();
  expect(checkbox("match")).toBePartiallyChecked();
  expect(checkbox("root")).toBePartiallyChecked();
  expect(checkbox("root")).toHaveAccessibleName(/root.*minions.policies.tree-partial-included/);
  expect(checkbox("sibling")).toBeChecked();
  expect(within(screen.getByRole("status")).getByTitle("4")).toBeVisible();

  await user.click(screen.getAllByRole("button", { name: "fast-table.collapse-row" })[0]);
  expect(checkbox("root")).toBePartiallyChecked();
  await user.click(checkbox("root"));
  expect(checkbox("root")).toBeChecked();
  expect(checkbox("root")).not.toBePartiallyChecked();
  expect(all()).toBeChecked();
  await user.click(checkbox("root"));
  expect(checkbox("root")).not.toBeChecked();
  expect(checkbox("root")).not.toBePartiallyChecked();
  expect(checkbox("other")).toBeChecked();
  expect(within(screen.getByRole("status")).getByTitle("1")).toBeVisible();
});

it("completes a partially selected branch with Ctrl + click even when the parent itself is selected", async () => {
  const user = await setup();
  await user.click(checkbox("match"));
  await user.click(checkbox("child"));
  expect(checkbox("match")).toBePartiallyChecked();
  expect(all()).toBePartiallyChecked();
  await user.keyboard("{Control>}");
  await user.click(screen.getByText("№3"));
  await user.keyboard("{/Control}");
  expect(checkbox("match")).toBeChecked();
  expect(checkbox("child")).toBeChecked();
  expect(checkbox("root")).toBePartiallyChecked();
  expect(within(screen.getByRole("status")).getByTitle("2")).toBeVisible();
});

it("does not include partially marked ancestors when stopping a selected leaf", async () => {
  const user = await setup();
  await user.click(checkbox("child"));
  expect(checkbox("match")).toBePartiallyChecked();
  expect(checkbox("root")).toBePartiallyChecked();
  expect(checkbox("root")).toHaveAccessibleName(/root.*minions.policies.tree-partial-excluded/);
  expect(within(screen.getByRole("status")).getByTitle("1")).toBeVisible();
  list.mockResolvedValueOnce(policies);
  stop.mockResolvedValueOnce([{ policy_id: "child", status: "stopping" }]);
  await user.click(actions());
  await user.click(await screen.findByText("actions.stop"));
  await user.click(within(await screen.findByRole("dialog")).getByText("actions.stop"));
  await waitFor(() =>
    expect(stop).toHaveBeenCalledWith({
      PolicyBulkStopBody: { policy_ids: ["child"] },
    })
  );
  expect(checkbox("root")).not.toBePartiallyChecked();
});

it("preserves the selected parent ID when a descendant is unchecked and other rows change", async () => {
  const user = await setup();
  await user.click(checkbox("match"));
  await user.click(checkbox("child"));
  await user.click(checkbox("other"));
  list.mockResolvedValueOnce(policies);
  await user.click(screen.getByRole("button", { name: "actions.refresh" }));
  expect(checkbox("match")).toBePartiallyChecked();
  expect(within(screen.getByRole("status")).getByTitle("2")).toBeVisible();
  list.mockResolvedValueOnce(policies);
  stop.mockResolvedValueOnce([
    { policy_id: "match", status: "stopping" },
    { policy_id: "other", status: "stopping" },
  ]);
  await user.click(actions());
  await user.click(await screen.findByText("actions.stop"));
  await user.click(within(await screen.findByRole("dialog")).getByText("actions.stop"));
  await waitFor(() =>
    expect(stop).toHaveBeenCalledWith({
      PolicyBulkStopBody: { policy_ids: ["match", "other"] },
    })
  );
});

it("limits select all and stopping to matches and descendants, then refreshes with the same query", async () => {
  const user = await setup();
  await user.click(all());
  expect(screen.getAllByRole("checkbox", { checked: true })).toHaveLength(6);
  await user.type(search(), "match");
  await waitFor(() => expect(checkbox("root")).toBeDisabled());
  await user.keyboard("{Control>}");
  await user.click(screen.getByText("№1"));
  await user.keyboard("{/Control}");
  expect(actions()).toBeDisabled();
  await user.click(all());
  expect(checkbox("root")).not.toBeChecked();
  expect(checkbox("match")).toBeChecked();
  expect(checkbox("child")).toBeChecked();
  expect(all()).toBeChecked();
  await user.click(all());
  expect(actions()).toBeDisabled();
  await user.click(checkbox("child"));
  expect(all()).toBePartiallyChecked();
  expect(checkbox("match")).toBePartiallyChecked();
  expect(checkbox("root")).not.toBePartiallyChecked();
  await user.click(screen.getByRole("button", { name: "selected-items-counter.clear-selection" }));
  expect(actions()).toBeDisabled();
  await user.click(checkbox("match"));
  expect(checkbox("child")).toBeChecked();

  list.mockResolvedValueOnce(policies);
  stop.mockResolvedValueOnce([
    { policy_id: "match", status: "stopping" },
    { policy_id: "child", status: "stopped" },
  ]);
  await user.click(actions());
  await user.click(await screen.findByText("actions.stop"));
  const dialog = within(await screen.findByRole("dialog"));
  expect(stop).not.toHaveBeenCalled();
  await user.click(dialog.getByText("actions.stop"));
  await waitFor(() => expect(list).toHaveBeenCalledTimes(2));
  expect(stop).toHaveBeenCalledTimes(1);
  expect(stop).toHaveBeenCalledWith({ PolicyBulkStopBody: { policy_ids: ["match", "child"] } });
  expect(actions()).toBeDisabled();
  expect(search()).toHaveValue("match");
  expect(checkbox("match")).not.toBeChecked();
});

it("drops missing selections and checks the latest status of remaining policies", async () => {
  const user = await setup();
  await user.click(checkbox("match"));
  list.mockResolvedValueOnce([
    policies[0],
    { ...policies[2], status: status(PolicyStatusCode.Stopped) },
  ]);
  await user.click(screen.getByRole("button", { name: "actions.refresh" }));
  await waitFor(() => expect(screen.queryByText("child")).not.toBeInTheDocument());
  expect(checkbox("match")).toBeChecked();
  await user.click(actions());
  expect(await screen.findByRole("menuitem", { name: /actions.stop/ })).toHaveAttribute(
    "aria-disabled",
    "true"
  );
  expect(stop).not.toHaveBeenCalled();
});
