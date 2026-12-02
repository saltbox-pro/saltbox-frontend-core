import { localizeMinionFilterSchema } from "./localize-minion-filter-schema";

const t = ((key: string, options?: { ns?: string; defaultValue?: string }) => {
  if (options?.ns === "common" && key === "fields.created") {
    return "Дата создания";
  }
  if (options?.ns === "common" && key === "fields.modified") {
    return "Дата изменения";
  }
  if (options?.ns === "common" && key === "fields.master") {
    return "ID контроллера";
  }
  if (options?.ns === "common" && key === "fields.minion-id") {
    return "ID клиента";
  }

  return options?.defaultValue ?? key;
}) as unknown as Parameters<typeof localizeMinionFilterSchema>[1];

describe("localizeMinionFilterSchema", () => {
  it("enriches collection and master fields as multiselect with options", () => {
    const collectionOptions = [{ value: "team", label: "Team (3)" }];
    const masterOptions = [{ value: "m1", label: "Master 1" }];

    expect(
      localizeMinionFilterSchema(
        [
          { name: "minion_id", label: "fallback-minion" },
          { name: "collection", label: "Collection" },
          { name: "master", label: "Master" },
        ],
        t,
        collectionOptions,
        masterOptions
      )
    ).toEqual([
      { name: "minion_id", label: "ID клиента" },
      {
        name: "collection",
        label: "Collection",
        type: "multiselect",
        selectOptions: collectionOptions,
      },
      {
        name: "master",
        label: "ID контроллера",
        type: "multiselect",
        selectOptions: masterOptions,
      },
    ]);
  });

  it("localizes created, modified, master and minion_id from common.fields", () => {
    expect(
      localizeMinionFilterSchema(
        [
          { name: "created", label: "fallback-created" },
          { name: "modified", label: "fallback-modified" },
          { name: "master", label: "fallback-master" },
          { name: "minion_id", label: "fallback-minion" },
        ],
        t
      )
    ).toEqual([
      { name: "created", label: "Дата создания" },
      { name: "modified", label: "Дата изменения" },
      {
        name: "master",
        label: "ID контроллера",
        type: "multiselect",
        selectOptions: [],
      },
      { name: "minion_id", label: "ID клиента" },
    ]);
  });
});
