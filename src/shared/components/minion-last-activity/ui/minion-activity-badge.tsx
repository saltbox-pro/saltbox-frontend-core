import { Badge, type BadgeProps } from "antd";
import { useTranslation } from "react-i18next";

import type { MinionActivityStatus } from "saltbox-core/shared/helpers/minion-activity";

interface MinionActivityBadgeProps {
  status: MinionActivityStatus;
  showLabel?: boolean;
}

const badgeStatuses: Record<MinionActivityStatus, NonNullable<BadgeProps["status"]>> = {
  "never-active": "warning",
  active: "success",
  inactive: "error",
  unknown: "default",
};

export function MinionActivityBadge({ status, showLabel = false }: MinionActivityBadgeProps) {
  const { t } = useTranslation();
  const label = t(`minions.activity-status.${status}`);
  const badge = (
    <Badge
      status={badgeStatuses[status]}
      styles={{ indicator: { width: 10, height: 10 } }}
      text={showLabel && <strong>{label}</strong>}
    />
  );

  return showLabel ? (
    badge
  ) : (
    <span title={label} role="img" aria-label={label}>
      {badge}
    </span>
  );
}
