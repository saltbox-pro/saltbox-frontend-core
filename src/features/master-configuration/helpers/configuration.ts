import {
  DATETIME_FORMAT_FULL,
  EMPTY_VALUE,
  formatTimeByUserTZ,
  parseApiDatetime,
} from "@saltbox/saltbox-frontend-common";

export function formatTime(value: string, timeZone?: string) {
  const date = parseApiDatetime(value);
  if (timeZone) {
    try {
      return date.tz(timeZone).format(DATETIME_FORMAT_FULL);
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
    }
  }
  return formatTimeByUserTZ(date);
}

export function formatValue(value: unknown) {
  return value === undefined ? EMPTY_VALUE : String(value);
}

export function isPendingOperation(result?: string) {
  return result === "sending" || result === "unknown" || result === "restarting";
}

export function isSuccessfulOperation(result?: string) {
  return result === "saved" || result === "applied";
}

export function successDeadline(requestedAt: string) {
  return parseApiDatetime(requestedAt).valueOf() + 60000;
}

export function visibleOperation(result: string, suppressSuccess: boolean, showPending: boolean) {
  if (!isSuccessfulOperation(result)) return true;
  return !suppressSuccess && !(showPending && result === "saved");
}
