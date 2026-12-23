import { PolicyCondition, PolicyStatusCode } from "@saltbox/saltbox-core-api-client";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { runInAction } from "mobx";

import { mockVirtualTableLayout } from "saltbox-core/test-utils/mock-virtual-table-layout";

import { defaultPlacement, indexPolicies } from "../helpers/placement";
import { PolicyPlacementStore } from "../store/policy-placement-store";

import { PolicyPosition } from "./policy-position";

jest.mock("saltbox-core/store", () => ({ apiCoreStore: {} }));
jest.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: { count: number }) =>
      options?.count === undefined ? key : key + " " + options.count,
    i18n: { language: "ru" },
  }),
}));

const parent = { id: "P", created: "", modified: "", description: "Parent", weight: 1000 };
const child = {
  ...parent,
  id: "A",
  description: "Child",
  parent_id: "P",
  condition: PolicyCondition.Any,
  weight: 200,
  status: { type: PolicyStatusCode.Created, created: "", modified: "", data: {} },
};
const draft = { parent_id: "P", condition: PolicyCondition.OnlySuccess, weight: "200" };

function setup() {
  const store = new PolicyPlacementStore("K");
  runInAction(() => {
    store.tree = indexPolicies([
      { ...parent, task_template: { id: "tp", title: { ru: "Шаблон" }, name: "template" } },
      { ...parent, id: "Q", description: "Other root" },
      child,
      {
        ...child,
        id: "B",
        description: "Next",
        weight: 400,
        task_template: { id: "tb", title: {}, name: "backup" },
      },
      { ...child, id: "C", description: "Grandchild", parent_id: "A" },
    ]);
  });
  return { store, collectionName: "Collection" };
}

it("shows only the current level and places a draft after siblings of equal weight", () => {
  const props = setup();
  const { rerender } = render(
    <PolicyPosition {...props} currentTitle="test.ping" draft={defaultPlacement} />
  );
  const table = within(screen.getByRole("table", { name: "policy-placement.position" }));
  expect(table.getByText("Collection")).toBeVisible();
  expect(
    screen.queryByRole("button", { name: "policy-placement.show-all" })
  ).not.toBeInTheDocument();
  expect(table.getByText("Q")).toBeVisible();
  expect(table.queryByText("A")).not.toBeInTheDocument();
  expect(table.queryByText("Other root")).not.toBeInTheDocument();

  rerender(<PolicyPosition {...props} currentTitle="test.ping" draft={draft} />);
  expect(table.getByText("Шаблон · P")).toBeVisible();
  expect(table.queryByText("Q")).not.toBeInTheDocument();
  expect(table.queryByText("C")).not.toBeInTheDocument();
  expect(screen.getByRole("table")).not.toHaveTextContent(/Parent|Child|Next/);
  const rows = table.getAllByRole("row").slice(2);
  expect(rows).toHaveLength(3);
  expect(table.queryByText("fields.status")).not.toBeInTheDocument();
  expect(table.queryByText("task.created")).not.toBeInTheDocument();
  for (const row of rows) expect(within(row).getAllByRole("cell")).toHaveLength(2);
  expect(within(rows[0]).getByLabelText("minions.policies.condition-any")).toBeVisible();
  expect(rows[1]).toHaveAttribute("aria-current", "true");
  expect(
    table.getAllByTitle("policy-placement.collection-position").map((el) => el.textContent)
  ).toEqual(["№3", "№4", "№5"]);
  expect(rows[1]).toHaveTextContent("№4");
  expect(rows[1]).toHaveTextContent("test.ping");
  const conditionLabel = "minions.policies.condition-only-success";
  expect(within(rows[1]).getByLabelText(conditionLabel)).toHaveAttribute("title", conditionLabel);
  expect(rows[1]).not.toHaveTextContent(conditionLabel);
  expect(within(rows[1]).getByText("200")).toBeVisible();
  expect(rows[0]).toHaveTextContent("A");
  expect(rows[2]).toHaveTextContent("backup · B");
});

it("highlights the actual policy by ID without inserting a second row", () => {
  render(<PolicyPosition {...setup()} createdId="B" />);
  const table = within(screen.getByRole("table"));
  expect(table.getAllByRole("row").slice(2)).toHaveLength(2);
  expect(table.getByRole("row", { current: true })).toHaveTextContent("backup · B");
  expect(table.getByRole("row", { current: true })).toHaveTextContent("№4");
  expect(table.queryByText("test.ping")).not.toBeInTheDocument();
});

mockVirtualTableLayout();

it("centers five rows on the draft and keeps collection positions when expanding", async () => {
  const user = userEvent.setup();
  const props = setup();
  runInAction(() => {
    props.store.tree = indexPolicies([
      parent,
      ...Array.from({ length: 25 }, (_, i) => ({ ...child, id: String(i), weight: i })),
    ]);
  });
  const { rerender } = render(<PolicyPosition {...props} currentTitle="test.ping" draft={draft} />);
  const table = within(screen.getByRole("table", { name: "policy-placement.position" }));
  expect(table.queryByRole("button")).not.toBeInTheDocument();
  expect(table.getByRole("row", { current: true })).toHaveTextContent("№27");
  for (const [weight, position, first, counters] of [
    ["-1", 2, 2, ["↓ policy-placement.more 21"]],
    ["10", 13, 11, ["↑ policy-placement.more 9", "↓ policy-placement.more 12"]],
    ["1000", 27, 23, ["↑ policy-placement.more 21"]],
  ] as const) {
    rerender(<PolicyPosition {...props} currentTitle="test.ping" draft={{ ...draft, weight }} />);
    expect(table.getAllByText(/policy-placement.more/).map((el) => el.textContent)).toEqual(
      counters
    );
    expect(table.getByRole("row", { current: true })).toHaveTextContent(`№${position}test.ping`);
    expect(
      table.getAllByTitle("policy-placement.collection-position").map((el) => el.textContent)
    ).toEqual(Array.from({ length: 5 }, (_, i) => `№${first + i}`));
  }
  rerender(
    <PolicyPosition {...props} currentTitle="test.ping" draft={{ ...draft, weight: "-1" }} />
  );
  await user.click(screen.getByRole("button", { name: "policy-placement.show-all" }));
  expect(table.queryByText(/policy-placement.more/)).not.toBeInTheDocument();
  expect(table.getAllByRole("row").length).toBeLessThan(28);
  expect(table.getAllByTitle("policy-placement.collection-position").length).toBeGreaterThan(5);
  expect(table.getAllByRole("row")[1]).toHaveTextContent(/^P$/);
  expect(table.getByRole("row", { current: true })).toHaveTextContent("№2");
  await user.click(screen.getByRole("button", { name: "policy-placement.nearest" }));
  expect(table.getByText("↓ policy-placement.more 21")).toBeVisible();
  expect(table.getAllByRole("row")).toHaveLength(8);
});

it("virtualizes the actual group after creation and highlights the saved ID", () => {
  const props = setup();
  runInAction(() => {
    props.store.tree = indexPolicies([
      parent,
      ...Array.from({ length: 100 }, (_, i) => ({ ...child, id: String(i), weight: i })),
    ]);
  });
  render(<PolicyPosition {...props} createdId="1" />);
  const table = within(screen.getByRole("table"));
  expect(table.getByRole("row", { current: true })).toHaveTextContent("№3");
  expect(table.getAllByRole("row").length).toBeLessThan(102);
  expect(table.queryByText(/policy-placement.more/)).not.toBeInTheDocument();
  expect(table.queryByText("test.ping")).not.toBeInTheDocument();
});

it("keeps the preview unchanged while closing after the final read", () => {
  const props = setup();
  const { store } = props;
  render(<PolicyPosition {...props} currentTitle="Preview" draft={draft} />);
  const table = within(screen.getByRole("table"));
  const preview = store.tree!;
  act(() => {
    runInAction(() => {
      store.saved = { id: "N", parentId: "P", preview, index: 1, weight: 200 };
      store.tree = indexPolicies([
        ...preview.byId.values(),
        { ...child, id: "N", description: "Saved" },
      ]);
    });
  });
  expect(table.getByRole("row", { current: true })).toHaveTextContent("№4Preview");
  expect(table.queryByText("N")).not.toBeInTheDocument();
  expect(table.getAllByRole("row")).toHaveLength(5);
});
