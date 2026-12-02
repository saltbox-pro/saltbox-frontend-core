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
import { TaskMinionStatus } from "@saltbox/saltbox-core-api-client";
import { StatusBadge } from "@saltbox/saltbox-frontend-common";
import { Spin } from "antd";
import { type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import {
  getTaskMinionStatusMeta,
  isKnownTaskMinionStatus,
} from "./helpers/task-minion-status-meta";

type MinionTaskStatusProps = {
  status: TaskMinionStatus | null | undefined;
  showIcon?: boolean;
};

const spinningIcon = <Spin indicator={<LoadingOutlined spin />} size="small" />;

const TASK_MINION_STATUS_ICONS: Record<TaskMinionStatus, ReactNode> = {
  [TaskMinionStatus.Pending]: <ClockCircleOutlined />,
  [TaskMinionStatus.Busy]: <WarningOutlined />,
  [TaskMinionStatus.Blocked]: <LockOutlined />,
  [TaskMinionStatus.Unreachable]: <DisconnectOutlined />,
  [TaskMinionStatus.InWork]: spinningIcon,
  [TaskMinionStatus.Success]: <CheckCircleOutlined />,
  [TaskMinionStatus.Failed]: <CloseCircleOutlined />,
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
