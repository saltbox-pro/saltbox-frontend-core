import type { History, Period } from "@saltbox/saltbox-core-api-client-next";

import {
  presenceByDay,
  presenceWindow,
  shiftDay,
  startOfWeek,
  summarizePresence,
} from "./presence";

const end = new Date("2026-12-13T15:00:00Z");
const start = new Date("2026-12-12T15:00:00Z");

function period(status: Period["status"], started_at: Date, ended_at: Date): Period {
  return { status, started_at, ended_at };
}

it("keeps a subpixel outage separate from missing observations", () => {
  const first = new Date("2026-12-13T14:25:41.304Z");
  const lost = new Date("2026-12-13T14:32:41.509Z");
  const returned = new Date("2026-12-13T14:33:00.622Z");
  const history: History = {
    start,
    end,
    periods: [
      period("unknown", start, first),
      period("online", first, lost),
      period("offline", lost, returned),
      period("online", returned, end),
    ],
  };
  const { totals, intervals, hasObservations } = summarizePresence(history);
  expect(hasObservations).toBe(true);
  expect(totals.offline).toBe(19_113);
  expect(totals.unknown).toBe(first.getTime() - start.getTime());
  expect(totals.online + totals.offline + totals.unknown).toBe(86_400_000);
  expect(intervals[2].width).toBeCloseTo((19_113 / 86_400_000) * 100, 8);
  expect(intervals[3].offset + intervals[3].width).toBeCloseTo(100);
});

it.each([[], [period("unknown", start, end)]].map((periods) => ({ periods })))(
  "does not infer an outage when there is no data",
  ({ periods }) => {
    const { totals, hasObservations } = summarizePresence({ start, end, periods });
    expect(hasObservations).toBe(false);
    expect(totals.offline).toBe(0);
  }
);

it("uses the actual end returned by Core, even for an entirely offline window", () => {
  const actualEnd = new Date("2026-12-13T14:59:58Z");
  const result = summarizePresence({
    start,
    end: actualEnd,
    periods: [period("offline", start, actualEnd)],
  });
  expect(result.hasObservations).toBe(true);
  expect(result.intervals[0].width).toBe(100);
  expect(result.totals.offline).toBe(86_398_000);
});

it("starts on local Monday and never counts future hours", () => {
  const now = new Date(2026, 11, 9, 14, 30);
  const { from, to } = presenceWindow(now);
  expect(from).toEqual(new Date(2026, 11, 7));
  expect(to).toEqual(now);
  const rows = presenceByDay(
    summarizePresence({
      start: from,
      end: to,
      periods: [period("online", from, to)],
    })
  );
  expect(rows).toHaveLength(7);
  expect(rows.map((day) => day.date.getDay())).toEqual([1, 2, 3, 4, 5, 6, 0]);
  expect(rows[2].progress).toBeCloseTo((14.5 / 24) * 100);
  expect(rows[2].online).toBe(14.5 * 3600000);
  expect(rows[3].progress).toBe(0);
  expect(rows[6].intervals).toEqual([]);
});

it("clips outages spanning midnight without duplicating them", () => {
  const monday = new Date(2026, 11, 7);
  const lost = new Date(2026, 11, 7, 23, 55);
  const back = new Date(2026, 11, 8, 0, 10);
  const to = shiftDay(monday, 3);
  const rows = presenceByDay(
    summarizePresence({
      start: monday,
      end: to,
      periods: [
        period("online", monday, lost),
        period("offline", lost, back),
        period("unknown", back, to),
      ],
    })
  );
  expect(rows[0].intervals[1].elapsed).toBe(300000);
  expect(rows[1].intervals[0].elapsed).toBe(600000);
  expect(rows[1].intervals[0].offset).toBe(0);
  expect(rows[1].observed).toBe(true);
  expect(rows[1].online).toBe(0);
  expect(rows[2].observed).toBe(false);
  expect(rows[2].progress).toBe(100);
});

it("selects the preceding calendar week across New Year", () => {
  const now = new Date(2027, 0, 5, 12);
  const monday = shiftDay(startOfWeek(now), -7);
  expect(presenceWindow(now, monday)).toEqual({
    from: new Date(2026, 11, 28),
    to: new Date(2027, 0, 4),
  });
});

it("keeps all seven days of a week spanning two months", () => {
  const now = new Date(2026, 11, 4, 10);
  const { from, to } = presenceWindow(now);
  expect(from).toEqual(new Date(2026, 10, 30));
  const rows = presenceByDay(
    summarizePresence({
      start: from,
      end: to,
      periods: [period("online", from, to)],
    })
  );
  expect(rows.map((row) => row.date.getDate())).toEqual([30, 1, 2, 3, 4, 5, 6]);
  expect(rows[4].online).toBe(10 * 3600000);
  expect(rows[5].observed).toBe(false);
});

it("keeps the repeated hour ordered and preserves elapsed time on the November clock change", () => {
  const from = new Date("2026-11-01T00:00:00-07:00");
  const lost = new Date("2026-11-01T01:45:00-07:00");
  const back = new Date("2026-11-01T01:15:00-08:00");
  const to = new Date("2026-11-01T03:00:00-08:00");
  const rows = presenceByDay(
    summarizePresence({
      start: startOfWeek(from),
      end: to,
      periods: [
        period("online", from, lost),
        period("offline", lost, back),
        period("online", back, to),
      ],
    })
  );
  const intervals = rows.flatMap((row) => row.intervals);
  const outages = intervals.filter((item) => item.state === "offline");
  expect(outages.reduce((sum, item) => sum + item.elapsed, 0)).toEqual(30 * 60_000);
  for (const { intervals } of rows) {
    intervals.forEach((item, index) => {
      expect(item.width).toBeGreaterThan(0);
      if (index > 0) {
        const previous = intervals[index - 1];
        expect(previous.offset + previous.width).toBeCloseTo(item.offset);
      }
    });
  }
});
