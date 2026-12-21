import { PlusOutlined } from "@ant-design/icons";
import type { MasterConfigurationView } from "@saltbox/saltbox-core-api-client";
import { SearchInput } from "@saltbox/saltbox-frontend-common";
import { Button, Empty, Flex } from "antd";
import groupBy from "lodash-es/groupBy";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";

import { getParameterGroup, parameterGroups } from "../helpers/additional";
import { fieldKey, parameterValue, type Changes, type Value } from "../helpers/editor";

import { AdditionalOption } from "./additional-option";
import styles from "./configuration.module.css";
import { ParameterGroup } from "./parameter-group";

type Props = {
  data: MasterConfigurationView;
  rows: MasterConfigurationView["parameters"];
  draft?: Changes;
  change: (key: string, value: Value | undefined) => void;
};

export function ConfigurationValues({ data, rows: allRows, draft, change }: Props) {
  const { t } = useTranslation(undefined, { keyPrefix: "configuration" });
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResetCount, setSearchResetCount] = useState(0);
  const [dialog, setDialog] = useState<{ name: string; encoded: string } | null>();
  const [open, setOpen] = useState(false);
  const [editedKey, setEditedKey] = useState<string>();
  const handleChangeValue = useCallback(
    (key: string, value: Value | undefined) => {
      setEditedKey(key);
      change(key, value);
    },
    [change]
  );
  const handleEditOption = useCallback((name: string, encoded: string) => {
    setDialog({ name, encoded });
    setOpen(true);
  }, []);
  const needle = searchQuery.toLowerCase();
  const rows = !needle
    ? allRows
    : allRows.filter(
        (row) =>
          (draft && editedKey === fieldKey(row) && editedKey in draft) ||
          [
            row.name,
            row.kind === "custom" ? "" : t("labels." + row.name, { defaultValue: row.name }),
            parameterValue(row, draft, t).text,
            draft && (row.kind !== "custom" || row.values.saved != null)
              ? parameterValue(row, undefined, t).text
              : "",
          ].some((value) => value.toLowerCase().includes(needle))
      );
  const groups = groupBy(rows, getParameterGroup);

  return (
    <>
      <Flex align="center" gap="small" wrap>
        <SearchInput
          key={searchResetCount}
          className={styles.search}
          delayMs={0}
          placeholder={t("search")}
          aria-label={t("search")}
          onSearch={(query) => {
            setEditedKey(undefined);
            setSearchQuery(query);
          }}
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
                edit={handleEditOption}
                section={section}
                entries={entries}
                searchQuery={searchQuery}
                version={section === "salt" ? data.salt_version : data.bridge_version}
                draft={draft}
                change={handleChangeValue}
              />
            )
          );
        })}
      </div>
    </>
  );
}
