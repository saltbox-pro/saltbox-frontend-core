import {
  ApiOutlined,
  DatabaseOutlined,
  DeleteOutlined,
  EditOutlined,
  UndoOutlined,
} from "@ant-design/icons";
import type { ConfigurationParameter } from "@saltbox/saltbox-core-api-client";
import { FastTable, SearchHighlightText } from "@saltbox/saltbox-frontend-common";
import { createColumnHelper } from "@tanstack/react-table";
import { Button, Flex, Typography } from "antd";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import { descriptionKey, risk } from "../helpers/additional";
import {
  RESET,
  fieldKey,
  parameterValue,
  storedValue,
  type Changes,
  type Value,
} from "../helpers/editor";

import { ConfigurationInput } from "./configuration-input";
import styles from "./configuration.module.css";
import { ParameterHint } from "./parameter-hint";
import { PendingIndicator } from "./pending-indicator";

const parameterColumn = createColumnHelper<ConfigurationParameter>();

type Props = {
  draft?: Changes;
  change: (key: string, value: Value | undefined) => void;
  section: ConfigurationParameter["section"];
  group: string;
  edit: (name: string, encoded: string) => void;
  version: string | null | undefined;
  entries: ConfigurationParameter[];
  searchQuery: string;
};

export function ParameterGroup({
  group,
  edit,
  section,
  version,
  entries,
  draft,
  change,
  searchQuery,
}: Props) {
  const { t } = useTranslation(undefined, { keyPrefix: "configuration" });
  const { t: tCommon } = useTranslation("common");
  const title = section === "salt" ? "Salt Master · " + t("groups." + group) : "Bridge";
  const columns = useMemo(
    () => [
      parameterColumn.accessor("name", {
        header: () => (
          <Flex align="center" gap="small">
            {section === "salt" ? <DatabaseOutlined /> : <ApiOutlined />}
            {title}
            <Typography.Text type="secondary">{version}</Typography.Text>
          </Flex>
        ),
        cell: ({ row: { original } }) => {
          const { name, kind } = original;
          const warning = risk(original);
          const label = kind === "custom" ? name : t("labels." + name, { defaultValue: name });
          const highlightedLabel = <SearchHighlightText text={label} query={searchQuery} />;
          return (
            <Flex align="center" gap="small" wrap>
              <span className={styles.customValue}>
                {kind === "custom" ? <code>{highlightedLabel}</code> : highlightedLabel}
                <ParameterHint
                  field={label}
                  description={t(descriptionKey(original), { defaultValue: t("noDescription") })}
                  warning={warning && t("risks." + warning)}
                />
              </span>
              {kind !== "custom" && (
                <code className={styles.key}>
                  <SearchHighlightText text={name} query={searchQuery} />
                </code>
              )}
            </Flex>
          );
        },
        meta: { width: "68%", ellipsis: false, columnTitle: title },
      }),
      parameterColumn.display({
        id: "value",
        header: t("value"),
        cell: ({ row: { original: row } }) => {
          const key = fieldKey(row);
          const { current, text } = parameterValue(row, draft, t);
          const highlightedValue = <SearchHighlightText text={text} query={searchQuery} />;
          if (row.kind === "custom")
            return (
              <Flex gap="small" align="center" wrap>
                {current === null || current === RESET ? (
                  <Typography.Text type="secondary">{highlightedValue}</Typography.Text>
                ) : (
                  <code className={styles.customValue}>{highlightedValue}</code>
                )}
                {draft && row.editable && typeof current === "string" && (
                  <>
                    <Button
                      size="small"
                      aria-label={t("editOption") + " " + row.name}
                      icon={<EditOutlined />}
                      onClick={() => edit(row.name, current)}
                    />
                    <Button
                      size="small"
                      aria-label={t("removeOption") + " " + row.name}
                      icon={<DeleteOutlined />}
                      onClick={() => change(key, row.managed ? RESET : undefined)}
                    />
                  </>
                )}
                {draft && key in draft && (
                  <Button
                    size="small"
                    aria-label={tCommon("actions.cancel") + " " + row.name}
                    icon={<UndoOutlined />}
                    onClick={() => change(key, undefined)}
                  />
                )}
                {row.pending && <PendingIndicator running={row.values.running} />}
              </Flex>
            );
          return (
            <Flex align="center" gap="small">
              {draft && row.editable && current !== RESET ? (
                <ConfigurationInput
                  row={row}
                  value={current}
                  onChange={(value) => change(key, value)}
                />
              ) : (
                <code>{highlightedValue}</code>
              )}
              {draft && row.editable && row.managed && (
                <Button
                  size="small"
                  aria-label={
                    (current === RESET ? tCommon("actions.cancel") : t("removeOption")) +
                    " " +
                    row.name
                  }
                  icon={current === RESET ? <UndoOutlined /> : <DeleteOutlined />}
                  onClick={() => change(key, current === RESET ? undefined : RESET)}
                />
              )}
              {row.pending && <PendingIndicator running={row.values.running} />}
            </Flex>
          );
        },
        meta: { width: "32%", minWidth: 180, ellipsis: false },
      }),
    ],
    [section, title, version, t, tCommon, change, draft, edit, searchQuery]
  );

  return (
    <FastTable.Provider>
      <FastTable.Listed<ConfigurationParameter>
        tableId={"core-master-configuration-" + group}
        columns={columns}
        data={entries}
        getRowId={fieldKey}
        isRowActive={(row) =>
          !!draft && fieldKey(row) in draft && draft[fieldKey(row)] !== storedValue(row)
        }
        hideFooter
        enableColumnSettings={false}
      />
    </FastTable.Provider>
  );
}
