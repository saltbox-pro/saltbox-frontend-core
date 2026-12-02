import { localizeMinionFilterSchema } from "./localize-minion-filter-schema";

const t = ((key: string, options?: { defaultValue?: string }) =>
  options?.defaultValue ?? key) as unknown as Parameters<typeof localizeMinionFilterSchema>[1];

describe("localizeMinionFilterSchema", () => {
  it("enriches collection and master fields as multiselect with options", () => {
    const collectionOptions = [{ value: "team", label: "Team (3)" }];
    const masterOptions = [{ value: "m1", label: "Master 1" }];

    expect(
      localizeMinionFilterSchema(
        [
          { name: "minion_id", label: "Minion ID" },
          { name: "collection", label: "Collection" },
          { name: "master", label: "Master" },
        ],
        t,
        collectionOptions,
        masterOptions
      )
    ).toEqual([
      { name: "minion_id", label: "Minion ID" },
      {
        name: "collection",
        label: "Collection",
        type: "multiselect",
        selectOptions: collectionOptions,
      },
      {
        name: "master",
        label: "Master",
        type: "multiselect",
        selectOptions: masterOptions,
      },
    ]);
  });
});
