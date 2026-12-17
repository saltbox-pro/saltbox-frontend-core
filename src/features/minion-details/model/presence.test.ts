import type { History, Period } from "@saltbox/saltbox-core-api-client";

import {
  formatPresenceRange,
  presenceByDay,
  presenceWindow,
  presenceSeconds,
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
  const start = new Date(2026, 11, 12);
  const end = shiftDay(start, 1);
  const first = new Date(2026, 11, 12, 14, 25, 41, 304);
  const lost = new Date(2026, 11, 12, 14, 32, 41, 509);
  const returned = new Date(2026, 11, 12, 14, 33, 0, 622);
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
  const summary = summarizePresence(history);
  const { totals } = summary;
  expect(totals.offline).toBe(19_113);
  expect(totals.unknown).toBe(first.getTime() - start.getTime());
  expect(totals.online + totals.offline + totals.unknown).toBe(86_400_000);
  const day = presenceByDay(summary)[0];
  expect(day.intervals[2].width).toBeCloseTo((19_113 / 86_400_000) * 100, 8);
  expect(day.intervals[3].offset + day.intervals[3].width).toBeCloseTo(100);
});

it.each([[], [period("unknown", start, end)]].map((periods) => ({ periods })))(
  "does not infer an outage when there is no data",
  ({ periods }) => {
    const { totals } = summarizePresence({ start, end, periods });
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
  expect(result.end).toEqual(actualEnd);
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

it("keeps milliseconds without adding offsets on an ordinary day", () => {
  const from = new Date(2026, 0, 15, 11, 12, 13, 14);
  const to = new Date(2026, 0, 15, 11, 12, 14, 15);
  expect(formatPresenceRange(from, to)).toBe("15.01.2026 11:12:13.014 – 15.01.2026 11:12:14.015");
});

if (Intl.DateTimeFormat().resolvedOptions().timeZone === "America/Los_Angeles") {
  it("distinguishes both copies of the repeated hour even within one offset", () => {
    const at = (time: string, offset: string) => new Date(`2026-11-01T01:${time}:00${offset}`);
    for (const offset of ["-07:00", "-08:00"]) {
      expect(formatPresenceRange(at("10", offset), at("20", offset))).toBe(
        `01.11.2026 01:10:00.000 ${offset} – 01.11.2026 01:20:00.000 ${offset}`
      );
    }
    expect(formatPresenceRange(at("45", "-07:00"), at("15", "-08:00"))).toBe(
      "01.11.2026 01:45:00.000 -07:00 – 01.11.2026 01:15:00.000 -08:00"
    );
  });
}

it("preserves short outages and uses compact day totals and rounded week totals", () => {
  expect(presenceSeconds(345, "day")).toBe(0.345);
  expect(presenceSeconds(345, "week")).toBe(0.345);
  expect(presenceSeconds(19113, "interval")).toBe(19.113);
  expect(presenceSeconds(19600, "day")).toBe(20);
  expect(presenceSeconds(79900, "day")).toBe(60);
  expect(presenceSeconds(79900, "week")).toBe(80);
});
