import type { ConfigurationParameter } from "@saltbox/saltbox-core-api-client";
import { InputNumber, Select, Switch, Flex, Checkbox, Typography } from "antd";
import { useTranslation } from "react-i18next";

import { fieldKey, invalidValue, numericDraft, type Value } from "../helpers/editor";

type Props = { row: ConfigurationParameter; value: Value; onChange: (value: Value) => void };
export function ConfigurationInput({ row, value, onChange }: Props) {
  const { t } = useTranslation(undefined, { keyPrefix: "configuration" });
  const label = fieldKey(row);
  const invalid = invalidValue(row, value);
  if (row.kind === "boolean")
    return <Switch aria-label={label} checked={value === true} onChange={onChange} />;
  if (row.kind === "string")
    return (
      <Select
        aria-label={label}
        style={{ width: "100%" }}
        value={value === null ? "null" : String(value)}
        options={[...row.options, ...(row.nullable ? ["null"] : [])].map((item) => ({
          label: item === "null" && row.name === "log_level_logfile" ? t("inheritedLog") : item,
          value: item,
        }))}
        onChange={(option) => onChange(option === "null" ? null : option)}
      />
    );
  return (
    <Flex
      vertical={!row.nullable}
      align={row.nullable ? "center" : undefined}
      gap={row.nullable ? "small" : 4}
    >
      <InputNumber
        style={{ width: "100%", minWidth: 0 }}
        aria-label={label}
        aria-invalid={invalid}
        status={invalid ? "error" : undefined}
        value={typeof value === "boolean" || typeof value === "symbol" ? null : value}
        disabled={row.nullable && value === null}
        parser={(raw) => raw ?? ""}
        onInput={(raw) => onChange(numericDraft(raw))}
        onStep={(next) => onChange(numericDraft(String(next)))}
        changeOnBlur={false}
      />
      {invalid && row.name === "loop_interval" && (
        <Typography.Text type="danger" role="alert">
          {t("invalidInterval", { maximum: row.maximum })}
        </Typography.Text>
      )}
      {row.nullable && (
        <Checkbox
          style={{ whiteSpace: "nowrap" }}
          checked={value === null}
          onChange={(e) => onChange(e.target.checked ? null : 0)}
        >
          {t("unset")}
        </Checkbox>
      )}
    </Flex>
  );
}
