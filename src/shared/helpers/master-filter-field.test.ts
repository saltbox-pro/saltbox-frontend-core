import { buildMasterFilterOptions } from "./master-filter-field";

describe("buildMasterFilterOptions", () => {
  it("maps master_id/title and sorts by label", () => {
    expect(
      buildMasterFilterOptions([
        { master_id: "m2", title: "Beta" },
        { master_id: "m1", title: "Alpha" },
      ])
    ).toEqual([
      { value: "m1", label: "Alpha" },
      { value: "m2", label: "Beta" },
    ]);
  });
});
