import { PolicyModelFromJSON, TaskModelFromJSON } from "@saltbox/saltbox-core-api-client";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { ExecutionKind } from "saltbox-core/shared/execution";
import { TaskStore } from "saltbox-core/store/task-store";

import { TaskDetailsModal } from "./task-details-modal";

jest.mock("saltbox-core/store", () => ({ apiCoreStore: {} }));
jest.mock("saltbox-core/shared/components/minion-base-drawer", () => ({}));
jest.mock("saltbox-core/shared/components/collection-applied-filter-popover", () => ({
  CollectionAppliedFilterPopover: ({ query }) => <span>{JSON.stringify(query)}</span>,
}));
jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "ru" } }),
}));

beforeEach(() => {
  const getStyle = window.getComputedStyle.bind(window);
  jest.spyOn(window, "getComputedStyle").mockImplementation((element) => getStyle(element));
});

afterEach(() => jest.restoreAllMocks());

async function openDetails(kind: ExecutionKind, query?: object) {
  const user = userEvent.setup();
  const store = new TaskStore(kind, "A", jest.fn());
  const data = { id: "A", modified: "2026-01-01", target_collection: { slug: "K" } };
  store.updateTasks([
    kind === ExecutionKind.Policy
      ? { ...PolicyModelFromJSON(data), target_query: query }
      : TaskModelFromJSON({ ...data, target_query: query }),
  ]);
  render(<TaskDetailsModal taskStore={store} />);
  await user.click(screen.getByText(`${kind}.show-details`));
  expect(await screen.findByText("K")).toBeInTheDocument();
}

it.each([undefined, {}, { $expr: true }, { $and: [] }, { $or: [{ $expr: true }] }])(
  "does not infer a selection mode for a task with empty query %j",
  async (query) => {
    await openDetails(ExecutionKind.Task, query);
    expect(screen.queryByText("task.details.target-minions")).not.toBeInTheDocument();
    expect(screen.queryByText("task.details.query-based-selection")).not.toBeInTheDocument();
  }
);

it("shows a task's effective filter", async () => {
  await openDetails(ExecutionKind.Task, { active: true });
  expect(screen.getByText("task.details.query-based-selection")).toBeInTheDocument();
  expect(screen.getByText('{"active":true}')).toBeInTheDocument();
});

it("shows the entire collection for a policy even if a legacy filter is present", async () => {
  await openDetails(ExecutionKind.Policy, { active: true });
  expect(screen.getByText("task.details.no-query-selection")).toBeInTheDocument();
  expect(screen.queryByText("task.details.query-based-selection")).not.toBeInTheDocument();
});
