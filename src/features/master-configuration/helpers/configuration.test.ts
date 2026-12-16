import { ConfigurationRevisionInfoFromJSON } from "@saltbox/saltbox-core-api-client";

import { formatTime, formatValue, visibleOperation } from "./configuration";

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
  for (const result of ["failed", "blocked", "unconfirmed", "invalid", "rolled_back", "conflict"]) {
    expect(visibleOperation(result, true, false)).toBe(true);
  }
  expect(visibleOperation("applied", true, false)).toBe(false);
  expect(visibleOperation("saved", false, true)).toBe(false);
});
