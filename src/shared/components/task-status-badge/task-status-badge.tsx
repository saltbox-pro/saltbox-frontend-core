import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  LoadingOutlined,
  StopOutlined,
  WarningOutlined,
} from "@ant-design/icons";
import {
  StatusBadge,
  type StatusBadgeSize,
  type StatusTone,
} from "@saltbox/saltbox-frontend-common";
import { Skeleton, Spin } from "antd";
import { type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { ExecutionStatus } from "saltbox-core/shared/execution";

export interface TaskStatusBadgeProps {
  status?: ExecutionStatus;
  reason?: string;
  size?: StatusBadgeSize;
}

type StatusView = {
  tone: StatusTone;
  icon: ReactNode;
  translationKey: string;
};

const spinningIcon = <Spin indicator={<LoadingOutlined spin />} size="small" />;
const TTL_STOP_REASON = "timeout";

const TASK_STATUS_VIEW: Record<ExecutionStatus, StatusView> = {
  [ExecutionStatus.Created]: {
    tone: "pending",
    icon: <ClockCircleOutlined />,
    translationKey: "task.created",
  },
  [ExecutionStatus.Finished]: {
    tone: "success",
    icon: <CheckCircleOutlined />,
    translationKey: "task.finished",
  },
  [ExecutionStatus.Running]: {
    tone: "active",
    icon: spinningIcon,
    translationKey: "task.running",
  },
  [ExecutionStatus.Stopping]: {
    tone: "active",
    icon: spinningIcon,
    translationKey: "task.stopping",
  },
  [ExecutionStatus.Stopped]: {
    tone: "warning",
    icon: <StopOutlined />,
    translationKey: "task.stopped",
  },
  [ExecutionStatus.WaitMinions]: {
    tone: "active",
    icon: spinningIcon,
    translationKey: "task.wait-minions",
  },
};

const TTL_STOP_VIEW: Partial<Record<ExecutionStatus, Pick<StatusView, "icon" | "translationKey">>> =
  {
    [ExecutionStatus.Stopping]: {
      icon: spinningIcon,
      translationKey: "task.stopping-by-ttl",
    },
    [ExecutionStatus.Stopped]: {
      icon: <WarningOutlined />,
      translationKey: "task.stopped-by-ttl",
    },
  };

export function TaskStatusBadge({ status, reason, size }: TaskStatusBadgeProps) {
  const { t } = useTranslation();

  if (!status) {
    return <Skeleton.Input size="small" />;
  }

  const view = TASK_STATUS_VIEW[status];

  if (!view) {
    return <Skeleton.Input size="small" />;
  }

  const ttlView = reason === TTL_STOP_REASON ? TTL_STOP_VIEW[status] : undefined;

  return (
    <StatusBadge tone={view.tone} size={size} icon={ttlView?.icon ?? view.icon}>
      {t(ttlView?.translationKey ?? view.translationKey)}
    </StatusBadge>
  );
}
