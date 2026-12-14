import {
  ClockCircleOutlined,
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  UndoOutlined,
  SearchOutlined,
  DatabaseOutlined,
  ApiOutlined,
} from "@ant-design/icons";
import type {
  ConfigurationParameter,
  MasterConfigurationView,
} from "@saltbox/saltbox-core-api-client-next";
import { CopyToClipboardButton, FastTable } from "@saltbox/saltbox-frontend-common";
import { createColumnHelper } from "@tanstack/react-table";
import { Button, Empty, Flex, Input, Radio, Tooltip, Typography } from "antd";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { descriptionKey, groupNames, risk } from "../helpers/additional";
import { asYaml, formatValue } from "../helpers/configuration";
import { draftRows, fieldKey, storedValue, type Changes, type Value } from "../helpers/editor";

import { AdditionalOption } from "./additional-option";
import { ConfigurationInput } from "./configuration-input";
import styles from "./configuration.module.css";
import { ParameterHint } from "./parameter-hint";

type Props = {
  data: MasterConfigurationView;
  yaml: boolean;
  draft?: Changes;
  change: (key: string, value: Value | undefined) => void;
};

const parameterColumn = createColumnHelper<ConfigurationParameter>();

type GroupProps = Pick<Props, "draft" | "change"> & {
  section: ConfigurationParameter["section"];
  group: string;
  edit: (name: string, encoded: string) => void;
  version: string | null | undefined;
  entries: ConfigurationParameter[];
};

function ParameterGroup({ group, edit, section, version, entries, draft, change }: GroupProps) {
  const { t } = useTranslation(undefined, { keyPrefix: "configuration" });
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
          return (
            <Flex align="center" gap="small" wrap>
              <span className={styles.customValue}>
                {kind === "custom" ? <code>{label}</code> : label}
                <ParameterHint
                  field={label}
                  description={t(descriptionKey(original), { defaultValue: t("noDescription") })}
                  warning={warning && t("risks." + warning)}
                />
              </span>
              {kind !== "custom" && <code className={styles.key}>{name}</code>}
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
          const saved = storedValue(row);
          const current = draft && key in draft ? draft[key] : saved;
          if (row.kind === "custom")
            return (
              <Flex gap="small" align="center" wrap>
                {current === null ? (
                  <Typography.Text type="secondary">{t("removed")}</Typography.Text>
                ) : (
                  <code className={styles.customValue}>{formatValue(current)}</code>
                )}
                {draft && typeof current === "string" && (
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
                      onClick={() => change(key, saved === null ? undefined : null)}
                    />
                  </>
                )}
                {draft && key in draft && (
                  <Button
                    size="small"
                    aria-label={t("cancel") + " " + row.name}
                    icon={<UndoOutlined />}
                    onClick={() => change(key, undefined)}
                  />
                )}
                {row.pending && <PendingIndicator running={row.values.running} />}
              </Flex>
            );
          return (
            <Flex align="center" gap="small">
              {draft ? (
                <ConfigurationInput
                  row={row}
                  value={key in draft ? draft[key] : saved}
                  onChange={(value) => change(key, value)}
                />
              ) : (
                <code>
                  {saved === null && row.name === "log_level_logfile"
                    ? t("inheritedLog")
                    : formatValue(saved)}
                </code>
              )}
              {row.pending && <PendingIndicator running={row.values.running} />}
            </Flex>
          );
        },
        meta: { width: "32%", minWidth: 180, ellipsis: false },
      }),
    ],
    [section, title, version, t, change, draft, edit]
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

export function ConfigurationValues({ data, yaml, draft, change }: Props) {
  const { t } = useTranslation(undefined, { keyPrefix: "configuration" });
  const [query, setQuery] = useState("");
  const [source, setSource] = useState<"running" | "saved">("running");
  const [dialog, setDialog] = useState<{ name: string; encoded: string } | null>();
  const [open, setOpen] = useState(false);
  const allRows = draftRows(data.parameters, draft ?? {});
  const used = new Set(allRows.filter((r) => r.section === "salt").map((r) => r.name));
  const needle = query.trim().toLowerCase();
  const text = yaml ? asYaml(data.parameters, source) : "";
  const matches = text.split("\n").filter((line) => line.toLowerCase().includes(needle));
  const rows = allRows.filter((row) =>
    [
      row.name,
      row.kind === "custom" ? "" : t("labels." + row.name),
      draft?.[fieldKey(row)] ?? storedValue(row),
    ].some((value) => String(value).toLowerCase().includes(needle))
  );
  const groups = ["custom", ...Object.keys(groupNames), "other", "bridge"];
  const groupOf = (row: ConfigurationParameter) =>
    row.section === "bridge"
      ? "bridge"
      : row.kind === "custom"
        ? "custom"
        : (Object.entries(groupNames).find(([, names]) => names.includes(row.name))?.[0] ??
          "other");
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
          {draft && data.catalog && (
            <Button
              icon={<PlusOutlined />}
              onClick={() => {
                setDialog(null);
                setOpen(true);
              }}
            >
              {t("addOption")}
            </Button>
          )}
          {yaml && <CopyToClipboardButton text={text} title={t("copy")} />}
        </Flex>
      </Flex>
      {dialog !== undefined && data.catalog && (
        <AdditionalOption
          catalog={data.catalog}
          used={used}
          initial={dialog ?? undefined}
          open={open}
          close={() => setOpen(false)}
          clear={() => setDialog(undefined)}
          save={(name, value) => {
            change("salt." + name, value);
            setQuery("");
            setOpen(false);
          }}
        />
      )}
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
          {groups.map((group) => {
            const section = group === "bridge" ? "bridge" : "salt";
            const entries = rows.filter((row) => groupOf(row) === group);
            return (
              entries.length > 0 && (
                <ParameterGroup
                  key={group}
                  group={group}
                  edit={(name, encoded) => {
                    setDialog({ name, encoded });
                    setOpen(true);
                  }}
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
