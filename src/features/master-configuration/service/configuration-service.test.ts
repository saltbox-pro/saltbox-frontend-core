import { MastersApi, ResponseError } from "@saltbox/saltbox-core-api-client";

import { change, initial, savedConfiguration as saved } from "../test/configuration-fixtures";

import { createConfigurationWriter } from "./configuration-service";

it("recovers a lost response by the operation ID", async () => {
  const api = new MastersApi();
  const write = jest.spyOn(api, "masterConfigurationUpdate").mockRejectedValue(new Error());
  jest.spyOn(api, "masterConfigurationGet").mockResolvedValue(saved);
  expect(await createConfigurationWriter("lab").submit(api, change)).toEqual({ data: saved });
  expect(write).toHaveBeenCalledTimes(1);
});

it("checks again before retry and reuses the ID only for the same payload", async () => {
  const api = new MastersApi();
  const send = createConfigurationWriter("lab").submit;
  const write = jest
    .spyOn(api, "masterConfigurationUpdate")
    .mockRejectedValueOnce(new Error())
    .mockResolvedValue(saved);
  const read = jest.spyOn(api, "masterConfigurationGet").mockResolvedValue(initial);
  expect((await send(api, change)).error).toBe("writeUnconfirmed");
  expect(write).toHaveBeenCalledTimes(1);
  await send(api, { ...change, operation_id: "retry" });
  expect(read).toHaveBeenCalledTimes(2);
  expect(write.mock.calls[1][0].ConfigurationUpdate.operation_id).toBe(change.operation_id);
});

it("does not resend an already confirmed operation after a failed status check", async () => {
  const api = new MastersApi();
  const send = createConfigurationWriter("lab").submit;
  const write = jest.spyOn(api, "masterConfigurationUpdate").mockRejectedValue(new Error());
  jest
    .spyOn(api, "masterConfigurationGet")
    .mockRejectedValueOnce(new Error())
    .mockResolvedValue(saved);
  expect((await send(api, change)).error).toBe("writeUnconfirmed");
  expect(await send(api, { ...change, operation_id: "retry" })).toEqual({ data: saved });
  expect(write).toHaveBeenCalledTimes(1);
});

it("returns latest data and keeps the conflict after a 409", async () => {
  const api = new MastersApi();
  jest
    .spyOn(api, "masterConfigurationUpdate")
    .mockRejectedValue(new ResponseError({ status: 409 } as Response));
  jest.spyOn(api, "masterConfigurationGet").mockResolvedValue(saved);
  expect(await createConfigurationWriter("lab").submit(api, change)).toEqual({
    data: saved,
    error: "conflict",
  });
});

it("never treats another operation as confirmation of the failed request", async () => {
  const api = new MastersApi();
  const send = createConfigurationWriter("lab").submit;
  const write = jest.spyOn(api, "masterConfigurationUpdate").mockRejectedValue(new Error());
  const other = { ...saved, operation: { ...saved.operation, operation_id: "other" } };
  jest.spyOn(api, "masterConfigurationGet").mockResolvedValue(other);
  expect(await send(api, change)).toEqual({ data: other, error: "writeUnconfirmed" });
  expect(await send(api, { ...change, operation_id: "retry" })).toEqual({
    data: other,
    error: "conflict",
  });
  expect(write).toHaveBeenCalledTimes(1);
});

it("keeps an uncertain write distinct from a failed read while offline", async () => {
  const api = new MastersApi();
  const writer = createConfigurationWriter("lab");
  const write = jest.spyOn(api, "masterConfigurationUpdate").mockRejectedValue(new Error());
  jest.spyOn(api, "masterConfigurationGet").mockRejectedValue(new Error());
  expect((await writer.submit(api, change)).error).toBe("writeUnconfirmed");
  expect((await writer.submit(api, change)).error).toBe("writeUnconfirmed");
  expect(write).toHaveBeenCalledTimes(1);
});
