import {
  ClockCircleOutlined,
  HistoryOutlined,
  SettingOutlined,
  CodeOutlined,
} from "@ant-design/icons";
import { RefreshButton } from "@saltbox/saltbox-frontend-common";
import { Alert, Badge, Button, Flex, Segmented, Spin, Typography } from "antd";
import { observer } from "mobx-react-lite";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";

import { apiCoreStore, appStore } from "saltbox-core/store";

import {
  formatTime,
  isSuccessfulOperation,
  successDeadline,
  visibleOperation,
} from "../helpers/configuration";
import { draftRows, type Value } from "../helpers/editor";
import { useConfiguration } from "../hooks/use-configuration";
import { useExpired } from "../hooks/use-expired";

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
  const { t: tCommon } = useTranslation("common");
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

  const operation = data?.operation;
  const successExpired = useExpired(
    operation && isSuccessfulOperation(operation.result)
      ? successDeadline(operation.requested_at)
      : undefined,
    active
  );

  const change = useCallback((key: string, value: Value | undefined) => {
    setDraft((current) => {
      if (!current) return current;
      const values = { ...current.values };
      if (value === undefined) delete values[key];
      else values[key] = value;
      return { ...current, values };
    });
  }, []);

  if (!data && !error) return <Spin className={styles.loader} />;
  const rows = data && draft ? draftRows(data.parameters, draft.values) : (data?.parameters ?? []);
  const confirmed = data?.confirmed_at;
  const reason = operation?.reason;
  const warning = error || data?.error || (data?.stale ? "stale" : undefined);
  const pendingCount = data?.parameters.filter((row) => row.pending).length ?? 0;
  const showPending = mode === "parameters" && !draft && !waiting && pendingCount > 0;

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
          {data && (
            <RefreshButton
              loading={busy}
              title={tCommon("actions.refresh")}
              aria-label={tCommon("actions.refresh")}
              onClick={refresh}
            >
              {tCommon("actions.refresh")}
            </RefreshButton>
          )}
          {data && mode === "parameters" && (
            <ConfigurationActions
              {...{ data, rows, masterId, busy, draft, setDraft, submit, dialog, setDialog }}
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
                onClick={() =>
                  setDialog({
                    action: "apply",
                    revision: data.revision,
                    edit_token: data.edit_token,
                  })
                }
              >
                {tCommon("actions.apply")}
              </Button>
            ) : undefined
          }
        />
      )}
      {operation &&
        visibleOperation(operation.result, !!warning || !!draft || successExpired, showPending) && (
          <Alert
            showIcon
            type={
              waiting ? "info" : isSuccessfulOperation(operation.result) ? "success" : "warning"
            }
            message={t("status." + operation.result)}
            description={reason ? t("reason." + reason) : undefined}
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
                {tCommon("actions.retry")}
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
          rows={rows}
          change={change}
          yaml={mode === "yaml"}
        />
      )}
    </div>
  );
});
