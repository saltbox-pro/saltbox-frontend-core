import type {
  ConfigurationParameter,
  ConfigurationPatch,
  ConfigurationUpdate,
} from "@saltbox/saltbox-core-api-client";

export type Value = string | number | boolean | null;
export type Changes = Record<string, Value>;
export type Action = ConfigurationUpdate["action"];
export const fieldKey = (row: ConfigurationParameter) => row.section + "." + row.name;

// Bridge can report a runtime default without an explicit entry in its file.
export function storedValue(row: ConfigurationParameter) {
  return ("saved" in row.values ? row.values.saved : row.values.running) as Value;
}

export function changedFields(
  rows: ConfigurationParameter[],
  draft: Changes
): ConfigurationPatch[] {
  return rows.flatMap((row) => {
    const key = fieldKey(row);
    if (!(key in draft) || draft[key] === storedValue(row)) return [];
    return [
      { section: row.section, name: row.name, value: draft[key] as ConfigurationPatch["value"] },
    ];
  });
}
export function invalidValue(row: ConfigurationParameter, value: Value) {
  // An existing fractional interval must not prevent editing a different setting.
  if (value === storedValue(row)) return false;
  if (value === null) return !row.nullable;
  if (row.kind === "boolean") return typeof value !== "boolean";
  if (row.kind === "string") return typeof value !== "string" || !row.options.includes(value);
  return (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    (row.kind === "integer" && !Number.isSafeInteger(value)) ||
    (row.minimum != null && value < row.minimum) ||
    (row.maximum != null && value > row.maximum)
  );
}

export function preview(rows: ConfigurationParameter[], draft: Changes, action: Action) {
  return rows.flatMap((row) => {
    const key = fieldKey(row);
    const saved = storedValue(row);
    const running = row.values.running;
    const after = key in draft ? draft[key] : saved;
    const before =
      action === "save" || (action === "save_apply" && after === running) ? saved : running;
    return action === "rollback" || before === after || after === undefined
      ? []
      : [{ key, before, after }];
  });
}
