import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";

import { TaskCreate } from "saltbox-core/features/task-create";
import { ExecutionKind } from "saltbox-core/shared/execution";
import { CollectionStore, mastersStore, MinionFilterStore } from "saltbox-core/store";

import { MinionsListView } from "./minions-list-view";

jest.mock("saltbox-core/store", () => ({
  ...jest.requireActual("saltbox-core/store/minion-filter-store"),
  ...jest.requireActual("saltbox-core/store/collection-store"),
  appStore: {},
  mastersStore: { hasAcceptedMasters: jest.fn().mockResolvedValue(true) },
  MinionsStore: class {
    minions = [{ id: "A", minion_id: "pc", master: "m1" }];
    syncAndLoad = jest.fn();
  },
}));
jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock("saltbox-core/features/task-create", () => ({ TaskCreate: jest.fn(() => null) }));
jest.mock("saltbox-core/features/minions-export", () => ({ MinionsExportButton: () => null }));
jest.mock("saltbox-core/shared/components/minions-query-builder", () => ({
  MinionsQueryBuilder: () => null,
}));
jest.mock("./minions-actions-dropdown", () => ({ MinionsActionsDropdown: () => null }));
jest.mock("saltbox-core/shared/components/minions-table-with-details-drawer", () => ({
  MinionsTableWithDetailsDrawer: ({ toolbar, onRowSelectionChange, rowSelection }) => (
    <>
      {toolbar}
      <input
        type="checkbox"
        aria-label="pc"
        checked={!!rowSelection.A}
        onChange={(event) => onRowSelectionChange({ A: event.target.checked })}
      />
    </>
  ),
}));

const filter = {
  combinator: "and",
  rules: [{ field: "minion_id", operator: "=", value: "pc" }],
};

function applyFilter(store: MinionFilterStore) {
  act(() => {
    store.handleFiltersChange(filter);
    store.handleSearch();
  });
}

function setup(filterStore = new MinionFilterStore()) {
  const collectionStore = new CollectionStore();
  render(
    <MemoryRouter>
      <MinionsListView
        slug="K"
        filterStore={filterStore}
        collectionStore={collectionStore}
        showFilter={false}
        onAddFilter={jest.fn()}
      />
    </MemoryRouter>
  );
  return {
    user: userEvent.setup(),
    filterStore,
    policy: () => screen.getByRole("button", { name: /policy-create\.create-button/ }),
    task: screen.getByRole("button", { name: /task-create\.create-button/ }),
    row: screen.getByRole("checkbox", { name: "pc" }),
  };
}

it("blocks only an applied list filter and preserves the filtered task target", async () => {
  const { user, filterStore, policy, task } = setup();
  act(() => filterStore.handleFiltersChange(filter));
  expect(policy()).toBeEnabled();
  act(() => filterStore.handleSearch());
  expect(policy()).toBeDisabled();
  await user.hover(policy());
  expect(await screen.findByRole("tooltip")).toHaveTextContent("policy-create.disabled-tooltip");
  await user.click(policy());
  expect(mastersStore.hasAcceptedMasters).not.toHaveBeenCalled();
  expect(TaskCreate).not.toHaveBeenCalled();

  await user.click(task);
  await waitFor(() => expect(TaskCreate).toHaveBeenCalled());
  expect(jest.mocked(TaskCreate).mock.calls[0][0].context).toMatchObject({
    executionKind: ExecutionKind.Task,
    query: filterStore.searchMongoDBQuery,
  });
});

it("explains the disabled policy action on Tab without allowing keyboard activation", async () => {
  const { user, filterStore, task, policy, row } = setup();
  applyFilter(filterStore);
  task.focus();
  await user.tab();
  expect(screen.getByRole("group", { name: "policy-create.create-button" })).toHaveFocus();
  expect(await screen.findByRole("tooltip")).toHaveTextContent("policy-create.disabled-tooltip");
  await user.keyboard("{Enter} ");
  expect(policy()).toBeDisabled();
  expect(mastersStore.hasAcceptedMasters).not.toHaveBeenCalled();
  await user.tab();
  expect(row).toHaveFocus();

  act(() => filterStore.handleResetFilters());
  task.focus();
  await user.tab();
  expect(policy()).toHaveFocus();
});

it("blocks a restored filter until it is reset even when the filter panel is closed", () => {
  const key = "test-minion-list-filter";
  const saved = new MinionFilterStore(key);
  applyFilter(saved);
  const { policy, filterStore } = setup(new MinionFilterStore(key));
  expect(policy()).toBeDisabled();
  act(() => filterStore.handleResetFilters());
  expect(policy()).toBeEnabled();
});

it("requires clearing the selection and the applied filter before opening a collection policy", async () => {
  const { user, filterStore, policy, row } = setup();
  await user.click(row);
  expect(policy()).toBeDisabled();
  await user.hover(policy());
  expect(await screen.findByRole("tooltip")).toHaveTextContent("policy-create.disabled-tooltip");
  await user.click(row);
  expect(policy()).toBeEnabled();
  applyFilter(filterStore);
  await user.click(row);
  expect(policy()).toBeDisabled();
  await user.click(row);
  expect(policy()).toBeDisabled();

  act(() => filterStore.handleResetFilters());
  expect(policy()).toBeEnabled();
  await user.click(policy());
  await waitFor(() => expect(TaskCreate).toHaveBeenCalled());
  expect(jest.mocked(TaskCreate).mock.calls[0][0].context).toStrictEqual({
    executionKind: ExecutionKind.Policy,
    slug: "K",
    collection: undefined,
  });
});

it("keeps the selected minion for a task when the list is filtered", async () => {
  const { user, filterStore, policy, row, task } = setup();
  applyFilter(filterStore);
  await user.click(row);
  expect(policy()).toBeDisabled();
  await user.click(task);
  await waitFor(() => expect(TaskCreate).toHaveBeenCalled());
  expect(jest.mocked(TaskCreate).mock.calls[0][0].context).toMatchObject({
    executionKind: ExecutionKind.Task,
    minionList: [{ minion_id: "pc", salt_master: "m1" }],
    query: undefined,
  });
});

it("discards a late controller check if the filter was applied before the policy opened", async () => {
  const { user, filterStore, policy } = setup();
  let resolveCheck: (value: boolean) => void;
  const check = new Promise<boolean>((resolve) => {
    resolveCheck = resolve;
  });
  jest.mocked(mastersStore.hasAcceptedMasters).mockReturnValueOnce(check);
  await user.click(policy());
  applyFilter(filterStore);
  await act(async () => {
    resolveCheck(true);
    await check;
  });
  expect(TaskCreate).not.toHaveBeenCalled();
  act(() => filterStore.handleResetFilters());
  expect(TaskCreate).not.toHaveBeenCalled();
  expect(policy()).toBeEnabled();
});
