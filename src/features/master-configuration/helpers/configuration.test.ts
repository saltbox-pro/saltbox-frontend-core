import {
  ConfigurationRevisionInfoFromJSON,
  MasterConfigurationViewFromJSON,
} from "@saltbox/saltbox-core-api-client-next";

import { asYaml, formatTime, formatValue, visibleOperation } from "./configuration";

const { parameters } = MasterConfigurationViewFromJSON({
  revision: 1,
  checked_at: null,
  confirmed_at: null,
  salt_version: null,
  bridge_version: null,
  error: null,
  stale: false,
  parameters: [
    {
      section: "salt",
      name: "presence_events",
      values: { running: false, saved: true },
      pending: true,
    },
    {
      section: "bridge",
      name: "expire",
      values: { running: null, saved: 0 },
      pending: true,
    },
    {
      section: "bridge",
      name: "log_level",
      values: { running: "INFO" },
      pending: false,
    },
  ],
});

it("preserves scalar types in running YAML after client deserialization", () => {
  expect(asYaml(parameters, "running")).toBe(
    'salt:\n  presence_events: false\nbridge:\n  expire: null\n  log_level: "INFO"'
  );
});
it("omits unreported keys and uses only saved values", () => {
  expect(asYaml(parameters, "saved")).toBe("salt:\n  presence_events: true\nbridge:\n  expire: 0");
});
it("distinguishes null and missing values", () => {
  expect([null, undefined, 0, false].map(formatValue)).toEqual(["null", "—", "0", "false"]);
});

it("keeps all saved and running changes together after deserializing a revision", () => {
  const changes = [
    {
      section: "salt",
      name: "auto_accept",
      source: "running",
      values: { before: true, after: false },
    },
    { section: "bridge", name: "expire", source: "saved", values: { before: null, after: 0 } },
    { section: "bridge", name: "log_level", source: "saved", values: { after: "INFO" } },
  ];
  const revision = ConfigurationRevisionInfoFromJSON({
    revision: 12,
    confirmed_at: "2026-12-13T12:41:00Z",
    changes,
  });
  expect(revision.changes).toEqual(changes);
});

it("formats the same revision in the profile timezone across midnight and DST", () => {
  expect(formatTime("2026-12-13T23:40:53Z", "Europe/Moscow")).toBe("14.12.2026 02:40:53");
  expect(formatTime("2026-03-29T01:00:00Z", "Europe/Berlin")).toBe("29.03.2026 03:00:00");
  expect(formatTime("2026-03-29T00:59:59Z", "Europe/Berlin")).toBe("29.03.2026 01:59:59");
});

it("falls back to the controller card format if the profile timezone is invalid", () => {
  const instant = "2026-12-13T15:40:53Z";
  expect(formatTime(instant, "invalid/zone")).toBe(formatTime(instant, ""));
  expect(formatTime(instant, "")).toMatch(/^\d{2}\.\d{2}\.\d{4} \d{2}:\d{2}:\d{2}$/);
});

it("keeps unresolved issues visible after the success banner expires", () => {
  const requested_at = new Date(Date.now() - 180000).toISOString();
  for (const result of ["failed", "blocked", "unconfirmed", "invalid", "rolled_back", "conflict"]) {
    expect(visibleOperation({ result, requested_at }, true, false)).toBe(true);
  }
  expect(visibleOperation({ result: "applied", requested_at }, false, false)).toBe(false);
  expect(
    visibleOperation({ result: "saved", requested_at: new Date().toISOString() }, false, true)
  ).toBe(false);
});
