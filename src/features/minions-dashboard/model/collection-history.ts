import dayjs from "dayjs";
import "dayjs/locale/ru";
import timezone from "dayjs/plugin/timezone";
import utc from "dayjs/plugin/utc";

dayjs.extend(utc);
dayjs.extend(timezone);

export const HISTORY_INTERVALS = ["hour", "day", "week", "month"] as const;
export const HISTORY_RECENT_DAYS = [1, 7, 30] as const;
export const HISTORY_MAX_POINTS = 1000;

export type HistoryInterval = (typeof HISTORY_INTERVALS)[number];

export type CollectionHistorySettings = (
  | { from: string; to?: string; recentDays?: never }
  | { recentDays: (typeof HISTORY_RECENT_DAYS)[number]; from?: never; to?: never }
) & {
  interval: HistoryInterval;
};

export type CollectionHistoryQuery = {
  from: string;
  to: string;
  interval: HistoryInterval;
  timezone: string;
};

export type CollectionHistoryResponse = {
  interval: HistoryInterval;
  timezone: string;
  history_from: string | null;
  points: Array<{ timestamp: string; count: number | null }>;
};

export type HistorySettingsError =
  | "start-required"
  | "invalid-range"
  | "future-range"
  | "too-many-points";

export const getCollectionHistorySummary = (response: CollectionHistoryResponse | null) => {
  const startCount = response?.points[0]?.count ?? null;
  const endCount = response?.points.at(-1)?.count ?? null;
  const change = startCount !== null && endCount !== null ? endCount - startCount : null;
  return {
    startCount,
    endCount,
    change,
    changeRatio: change !== null && startCount > 0 ? change / startCount : null,
  };
};

export const createDefaultHistorySettings = (): CollectionHistorySettings => ({
  recentDays: 30,
  interval: "day",
});

export const normalizeHistorySettings = (
  settings: CollectionHistorySettings | undefined
): CollectionHistorySettings => {
  if (!settings || !HISTORY_INTERVALS.includes(settings.interval)) {
    return createDefaultHistorySettings();
  }
  const { from, to, interval, recentDays } = settings;
  if (recentDays !== undefined) {
    return HISTORY_RECENT_DAYS.includes(recentDays)
      ? { recentDays, interval }
      : createDefaultHistorySettings();
  }
  if (!Number.isFinite(Date.parse(from))) {
    return createDefaultHistorySettings();
  }
  if (to === undefined) {
    return { from, interval };
  }
  if (!Number.isFinite(Date.parse(to)) || Date.parse(from) >= Date.parse(to)) {
    return createDefaultHistorySettings();
  }
  return { from, to, interval };
};

export const resolveHistoryQuery = (
  settings: CollectionHistorySettings,
  timezone: string,
  now: number
): CollectionHistoryQuery => {
  const { from, to, interval, recentDays } = settings;
  if (recentDays !== undefined) {
    const end = dayjs(now);
    return {
      from: end.subtract(recentDays, "day").toISOString(),
      to: end.toISOString(),
      interval,
      timezone,
    };
  }
  return { from, to: to ?? new Date(now).toISOString(), interval, timezone };
};

// Include the selected boundaries and calendar boundaries between them.
export const getHistoryTimestamps = (query: CollectionHistoryQuery): number[] => {
  const from = Date.parse(query.from);
  const to = Date.parse(query.to);
  if (!Number.isFinite(from) || !Number.isFinite(to) || from >= to) {
    throw new RangeError("invalid-range");
  }
  if (!HISTORY_INTERVALS.includes(query.interval)) {
    throw new RangeError("invalid-interval");
  }

  const start = dayjs.utc(from).tz(query.timezone);
  let wall = dayjs
    .utc(start.format("YYYY-MM-DD"))
    .startOf(query.interval === "month" ? "month" : "day");
  if (query.interval === "week") {
    wall = wall.subtract((start.day() + 6) % 7, "day");
  }
  let boundary =
    query.interval === "hour"
      ? start.startOf("hour").valueOf()
      : dayjs.tz(wall.format("YYYY-MM-DD HH:mm:ss"), query.timezone).valueOf();
  const timestamps = [from];

  while (boundary < to) {
    if (boundary > from) {
      timestamps.push(boundary);
      if (timestamps.length >= HISTORY_MAX_POINTS) {
        throw new RangeError("too-many-points");
      }
    }
    if (query.interval === "hour") {
      boundary += 60 * 60 * 1000;
    } else {
      wall = wall.add(1, query.interval);
      // Recalculate the offset for each calendar boundary (including DST changes).
      boundary = dayjs.tz(wall.format("YYYY-MM-DD HH:mm:ss"), query.timezone).valueOf();
    }
  }
  timestamps.push(to);
  return timestamps;
};

export const getHistoryQueryError = (
  query: CollectionHistoryQuery,
  now: number
): HistorySettingsError | null => {
  if (Date.parse(query.from) > now || Date.parse(query.to) > now) {
    return "future-range";
  }
  try {
    getHistoryTimestamps(query);
    return null;
  } catch (error) {
    return error instanceof RangeError && error.message === "too-many-points"
      ? "too-many-points"
      : "invalid-range";
  }
};

export const getHistorySettingsError = (
  settings: CollectionHistorySettings,
  timezone: string
): HistorySettingsError | null => {
  if (settings.recentDays === undefined && !settings.from) {
    return "start-required";
  }
  const now = Date.now();
  return getHistoryQueryError(resolveHistoryQuery(settings, timezone, now), now);
};
