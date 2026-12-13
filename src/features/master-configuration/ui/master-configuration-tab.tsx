import {
  ClockCircleOutlined,
  HistoryOutlined,
  ReloadOutlined,
  SettingOutlined,
  CodeOutlined,
} from "@ant-design/icons";
import { Alert, Badge, Button, Flex, Segmented, Spin, Typography } from "antd";
import { observer } from "mobx-react-lite";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { apiCoreStore, appStore } from "saltbox-core/store";

import { formatTime } from "../helpers/configuration";
import { useConfiguration } from "../hooks/use-configuration";

import { ConfigurationActions, type ActionDialog, type Draft } from "./configuration-actions";
import { ConfigurationHistory } from "./configuration-history";
import { ConfigurationValues } from "./configuration-values";
import styles from "./configuration.module.css";

type Props = { masterId: string; active: boolean };

export const MasterConfigurationTab = observer(function MasterConfigurationTab({
  masterId,
  active,
}: Props) {
  const { t } = useTranslation(undefined, { keyPrefix: "configuration" });
  const [mode, setMode] = useState("parameters");
  const api = apiCoreStore.mastersApi;
  const timeZone = appStore.authStore?.user?.profile?.zoneinfo;
  const [dialog, setDialog] = useState<ActionDialog>();
  const [draft, setDraft] = useState<Draft>();
  const { data, error, busy, refresh, retry, submit, waiting } = useConfiguration(
    api,
    masterId,
    active
  );

  if (!data && !error) return <Spin className={styles.loader} />;
  const confirmed = data?.confirmed_at;
  const warning = error || data?.error || (data?.stale ? "stale" : undefined);
  const pendingCount = data?.parameters.filter((row) => row.pending).length ?? 0;
  const showPending = mode === "parameters" && !draft && !waiting && pendingCount > 0;
  const recent = data?.operation && Date.now() - Date.parse(data.operation.requested_at) < 60000;
  return (
    <div className={styles.layout}>
      <Flex align="center" justify="space-between" gap="small" wrap>
        <Segmented
          value={mode}
          disabled={!!draft || !!dialog || busy}
          onChange={setMode}
          options={[
            { value: "parameters", icon: <SettingOutlined />, label: t("parameters") },
            { value: "yaml", icon: <CodeOutlined />, label: "YAML" },
            { value: "history", icon: <HistoryOutlined />, label: t("history") },
          ]}
        />
        <Flex align="center" gap="middle" wrap>
          {!draft && data?.error && data.checked_at && (
            <Typography.Text type="secondary">
              {t("checked", { date: formatTime(data.checked_at, timeZone) })}
            </Typography.Text>
          )}
          {!draft && confirmed && (
            <Flex align="center" gap="small">
              <Badge status={warning ? "warning" : "success"} />
              <Typography.Text type="secondary">
                {t("confirmed", { date: formatTime(confirmed, timeZone) })}
              </Typography.Text>
            </Flex>
          )}
          {!draft && data && (
            <Button loading={busy} icon={<ReloadOutlined />} onClick={refresh}>
              {t("refresh")}
            </Button>
          )}
          {data && mode === "parameters" && (
            <ConfigurationActions
              {...{ data, masterId, busy, draft, setDraft, submit, dialog, setDialog }}
            />
          )}
        </Flex>
      </Flex>
      {data && showPending && (
        <Alert
          type="warning"
          showIcon
          icon={<ClockCircleOutlined />}
          message={t("pendingCount", { count: pendingCount })}
          action={
            data.editable && !warning ? (
              <Button
                size="small"
                disabled={busy}
                onClick={() => setDialog({ action: "apply", revision: data.revision })}
              >
                {t("apply")}
              </Button>
            ) : undefined
          }
        />
      )}
      {!warning &&
        !(showPending && data?.operation?.result === "saved") &&
        data?.operation &&
        (waiting || recent) &&
        (!draft || ["failed", "invalid", "blocked"].includes(data.operation.result)) && (
          <Alert
            showIcon
            type={
              waiting
                ? "info"
                : ["saved", "applied"].includes(data.operation.result)
                  ? "success"
                  : "warning"
            }
            message={t("status." + data.operation.result)}
          />
        )}
      {warning && (
        <Alert
          showIcon
          type={error ? "error" : "warning"}
          message={t(warning)}
          action={
            error && (
              <Button size="small" onClick={retry}>
                {t("retry")}
              </Button>
            )
          }
        />
      )}
      {data && !confirmed && !warning && <Alert showIcon type="info" message={t("noSnapshot")} />}
      {data && api && mode === "history" && (
        <ConfigurationHistory
          key={data.revision}
          api={api}
          masterId={masterId}
          timeZone={timeZone}
        />
      )}
      {data && confirmed && mode !== "history" && (
        <ConfigurationValues
          key={mode}
          data={data}
          draft={draft?.values}
          change={(key, value) =>
            setDraft(
              (current) => current && { ...current, values: { ...current.values, [key]: value } }
            )
          }
          yaml={mode === "yaml"}
        />
      )}
    </div>
  );
});
