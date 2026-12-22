import { MastersApi, ResponseError } from "@saltbox/saltbox-core-api-client";

import { change } from "../test/configuration-fixtures";

import { writeConfiguration, editSession } from "./configuration-service";

it("reports an uncertain write without resending the operation", async () => {
  const api = new MastersApi();
  const write = jest.spyOn(api, "masterConfigurationUpdate").mockRejectedValue(new Error());
  expect(await writeConfiguration(api, "lab", change)).toEqual({ error: "writeUnconfirmed" });
  expect(write).toHaveBeenCalledTimes(1);
});

it.each([
  [403, "forbidden"],
  [404, "notFound"],
  [409, "locked"],
  [422, "invalid"],
])("handles HTTP %s", async (code, error) => {
  const api = new MastersApi();
  jest
    .spyOn(api, "masterConfigurationUpdate")
    .mockRejectedValue(new ResponseError({ status: code } as Response));
  expect(await writeConfiguration(api, "lab", change)).toEqual({ error });
});

it("releases only the session returned when editing started", async () => {
  const api = new MastersApi();
  const release = jest.spyOn(api, "masterConfigurationRelease").mockResolvedValue(undefined);
  await editSession(api, "lab").release("mine");
  expect(release).toHaveBeenCalledWith({
    master_id: "lab",
    EditSessionSchema: { session_id: "mine" },
  });
});
