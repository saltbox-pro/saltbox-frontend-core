import { InfoCircleOutlined } from "@ant-design/icons";
import { Alert, theme, Tooltip } from "antd";
import { useTranslation } from "react-i18next";

import { getPolicyConditionLabelKey, type getPolicyMigration } from "saltbox-core/shared/execution";

type Props = {
  migration: ReturnType<typeof getPolicyMigration>;
  compact?: boolean;
};

export function PolicyMigrationWarning({ migration, compact }: Props) {
  const { t } = useTranslation();
  const { token } = theme.useToken();
  if (!migration) return null;
  const { blocked, filterRemoved, conflict, requirements } = migration;
  const formatRequirement = ({ taskId, resultType }: (typeof requirements)[number]) => {
    if (!resultType) return taskId;
    const labelKey = getPolicyConditionLabelKey(resultType);
    return `${taskId} (${labelKey ? t(labelKey) : resultType})`;
  };
  const message = (
    <>
      {blocked && (
        <>
          <div>{t("task.policy-blocked")}</div>
          <div>{t(`task.conflict.${conflict}`)}</div>
        </>
      )}
      {requirements.length > 0 && (
        <div>
          {t("task.old-dependencies")}: {requirements.map(formatRequirement).join(", ")}
        </div>
      )}
      {filterRemoved && <div>{t("task.policy-filter-removed")}</div>}
    </>
  );
  return compact ? (
    <Tooltip title={message}>
      <InfoCircleOutlined
        style={{ color: token.orange7, marginInlineStart: 4, verticalAlign: "middle" }}
        tabIndex={0}
        aria-label={t(blocked ? "task.policy-blocked" : "task.policy-filter-removed")}
      />
    </Tooltip>
  ) : (
    <Alert showIcon type={blocked ? "error" : "warning"} message={message} />
  );
}
