import { getPolicyBranchSelection } from "./policy-branch-selection";

const rows = [
  { id: "root" },
  { id: "other" },
  { id: "parent", parent_id: "root" },
  { id: "child", parent_id: "parent" },
];

it("marks all ancestors mixed without changing the selected policies", () => {
  const selected = { root: true, parent: true, other: true };
  const { checked, partial } = getPolicyBranchSelection(rows, selected);
  expect(checked).toEqual({ other: true });
  expect(partial).toEqual(new Set(["parent", "root"]));
  expect(selected).toEqual({ root: true, parent: true, other: true });
});

it("keeps an unselected ancestor mixed when every descendant is selected", () => {
  const selected = { parent: true, child: true };
  const { checked, partial } = getPolicyBranchSelection(rows, selected);
  expect(checked).toEqual(selected);
  expect(partial).toEqual(new Set(["root"]));
});

it("does not mark ancestors outside the selectable search result", () => {
  const { checked, partial } = getPolicyBranchSelection(rows.slice(2), { parent: true });
  expect(checked).toEqual({});
  expect(partial).toEqual(new Set(["parent"]));
});
