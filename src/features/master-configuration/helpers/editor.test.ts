import type { ConfigurationParameter } from "@saltbox/saltbox-core-api-client";

import {
  RESET,
  draftRows,
  parameterValue,
  changedFields,
  invalidValue,
  preview,
  storedValue,
} from "./editor";

const interval: ConfigurationParameter = {
  section: "salt",
  name: "loop_interval",
  kind: "integer",
  values: { running: 120, saved: 90 },
  options: [],
  nullable: false,
  minimum: 1,
  maximum: null,
  pending: true,
  editable: true,
  managed: true,
};
const expiry: ConfigurationParameter = {
  ...interval,
  section: "bridge",
  name: "expire",
  kind: "integer",
  values: { saved: 0, running: 1 },
  nullable: true,
  minimum: 0,
};
it("keeps all edits including an explicit null and omits unchanged values", () => {
  expect(
    changedFields([interval, expiry], { "salt.loop_interval": 90, "bridge.expire": null })
  ).toEqual([{ section: "bridge", name: "expire", value: null }]);
});
it("uses the saved value, including null and zero, and falls back only when missing", () => {
  expect(storedValue(interval)).toBe(90);
  expect(storedValue(expiry)).toBe(0);
  expect(storedValue({ ...expiry, values: { saved: null, running: 1 } })).toBeNull();
  expect(storedValue({ ...expiry, values: { running: 1 } })).toBe(1);
});
it("previews all pending changes and omits unchanged settings", () => {
  expect(
    preview(
      [
        interval,
        expiry,
        { ...expiry, name: "limit", values: { running: 5, saved: 5 }, pending: false },
      ],
      {},
      "apply"
    )
  ).toEqual([
    { key: "salt.loop_interval", before: 120, after: 90 },
    { key: "bridge.expire", before: 1, after: 0 },
  ]);
});
it("includes deferred edits when restarting", () => {
  expect(preview([interval, expiry], { "salt.loop_interval": 12 }, "save_apply")).toEqual([
    { key: "salt.loop_interval", before: 120, after: 12 },
    { key: "bridge.expire", before: 1, after: 0 },
  ]);
});
it("keeps a legacy interval when editing other fields", () => {
  const legacy = { ...interval, values: { saved: 2.5, running: 2.5 } };
  expect(invalidValue(legacy, 2.5)).toBe(false);
  expect(invalidValue(legacy, 1.5)).toBe(true);
  expect(changedFields([legacy], { "salt.loop_interval": 2.5 })).toEqual([]);
});
it("requires whole seconds from 1 without conflating 0 and null for expiry", () => {
  expect([0, null, -1, 0.5, 1.5, 1].map((x) => invalidValue(interval, x))).toEqual([
    true,
    true,
    true,
    true,
    true,
    false,
  ]);
  expect([0, null, -1, 1.5].map((x) => invalidValue(expiry, x))).toEqual([
    false,
    false,
    true,
    true,
  ]);
});

it("uses the displayed draft value for removal and inherited logging", () => {
  const draft = { "salt.loop_interval": null };
  expect(parameterValue({ ...interval, kind: "custom" }, draft, (key) => key).text).toBe("removed");
  expect(
    parameterValue(
      { ...interval, kind: "string", name: "log_level_logfile" },
      { "salt.log_level_logfile": null },
      (key) => key
    ).text
  ).toBe("inheritedLog");
});

it("distinguishes a missing override from an explicit null in the save preview", () => {
  const values = { "salt.example": "null" };
  expect(preview(draftRows([], values), values, "save")).toEqual([
    { key: "salt.example", before: undefined, after: "null" },
  ]);
});
it("resets a managed value even when it equals the inherited one", () => {
  expect(changedFields([interval], { "salt.loop_interval": RESET })).toEqual([
    { section: "salt", name: "loop_interval", reset: true, value: null },
  ]);
  expect(changedFields([{ ...interval, managed: false }], { "salt.loop_interval": RESET })).toEqual(
    []
  );
  expect(changedFields([{ ...interval, editable: false }], { "salt.loop_interval": 70 })).toEqual(
    []
  );
});
