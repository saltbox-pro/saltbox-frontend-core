import { PolicyCondition } from "@saltbox/saltbox-core-api-client";

import {
  buildPlacementRequest,
  defaultPlacement,
  indexPolicies,
  insertionIndex,
  movePolicy,
  excludedParents,
  positionOf,
  parseWeight,
  samePlacement,
} from "./placement";

const first = { id: "A", created: "", modified: "", weight: 100 };
const equal = { ...first, id: "B", weight: 200 };
const last = { ...equal, id: "C" };
const neighbors = [first, equal, last];

it("preserves the server order inside each group, including roots and ties", () => {
  const other = { ...first, id: "D", parent_id: "A", weight: -1 };
  const tree = indexPolicies([...neighbors, other]);
  expect(tree.groups.get("")).toEqual(neighbors);
  expect(tree.groups.get("A")).toEqual([other]);
  expect(insertionIndex(neighbors, -2)).toBe(0);
  expect(insertionIndex(neighbors, 100)).toBe(1);
  expect(insertionIndex(neighbors, 200)).toBe(3);
  expect(insertionIndex([], 0)).toBe(0);
});

it("compares the local position and both adjacent IDs, including group boundaries", () => {
  const next = { ...first, id: "D", weight: 400 };
  const group = [...neighbors, next];
  expect(samePlacement(group, [equal, last, next], 200)).toBe(false); // Same C and D, new index
  expect(samePlacement(group, [first, last, equal, next], 200)).toBe(false);
  expect(samePlacement(group, [...neighbors, { ...next, id: "E" }], 200)).toBe(false);
  expect(samePlacement(group, neighbors, 200)).toBe(false);
  expect(samePlacement([], [first], 0)).toBe(false);
  expect(samePlacement([], [], 0)).toBe(true);
});

it("allows changes that preserve the insertion index and adjacent IDs", () => {
  const next = { ...first, id: "D", weight: 400 };
  expect(samePlacement(neighbors, [first, last, equal, next], 0)).toBe(true);
  expect(samePlacement(neighbors, [first, equal, { ...last, weight: 300 }], 150)).toBe(true);
  expect(samePlacement(neighbors, [{ ...first, weight: 90 }, equal, last], 150)).toBe(true);
  expect(
    samePlacement(
      neighbors,
      neighbors.map((row) => ({
        ...row,
        modified: "now",
        description: "new",
        condition: PolicyCondition.Any,
      })),
      200
    )
  ).toBe(true);
});

it("rejects orphaned and cyclic data instead of treating it as an empty collection", () => {
  expect(() => indexPolicies([{ ...first, parent_id: "gone" }])).toThrow();
  expect(() => indexPolicies([{ ...first, parent_id: "A" }])).toThrow();
});

it("uses the default for an empty weight and preserves an explicit zero", () => {
  expect(defaultPlacement.weight).toBe("1000");
  expect(parseWeight("")).toBe(1000);
  expect(parseWeight("0")).toBe(0);
});

it.each([" ", "1.5", "1,5", "1e2", "9007199254740992", "-9007199254740992", "9007199254740991.1"])(
  "rejects invalid weight %s without rounding",
  (value) => {
    expect(parseWeight(value)).toBeUndefined();
  }
);

it.each([Number.MIN_SAFE_INTEGER, -1, 0, 1000, Number.MAX_SAFE_INTEGER])(
  "accepts integer %s",
  (weight) => {
    expect(parseWeight(String(weight))).toBe(weight);
  }
);

it("omits the pair for roots and rejects partial dependencies", () => {
  expect(
    buildPlacementRequest({ ...defaultPlacement, condition: PolicyCondition.Any })
  ).toStrictEqual({ weight: 1000 });
  expect(() => buildPlacementRequest({ ...defaultPlacement, parent_id: "A" })).toThrow();
});

it("numbers groups in breadth-first order, including the first child of a leaf", () => {
  const tree = indexPolicies([
    first,
    equal,
    { ...first, id: "A1", parent_id: "A" },
    { ...first, id: "A2", parent_id: "A" },
    { ...first, id: "B1", parent_id: "B" },
    { ...first, id: "A21", parent_id: "A2" },
  ]);
  expect(tree.firstPosition.get("")).toBe(1);
  expect(tree.firstPosition.get("A")).toBe(3);
  expect(tree.firstPosition.get("B")).toBe(5);
  expect(tree.firstPosition.get("A1")).toBe(6);
  expect(tree.firstPosition.get("A2")).toBe(6);
  expect(tree.firstPosition.get("B1")).toBe(7);
  expect(tree.firstPosition.get("A21")).toBe(7);
  expect(Array.from(tree.byId.keys(), (id) => tree.position.get(id))).toEqual([1, 2, 3, 4, 5, 6]);
});

it("moves a branch once and renumbers all levels with original tie breakers", () => {
  const tree = indexPolicies(
    ["A", "E", "B", "C", "F", "D"].map((id, i) => ({
      ...first,
      id,
      parent_id: [null, null, "A", "A", "E", "B"][i],
      created: id === "F" ? "2026-02" : "2026-01",
    }))
  );
  expect([...excludedParents(tree, "A")]).toEqual(["A", "B", "C", "D"]);
  expect(movePolicy(tree, "B", { weight: "100", parent_id: "D" })).toBeUndefined();
  const moved = movePolicy(tree, "B", {
    weight: "100",
    parent_id: "E",
    condition: PolicyCondition.Any,
  });
  expect([...moved.byId.keys()]).toEqual(["A", "E", "C", "B", "F", "D"]);
  expect(positionOf(moved, "B")).toEqual({
    parent: "E",
    index: 0,
    before: null,
    after: "F",
    weight: 100,
  });
  expect(moved.position.get("D")).toBe(6);
  expect(tree.byId.get("B").parent_id).toBe("A");
});

it("retains one copy of the current ID in a group of 500 equal rows", () => {
  const rows = Array.from({ length: 500 }, (_, index) => ({
    ...first,
    id: String(index).padStart(3, "0"),
  }));
  const tree = movePolicy(indexPolicies(rows), "249", { parent_id: "", weight: "100" });
  expect(tree.position.get("249")).toBe(250);
  expect(tree.groups.get("")).toHaveLength(500);
  expect(positionOf(tree, "249")).toMatchObject({ before: "248", after: "250" });
});
