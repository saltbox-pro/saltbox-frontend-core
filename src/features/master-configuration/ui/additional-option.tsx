import type { OptionHint } from "@saltbox/saltbox-core-api-client";
import { Modal } from "@saltbox/saltbox-frontend-common";
import { AutoComplete, Flex, Input, Select, Typography } from "antd";
import clsx from "clsx";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import {
  additionalType,
  encodeOption,
  initialText,
  invalidOptionName,
  kinds,
} from "../helpers/additional";

import styles from "./configuration.module.css";
import { ParameterHint } from "./parameter-hint";

type Props = {
  catalog: Record<string, OptionHint>;
  used: Set<string>;
  initial?: { name: string; encoded: string };
  open: boolean;
  close: () => void;
  clear: () => void;
  save: (name: string, value: string) => void;
};

export function AdditionalOption({ catalog, used, initial, open, close, clear, save }: Props) {
  const { t } = useTranslation(undefined, { keyPrefix: "configuration" });
  const { t: tCommon } = useTranslation("common");
  const [name, setName] = useState(initial?.name ?? "");
  const [kind, setKind] = useState(() => additionalType(initial?.encoded));
  const [text, setText] = useState(() => initialText(initial?.encoded));
  const hint = Object.hasOwn(catalog, name) ? catalog[name] : undefined;
  const duplicate = !initial && used.has(name);
  const invalidName = invalidOptionName(name);
  const selected = !invalidName && !duplicate;
  const structured = kind === "array" || kind === "object";
  const encoded = encodeOption(kind, text);
  const disabled = !selected || encoded === undefined;
  const handleKindChange = (next: string) => {
    setKind(next);
    setText(next === "boolean" ? "false" : next === "array" ? "[]" : next === "object" ? "{}" : "");
  };
  const handleNameChange = (next: string) => {
    setName(next);
    if (Object.hasOwn(catalog, next)) {
      const option = catalog[next];
      const preset = option.default_json ?? undefined;
      const presetKind = additionalType(preset);
      if (preset !== undefined && option.kinds.includes(presetKind)) {
        setKind(presetKind);
        setText(initialText(preset));
      } else handleKindChange(option.kinds[0]);
    }
  };
  return (
    <Modal
      title={t(initial ? "editOptionTitle" : "addOptionTitle")}
      open={open}
      onCancel={close}
      afterClose={clear}
      okText={tCommon(initial ? "actions.confirm" : "actions.add")}
      cancelText={tCommon("actions.cancel")}
      okButtonProps={{ disabled }}
      onOk={() => {
        if (!disabled) save(name, encoded);
      }}
    >
      <Flex vertical gap="middle">
        <Flex vertical gap={4}>
          <span>
            <label htmlFor="option-name">{t("optionName")}</label>
            <ParameterHint
              field={t("optionName")}
              description={t("nameHelp")}
              warning={selected ? t("risks.custom") : undefined}
            />
          </span>
          <AutoComplete
            id="option-name"
            placeholder={t("chooseName")}
            value={name}
            onChange={handleNameChange}
            disabled={!!initial}
            status={name && (invalidName || duplicate) ? "error" : undefined}
            options={Object.keys(catalog)
              .filter((k) => !used.has(k) && k.includes(name))
              .sort()
              .map((value) => ({ value }))}
          />
          {name && (duplicate || invalidName) && (
            <Typography.Text type="danger">
              {t(duplicate ? "duplicate" : "restricted")}
            </Typography.Text>
          )}
          {selected && (
            <Typography.Text type={hint ? "secondary" : "warning"} aria-live="polite">
              {hint
                ? t("catalogHelp." + name, { defaultValue: t("noDescription") })
                : t("unknownOption")}
            </Typography.Text>
          )}
        </Flex>
        <div className={clsx(!structured && styles.optionFields)}>
          <Flex vertical gap={4}>
            <span>
              <label htmlFor="option-kind">{t("kind")}</label>
              <ParameterHint field={t("kind")} description={t("kindHelp")} />
            </span>
            <Select
              id="option-kind"
              value={kind}
              disabled={hint?.kinds.length === 1}
              onChange={handleKindChange}
              options={(hint?.kinds ?? kinds).map((value) => ({
                value,
                label: t("kinds." + value),
              }))}
            />
          </Flex>
          {kind === "null" ? (
            <Typography.Text type="secondary">{t("nullHelp")}</Typography.Text>
          ) : (
            <Flex vertical gap={4} style={structured ? { marginTop: 16 } : undefined}>
              <span>
                <label htmlFor="option-value">
                  {t("value")}
                  {structured ? " (YAML)" : ""}
                </label>
                <ParameterHint field={t("value")} description={t("valueHelp")} />
              </span>
              {kind === "boolean" ? (
                <Select
                  id="option-value"
                  value={text}
                  onChange={setText}
                  options={["true", "false"].map((value) => ({ value }))}
                />
              ) : (
                <Input.TextArea
                  id="option-value"
                  value={text}
                  autoSize={{ minRows: structured ? 5 : 1, maxRows: 10 }}
                  maxLength={16384}
                  onChange={(event) => setText(event.target.value)}
                  status={encoded === undefined ? "error" : undefined}
                />
              )}
              {encoded === undefined && (
                <Typography.Text type="danger">{t("invalidOption")}</Typography.Text>
              )}
            </Flex>
          )}
        </div>
        <Flex vertical gap={4}>
          {hint?.default_json != null && (
            <Typography.Text type="secondary">
              {t("defaultValue")} <code>{hint.default_json}</code>
            </Typography.Text>
          )}
          <Typography.Text type="secondary">{t("auditNote")}</Typography.Text>
        </Flex>
      </Flex>
    </Modal>
  );
}
