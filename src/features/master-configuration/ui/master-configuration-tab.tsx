import { ClockCircleOutlined } from "@ant-design/icons";
import { RefreshButton } from "@saltbox/saltbox-frontend-common";
import { Alert, Badge, Button, Flex, Spin, Typography } from "antd";
import { observer } from "mobx-react-lite";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";

import { apiCoreStore, appStore } from "saltbox-core/store";

import { formatTime, isSuccessfulOperation, visibleOperation } from "../helpers/configuration";
import { draftRows, type Value } from "../helpers/editor";
import { useConfiguration } from "../hooks/use-configuration";

import { ConfigurationActions, type ActionDialog, type Draft } from "./configuration-actions";
import { ConfigurationValues } from "./configuration-values";
import styles from "./configuration.module.css";

type Props = { masterId: string; active: boolean };

export const MasterConfigurationTab = observer(function MasterConfigurationTab({
  masterId,
  active,
}: Props) {
  const userId = appStore.authStore?.user?.profile?.sub;
  return active ? <ActiveTab key={`${masterId}:${userId}`} masterId={masterId} active /> : null;
});
const ActiveTab = observer(function ActiveTab({ masterId, active }: Props) {
  const { t } = useTranslation(undefined, { keyPrefix: "configuration" });
  const { t: tCommon } = useTranslation("common");

  const api = apiCoreStore.mastersApi;
  const timeZone = appStore.authStore?.user?.profile?.zoneinfo;
  const [dialog, setDialog] = useState<ActionDialog>();
  const [draft, setDraft] = useState<Draft>();
  const { data, error, busy, refresh, retry, submit, waiting, begin, cancel, lost, result } =
    useConfiguration(api, masterId, active);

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
  const warning = error || data?.error;
  const pendingCount = data?.parameters.filter((row) => row.pending).length ?? 0;
  const showPending = !draft && !waiting && pendingCount > 0;

  return (
    <div className={styles.layout}>
      <Flex align="center" justify="space-between" gap="small" wrap>
        <Typography.Text strong>{t("parameters")}</Typography.Text>
        <Flex align="center" gap="middle" wrap>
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
          {data && (
            <ConfigurationActions
              {...{
                data,
                begin,
                cancel,
                lost,
                rows,
                masterId,
                busy,
                draft,
                setDraft,
                submit,
                dialog,
                setDialog,
              }}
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
                  })
                }
              >
                {tCommon("actions.apply")}
              </Button>
            ) : undefined
          }
        />
      )}
      {result && visibleOperation(result, !!warning || !!draft, showPending) && (
        <Alert
          showIcon
          type={waiting ? "info" : isSuccessfulOperation(result) ? "success" : "warning"}
          message={t("status." + result)}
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
      {data && confirmed && (
        <ConfigurationValues data={data} draft={draft?.values} rows={rows} change={change} />
      )}
    </div>
  );
});
