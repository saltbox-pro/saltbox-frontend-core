import type {
  ConfigurationParameter,
  ConfigurationPatch,
  ConfigurationUpdate,
} from "@saltbox/saltbox-core-api-client";

import { formatValue } from "./configuration";
import { encodeNumber } from "./option-encoding";

export const RESET = Symbol("remove override");
export type Value = string | number | boolean | null | typeof RESET;
export type Changes = Record<string, Value>;
export type Action = ConfigurationUpdate["action"];
export const fieldKey = (row: ConfigurationParameter) => row.section + "." + row.name;

export function draftRows(rows: ConfigurationParameter[], draft: Changes) {
  const keys = new Set(rows.map(fieldKey));
  const added = Object.keys(draft)
    .filter((key) => key.startsWith("salt.") && !keys.has(key) && draft[key] !== null)
    .map<ConfigurationParameter>((key) => ({
      section: "salt",
      name: key.slice(5),
      kind: "custom",
      options: [],
      nullable: true,
      minimum: null,
      maximum: null,
      pending: false,
      managed: false,
      editable: true,
      values: {},
    }));
  return [...added, ...rows];
}

// Bridge can report a runtime default without an explicit entry in its file.
export function storedValue(row: ConfigurationParameter) {
  if (row.kind === "custom") return (row.values.saved ?? null) as Value;
  return ("saved" in row.values ? row.values.saved : row.values.running) as Value;
}

export function parameterValue(
  row: ConfigurationParameter,
  draft: Changes | undefined,
  translate: (key: "removed" | "inheritedLog") => string
) {
  const key = fieldKey(row);
  const current = draft && key in draft ? draft[key] : storedValue(row);
  const text =
    current === RESET || (current === null && row.kind === "custom")
      ? translate("removed")
      : current === null && row.name === "log_level_logfile"
        ? translate("inheritedLog")
        : formatValue(current);
  return { current, text } as const;
}

export function changedFields(
  rows: ConfigurationParameter[],
  draft: Changes
): ConfigurationPatch[] {
  return rows.flatMap((row) => {
    const key = fieldKey(row);
    if (!row.editable || !(key in draft) || draft[key] === storedValue(row)) return [];
    const value = draft[key];
    if (value === RESET && !row.managed) return [];
    return [
      {
        section: row.section,
        name: row.name,
        ...(row.kind === "custom" ? { custom: true } : {}),
        ...(value === RESET ? { reset: true, value: null } : { value }),
      },
    ];
  });
}

// Invalid text stays in the draft so filtering cannot restore a previous valid number.
export function numericDraft(raw: string) {
  try {
    return Number(encodeNumber(raw, false));
  } catch {
    return raw;
  }
}

export function invalidValue(row: ConfigurationParameter, value: Value) {
  if (value === RESET) return !row.editable || !row.managed;
  // An existing fractional interval must not prevent editing a different setting.
  if (row.kind === "custom") return value !== null && typeof value !== "string";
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
    if (!row.pending && (!(key in draft) || draft[key] === saved)) return [];
    const running = row.values.running;
    const after = key in draft ? draft[key] : saved;
    const before =
      action === "save" || (action === "save_apply" && after === running) ? saved : running;
    if (before === after || after === undefined) return [];
    return [{ key, before: row.kind === "custom" && before === null ? undefined : before, after }];
  });
}
