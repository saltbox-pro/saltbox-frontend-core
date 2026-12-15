import type { ConfigurationParameter } from "@saltbox/saltbox-core-api-client";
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

export function asYaml(parameters: ConfigurationParameter[], source: "running" | "saved") {
  const lines: string[] = [];
  for (const section of ["salt", "bridge"]) {
    const entries = parameters.filter((row) => row.section === section && source in row.values);
    if (!entries.length) continue;
    lines.push(section + ":");
    // Additional values already contain JSON, including quoted strings and explicit null.
    for (const row of entries)
      lines.push(
        "  " +
          (/^(yes|no|true|false|on|off|null)$/i.test(row.name)
            ? JSON.stringify(row.name)
            : row.name) +
          ": " +
          (row.kind === "custom" ? String(row.values[source]) : JSON.stringify(row.values[source]))
      );
  }
  return lines.join("\n");
}

export function formatValue(value: unknown) {
  return value === undefined ? EMPTY_VALUE : String(value);
}

export function visibleOperation(
  operation: { result: string; requested_at: string },
  suppressSuccess: boolean,
  showPending: boolean
) {
  if (!["saved", "applied"].includes(operation.result)) return true;
  if (suppressSuccess || (showPending && operation.result === "saved")) return false;
  return Date.now() - Date.parse(operation.requested_at) < 60000;
}
