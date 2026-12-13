import type { ConfigurationParameter } from "@saltbox/saltbox-core-api-client";
import {
  DATETIME_FORMAT_FULL,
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
    // All keys come from the Bridge allowlist. JSON scalars preserve types in YAML.
    for (const row of entries)
      lines.push("  " + row.name + ": " + JSON.stringify(row.values[source]));
  }
  return lines.join("\n");
}

export function formatValue(value: unknown) {
  return value === undefined ? "—" : String(value);
}
