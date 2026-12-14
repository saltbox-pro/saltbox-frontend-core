import type { ConfigurationRevisionInfo } from "@saltbox/saltbox-core-api-client-next";

import { historyRowId, historyRows } from "./history";

it("keeps revisions in server order, with a single heading and unique keys for all changes", () => {
  const confirmed_at = "2026-12-13T12:41:00Z";
  const revisions: ConfigurationRevisionInfo[] = [
    {
      revision: 3,
      actor: "alice",
      result: "applied",
      confirmed_at,
      changes: [
        {
          section: "salt",
          source: "running",
          name: "loop_interval",
          values: { before: 60, after: 75 },
        },
        {
          section: "salt",
          source: "saved",
          name: "loop_interval",
          values: { before: 60, after: 75 },
        },
        { section: "bridge", source: "saved", name: "expire", values: { before: null, after: 0 } },
      ],
    },
    { revision: 2, confirmed_at, changes: [] },
    { revision: 1, confirmed_at, changes: [] },
  ];
  const rows = historyRows(revisions);
  expect(rows.map(historyRowId)).toEqual([
    "3.salt.running.loop_interval",
    "3.salt.saved.loop_interval",
    "3.bridge.saved.expire",
    "2",
    "1",
  ]);
  expect(rows.filter((item) => item.first).map((item) => item.revision)).toEqual([3, 2, 1]);
  expect(rows[0]).toMatchObject({ actor: "alice", result: "applied" });
  expect(rows[3].actor).toBeUndefined();
  expect(rows[2].change?.values).toEqual({ before: null, after: 0 });
  expect(rows[3].change).toBeUndefined();
  expect(historyRows([])).toEqual([]);
});
