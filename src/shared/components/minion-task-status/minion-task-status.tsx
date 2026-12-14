import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  CloseCircleOutlined,
  DisconnectOutlined,
  LoadingOutlined,
  LockOutlined,
  QuestionCircleOutlined,
  WarningOutlined,
} from "@ant-design/icons";
import { StatusBadge } from "@saltbox/saltbox-frontend-common";
import { Spin } from "antd";
import { type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { ExecutionMinionStatus } from "saltbox-core/shared/execution";

import {
  getTaskMinionStatusMeta,
  isKnownTaskMinionStatus,
} from "./helpers/task-minion-status-meta";

type MinionTaskStatusProps = {
  status: ExecutionMinionStatus | null | undefined;
  showIcon?: boolean;
};

const spinningIcon = <Spin indicator={<LoadingOutlined spin />} size="small" />;

const TASK_MINION_STATUS_ICONS: Record<ExecutionMinionStatus, ReactNode> = {
  [ExecutionMinionStatus.Pending]: <ClockCircleOutlined />,
  [ExecutionMinionStatus.Busy]: <WarningOutlined />,
  [ExecutionMinionStatus.Blocked]: <LockOutlined />,
  [ExecutionMinionStatus.Unreachable]: <DisconnectOutlined />,
  [ExecutionMinionStatus.InWork]: spinningIcon,
  [ExecutionMinionStatus.Success]: <CheckCircleOutlined />,
  [ExecutionMinionStatus.Failed]: <CloseCircleOutlined />,
};

export function MinionTaskStatus({ status, showIcon = false }: MinionTaskStatusProps) {
  const { t } = useTranslation();

  if (status == null) {
    return null;
  }

  const meta = isKnownTaskMinionStatus(status) ? getTaskMinionStatusMeta(status) : undefined;

  if (!meta) {
    return (
      <StatusBadge tone="warning" icon={showIcon ? <QuestionCircleOutlined /> : undefined}>
        {`${t("task.minions.table-unknown-code")}: ${status}`}
      </StatusBadge>
    );
  }

  return (
    <StatusBadge
      tone={meta.tone}
      icon={showIcon ? TASK_MINION_STATUS_ICONS[status] : undefined}
      title={meta.titleKey ? t(meta.titleKey) : undefined}
    >
      {t(meta.labelKey)}
    </StatusBadge>
  );
}
