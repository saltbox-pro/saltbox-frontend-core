import {
  ClockCircleOutlined,
  SearchOutlined,
  DatabaseOutlined,
  ApiOutlined,
} from "@ant-design/icons";
import type {
  ConfigurationParameter,
  MasterConfigurationView,
} from "@saltbox/saltbox-core-api-client";
import { CopyToClipboardButton, FastTable } from "@saltbox/saltbox-frontend-common";
import { createColumnHelper } from "@tanstack/react-table";
import { Button, Empty, Flex, Input, Radio, Tooltip, Typography } from "antd";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { asYaml, formatValue } from "../helpers/configuration";
import { fieldKey, storedValue, type Changes, type Value } from "../helpers/editor";

import { ConfigurationInput } from "./configuration-input";
import styles from "./configuration.module.css";

type Props = {
  data: MasterConfigurationView;
  yaml: boolean;
  draft?: Changes;
  change: (key: string, value: Value) => void;
};

const parameterColumn = createColumnHelper<ConfigurationParameter>();

type GroupProps = Pick<Props, "draft" | "change"> & {
  section: ConfigurationParameter["section"];
  version: string | null | undefined;
  entries: ConfigurationParameter[];
};

function ParameterGroup({ section, version, entries, draft, change }: GroupProps) {
  const { t } = useTranslation(undefined, { keyPrefix: "configuration" });
  const title = section === "salt" ? "Salt Master" : "Bridge";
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
        cell: ({ getValue }) => (
          <Flex align="center" gap="small" wrap>
            <span>{t("labels." + getValue(), { defaultValue: getValue() })}</span>
            <code className={styles.key}>{getValue()}</code>
          </Flex>
        ),
        meta: { width: "68%", ellipsis: false, columnTitle: title },
      }),
      parameterColumn.display({
        id: "value",
        header: t("value"),
        cell: ({ row: { original: row } }) => {
          const key = fieldKey(row);
          const saved = storedValue(row);
          return (
            <Flex align="center" gap="small">
              {draft ? (
                <ConfigurationInput
                  row={row}
                  value={key in draft ? draft[key] : saved}
                  onChange={(value) => change(key, value)}
                />
              ) : (
                <code>{formatValue(saved)}</code>
              )}
              {row.pending && <PendingIndicator running={row.values.running} />}
            </Flex>
          );
        },
        meta: { width: "32%", minWidth: 180, ellipsis: false },
      }),
    ],
    [section, title, version, t, change, draft]
  );

  return (
    <FastTable.Provider>
      <FastTable.Listed<ConfigurationParameter>
        tableId={"core-master-configuration-" + section}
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

export function ConfigurationValues({ data, yaml, draft, change }: Props) {
  const { t } = useTranslation(undefined, { keyPrefix: "configuration" });
  const [query, setQuery] = useState("");
  const [source, setSource] = useState<"running" | "saved">("running");
  const needle = query.trim().toLowerCase();
  const text = yaml ? asYaml(data.parameters, source) : "";
  const matches = text.split("\n").filter((line) => line.toLowerCase().includes(needle));
  const rows = useMemo(
    () =>
      data.parameters.filter((row) =>
        [row.name, t("labels." + row.name), storedValue(row)].some((value) =>
          String(value).toLowerCase().includes(needle)
        )
      ),
    [data.parameters, needle, t]
  );
  return (
    <>
      <Flex align="center" justify="space-between" gap="small" wrap>
        {yaml && (
          <Radio.Group value={source} onChange={(event) => setSource(event.target.value)}>
            <Radio.Button value="running">{t("running")}</Radio.Button>
            <Radio.Button value="saved">{t("saved")}</Radio.Button>
          </Radio.Group>
        )}
        <Flex align="center" gap="small" wrap>
          <Input
            className={styles.search}
            prefix={<SearchOutlined />}
            allowClear
            placeholder={t("search")}
            aria-label={t("search")}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {yaml && <CopyToClipboardButton text={text} title={t("copy")} />}
        </Flex>
      </Flex>
      {yaml ? (
        <>
          {needle && (
            <Typography.Text type="secondary">
              {t("matches", { total: matches.length })}
            </Typography.Text>
          )}
          <pre className={styles.yaml} key={source}>
            {text.split("\n").map((line, i) => {
              const index = needle ? line.toLowerCase().indexOf(needle) : -1;
              return (
                <div
                  key={line}
                  ref={(element) => {
                    if (element && needle && line === matches[0])
                      element.scrollIntoView({ block: "nearest" });
                  }}
                >
                  <span className={styles.number} aria-hidden>
                    {i + 1}
                  </span>
                  {index < 0 ? (
                    line
                  ) : (
                    <>
                      {line.slice(0, index)}
                      <mark>{line.slice(index, index + needle.length)}</mark>
                      {line.slice(index + needle.length)}
                    </>
                  )}
                </div>
              );
            })}
          </pre>
        </>
      ) : (
        <div className={styles.scroll}>
          {rows.length === 0 && <Empty description={t("empty")} />}
          {(["salt", "bridge"] as const).map((section) => {
            const entries = rows.filter((row) => row.section === section);
            return (
              entries.length > 0 && (
                <ParameterGroup
                  key={section}
                  section={section}
                  entries={entries}
                  version={section === "salt" ? data.salt_version : data.bridge_version}
                  draft={draft}
                  change={change}
                />
              )
            );
          })}
        </div>
      )}
    </>
  );
}

function PendingIndicator({ running }: { running: unknown }) {
  const { t } = useTranslation(undefined, { keyPrefix: "configuration" });
  const label = t("pendingDetails", { value: formatValue(running) });
  return (
    <Tooltip title={label} trigger={["hover", "focus", "click"]}>
      <Button
        size="small"
        type="text"
        aria-label={label}
        icon={<ClockCircleOutlined className={styles.pending} />}
      />
    </Tooltip>
  );
}
