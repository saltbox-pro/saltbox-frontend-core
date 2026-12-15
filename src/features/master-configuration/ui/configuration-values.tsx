import { PlusOutlined } from "@ant-design/icons";
import type { MasterConfigurationView } from "@saltbox/saltbox-core-api-client";
import {
  CopyToClipboardButton,
  SearchHighlightText,
  SearchInput,
} from "@saltbox/saltbox-frontend-common";
import { Button, Empty, Flex, Radio } from "antd";
import groupBy from "lodash-es/groupBy";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { getParameterGroup, parameterGroups } from "../helpers/additional";
import { asYaml } from "../helpers/configuration";
import { draftRows, parameterValue, type Changes, type Value } from "../helpers/editor";

import { AdditionalOption } from "./additional-option";
import styles from "./configuration.module.css";
import { ParameterGroup } from "./parameter-group";

type Props = {
  data: MasterConfigurationView;
  yaml: boolean;
  draft?: Changes;
  change: (key: string, value: Value | undefined) => void;
};

export function ConfigurationValues({ data, yaml, draft, change }: Props) {
  const { t } = useTranslation(undefined, { keyPrefix: "configuration" });
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResetCount, setSearchResetCount] = useState(0);
  const [source, setSource] = useState<"running" | "saved">("running");
  const [dialog, setDialog] = useState<{ name: string; encoded: string } | null>();
  const [open, setOpen] = useState(false);
  const allRows = yaml ? [] : draft ? draftRows(data.parameters, draft) : data.parameters;
  const needle = searchQuery.toLowerCase();
  const text = yaml ? asYaml(data.parameters, source) : "";
  const lines = text.split("\n");
  const firstMatchingLine =
    yaml && needle ? lines.findIndex((line) => line.toLowerCase().includes(needle)) : -1;
  const firstMatch = useRef<HTMLDivElement>(null);
  useEffect(() => {
    firstMatch.current?.scrollIntoView({ block: "nearest" });
  }, [firstMatchingLine, searchQuery, source]);
  const rows = !needle
    ? allRows
    : allRows.filter((row) =>
        [
          row.name,
          row.kind === "custom" ? "" : t("labels." + row.name, { defaultValue: row.name }),
          parameterValue(row, draft, t).text,
        ].some((value) => value.toLowerCase().includes(needle))
      );
  const groups = groupBy(rows, getParameterGroup);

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
          <SearchInput
            key={searchResetCount}
            className={styles.search}
            delayMs={0}
            placeholder={t("search")}
            aria-label={t("search")}
            onSearch={setSearchQuery}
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
          used={new Set(allRows.filter((row) => row.section === "salt").map((row) => row.name))}
          initial={dialog ?? undefined}
          open={open}
          close={() => setOpen(false)}
          clear={() => setDialog(undefined)}
          save={(name, value) => {
            change("salt." + name, value);
            setSearchQuery("");
            setSearchResetCount((count) => count + 1);
            setOpen(false);
          }}
        />
      )}
      {yaml ? (
        <pre className={styles.yaml} key={source}>
          {lines.map((line, i) => (
            <div key={i} ref={i === firstMatchingLine ? firstMatch : undefined}>
              <span className={styles.number} aria-hidden>
                {i + 1}
              </span>
              <SearchHighlightText text={line} query={searchQuery} />
            </div>
          ))}
        </pre>
      ) : (
        <div className={styles.scroll}>
          {rows.length === 0 && (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t("empty")} />
          )}
          {parameterGroups.map((group) => {
            const section = group === "bridge" ? "bridge" : "salt";
            const entries = groups[group];
            return (
              entries && (
                <ParameterGroup
                  key={group}
                  group={group}
                  edit={(name, encoded) => {
                    setDialog({ name, encoded });
                    setOpen(true);
                  }}
                  section={section}
                  entries={entries}
                  searchQuery={searchQuery}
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
