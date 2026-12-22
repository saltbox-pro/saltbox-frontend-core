import { PolicyCondition } from "@saltbox/saltbox-core-api-client";

import {
  buildPlacementRequest,
  defaultPlacement,
  indexPolicies,
  insertionIndex,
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
