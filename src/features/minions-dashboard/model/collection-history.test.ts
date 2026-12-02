import {
  CollectionHistoryQuery,
  CollectionHistoryResponse,
  getCollectionHistorySummary,
  getHistoryQueryError,
  getHistorySettingsError,
  getHistoryTimestamps,
  HISTORY_MAX_POINTS,
  resolveHistoryQuery,
} from "./collection-history";

const query = (values: Partial<CollectionHistoryQuery> = {}): CollectionHistoryQuery => ({
  from: "2026-11-01T00:00:00Z",
  to: "2026-11-03T00:00:00Z",
  interval: "day",
  timezone: "UTC",
  ...values,
});

const timestamps = (values: Partial<CollectionHistoryQuery>) =>
  getHistoryTimestamps(query(values)).map((value) => new Date(value).toISOString());

describe("collection history periods", () => {
  const firstLoad = Date.parse("2026-02-01T10:15:34.123Z");
  const nextLoad = Date.parse("2026-02-02T11:25:43.321Z");
  const from = "2026-01-01T00:00:00.000Z";

  it("keeps both boundaries of a fixed period across loads", () => {
    const settings = { from, to: "2026-01-02T00:00:00.000Z", interval: "day" as const };
    expect(resolveHistoryQuery(settings, "UTC", firstLoad)).toEqual({
      ...settings,
      timezone: "UTC",
    });
    expect(resolveHistoryQuery(settings, "UTC", nextLoad)).toEqual({
      ...settings,
      timezone: "UTC",
    });
  });

  it("moves only the end of an open period and checks its point limit at load time", () => {
    const settings = { from, interval: "hour" as const };
    const firstQuery = resolveHistoryQuery(settings, "UTC", firstLoad);
    const nextQuery = resolveHistoryQuery(settings, "UTC", nextLoad + 30 * 86400000);
    expect(firstQuery).toMatchObject({ from, to: "2026-02-01T10:15:34.123Z" });
    expect(nextQuery).toMatchObject({ from, to: "2026-03-04T11:25:43.321Z" });
    expect(getHistoryQueryError(firstQuery, firstLoad)).toBeNull();
    expect(getHistoryQueryError(nextQuery, nextLoad + 30 * 86400000)).toBe("too-many-points");
  });

  it.each([1, 7, 30] as const)("moves both boundaries of a %i-day preset", (recentDays) => {
    for (const now of [firstLoad, nextLoad]) {
      expect(resolveHistoryQuery({ recentDays, interval: "day" }, "UTC", now)).toEqual({
        from: new Date(now - recentDays * 86400000).toISOString(),
        to: new Date(now).toISOString(),
        interval: "day",
        timezone: "UTC",
      });
    }
  });
});

describe("collection history sampling", () => {
  it("includes partial range boundaries and aligns days in the user's time zone", () => {
    expect(
      timestamps({
        from: "2026-11-01T09:30:00+05:00",
        to: "2026-11-03T12:00:00+05:00",
        timezone: "Asia/Yekaterinburg",
      })
    ).toEqual([
      "2026-11-01T04:30:00.000Z",
      "2026-11-01T19:00:00.000Z",
      "2026-11-02T19:00:00.000Z",
      "2026-11-03T07:00:00.000Z",
    ]);
  });

  it("uses Mondays for weekly boundaries", () => {
    expect(
      timestamps({
        from: "2026-11-01T12:00:00Z",
        to: "2026-11-10T12:00:00Z",
        interval: "week",
      })
    ).toEqual([
      "2026-11-01T12:00:00.000Z",
      "2026-11-02T00:00:00.000Z",
      "2026-11-09T00:00:00.000Z",
      "2026-11-10T12:00:00.000Z",
    ]);
  });

  it("uses calendar months including leap February", () => {
    expect(
      timestamps({
        from: "2024-01-31T12:00:00Z",
        to: "2024-03-02T12:00:00Z",
        interval: "month",
      })
    ).toEqual([
      "2024-01-31T12:00:00.000Z",
      "2024-02-01T00:00:00.000Z",
      "2024-03-01T00:00:00.000Z",
      "2024-03-02T12:00:00.000Z",
    ]);
  });

  it("recalculates daily offsets across daylight saving time", () => {
    expect(
      timestamps({
        from: "2026-03-28T00:00:00+01:00",
        to: "2026-03-31T00:00:00+02:00",
        timezone: "Europe/Berlin",
      })
    ).toEqual([
      "2026-03-27T23:00:00.000Z",
      "2026-03-28T23:00:00.000Z",
      "2026-03-29T22:00:00.000Z",
      "2026-03-30T22:00:00.000Z",
    ]);
  });

  it("keeps hourly samples ordered across the repeated DST hour", () => {
    expect(
      timestamps({
        from: "2026-10-25T00:00:00Z",
        to: "2026-10-25T03:00:00Z",
        interval: "hour",
        timezone: "Europe/Berlin",
      })
    ).toEqual([
      "2026-10-25T00:00:00.000Z",
      "2026-10-25T01:00:00.000Z",
      "2026-10-25T02:00:00.000Z",
      "2026-10-25T03:00:00.000Z",
    ]);
  });

  it("validates equal or reversed boundaries and enforces a point limit", () => {
    expect(getHistorySettingsError(query({ to: "2026-11-01T00:00:00Z" }), "UTC")).toBe(
      "invalid-range"
    );
    expect(getHistorySettingsError(query({ to: "2026-10-01T00:00:00Z" }), "UTC")).toBe(
      "invalid-range"
    );
    const from = "2026-01-01T00:00:00Z";
    const to = new Date(Date.parse(from) + (HISTORY_MAX_POINTS - 1) * 3600000).toISOString();
    expect(getHistoryTimestamps(query({ from, to, interval: "hour" }))).toHaveLength(
      HISTORY_MAX_POINTS
    );
    expect(
      getHistorySettingsError(query({ from, to: "2026-03-01T00:00:00Z", interval: "hour" }), "UTC")
    ).toBe("too-many-points");
  });
});

describe("collection history summary", () => {
  const response = (start: number | null, end: number | null): CollectionHistoryResponse => ({
    interval: "day",
    timezone: "UTC",
    history_from: "2026-01-01T00:00:00Z",
    points: [
      { timestamp: "2026-11-01T00:00:00Z", count: start },
      { timestamp: "2026-11-02T00:00:00Z", count: 500 },
      { timestamp: "2026-11-03T00:00:00Z", count: end },
    ],
  });

  it.each([
    [100, 125, 25, 0.25],
    [100, 80, -20, -0.2],
    [0, 25, 25, null],
    [0, 0, 0, null],
    [null, 125, null, null],
    [100, null, null, null],
  ])("compares endpoints %s → %s without summing snapshots", (start, end, change, changeRatio) => {
    expect(getCollectionHistorySummary(response(start, end))).toEqual({
      startCount: start,
      endCount: end,
      change,
      changeRatio,
    });
  });

  it("does not invent metrics before observations are loaded", () => {
    expect(getCollectionHistorySummary(null)).toEqual({
      startCount: null,
      endCount: null,
      change: null,
      changeRatio: null,
    });
  });
});
