import { indexPolicies, type PolicyRow } from "./placement";
import { searchPolicyTree } from "./search-policy-tree";

const row = { created: "", modified: "" };
const tree = indexPolicies([
  { ...row, id: "R" },
  { ...row, id: "S" },
  { ...row, id: "Z", parent_id: "R", description: "Test.2" },
  { ...row, id: "B", parent_id: "R" },
  { ...row, id: "A", parent_id: "R", description: "Test.1" },
  { ...row, id: "C", parent_id: "Z" },
  { ...row, id: "D", parent_id: "C", description: "Test.3" },
]);
const label = (policy: PolicyRow) => policy.description ?? policy.id;

it("keeps matched branches in Core order, including descendants, and counts only matches", () => {
  const { groups, total, selectable } = searchPolicyTree(tree, "tEST.", label);
  expect(total).toBe(3);
  expect([...selectable.keys()]).toEqual(["Z", "A", "C", "D"]);
  expect(groups.get("").map((row) => row.id)).toEqual(["R"]);
  expect(groups.get("R").map((row) => row.id)).toEqual(["Z", "A"]);
  expect(groups.get("Z").map((row) => row.id)).toEqual(["C"]);
  expect(groups.get("C").map((row) => row.id)).toEqual(["D"]);
  expect(tree.groups.get("R")).toHaveLength(3);
});

it("shows only the path to a matching leaf and restores the original groups on clear", () => {
  const { groups, total, selectable } = searchPolicyTree(tree, "Test.3", label);
  expect(total).toBe(1);
  expect([...selectable.keys()]).toEqual(["D"]);
  expect(groups.get("").map((row) => row.id)).toEqual(["R"]);
  expect(groups.get("R").map((row) => row.id)).toEqual(["Z"]);
  expect(groups.get("Z").map((row) => row.id)).toEqual(["C"]);
  expect(groups.get("C").map((row) => row.id)).toEqual(["D"]);
  expect(searchPolicyTree(tree, "Test.", label).total).toBe(3);
  expect(searchPolicyTree(tree, "", label).groups).toBe(tree.groups);
});
