import { STATUS_TONE_COLORS, type StatusTone } from "@saltbox/saltbox-frontend-common";

import {
  ExecutionKind,
  ExecutionMinionStatus,
  type ExecutionMinionsCount,
} from "saltbox-core/shared/execution";

export function includesPolicyClientStatuses(
  executionKind: ExecutionKind | null | undefined
): boolean {
  return executionKind === ExecutionKind.Policy;
}

type ExecutionMinionStatusMeta = {
  tone: StatusTone;
  labelKey: string;
  titleKey?: string;
};

const TASK_MINION_STATUS_META: Record<ExecutionMinionStatus, ExecutionMinionStatusMeta> = {
  [ExecutionMinionStatus.Pending]: {
    tone: "pending",
    labelKey: "task.minions.table-pending",
  },
  [ExecutionMinionStatus.Busy]: {
    tone: "warning",
    labelKey: "task.minions.table-busy",
    titleKey: "task.minions.table-busy-title",
  },
  [ExecutionMinionStatus.Blocked]: {
    tone: "special",
    labelKey: "task.minions.table-blocked",
    titleKey: "task.minions.table-blocked-title",
  },
  [ExecutionMinionStatus.Unreachable]: {
    tone: "info",
    labelKey: "task.minions.table-unreachable",
    titleKey: "task.minions.table-unreachable-title",
  },
  [ExecutionMinionStatus.InWork]: {
    tone: "active",
    labelKey: "task.minions.table-in-work",
  },
  [ExecutionMinionStatus.Success]: {
    tone: "success",
    labelKey: "task.minions.table-success",
  },
  [ExecutionMinionStatus.Failed]: {
    tone: "danger",
    labelKey: "task.minions.table-failed",
  },
};

const PENDING_PROGRESS_COLOR = "#D9D9D9";

export type TaskMinionsCountView = {
  total: number;
  pending: number;
  busy: number;
  blocked: number;
  unreachable: number;
  inWork: number;
  success: number;
  failed: number;
};

export function readTaskMinionsCount(counts: ExecutionMinionsCount): TaskMinionsCountView {
  const policyCounts = counts && "blocked" in counts ? counts : null;

  return {
    total: counts?.total ?? 0,
    pending: counts?.pending ?? 0,
    busy: counts?.busy ?? 0,
    blocked: policyCounts?.blocked ?? 0,
    unreachable: policyCounts?.unreachable ?? 0,
    inWork: counts?.in_work ?? 0,
    success: counts?.success ?? 0,
    failed: counts?.failed ?? 0,
  };
}

export function getTaskMinionStatusMeta(status: ExecutionMinionStatus): ExecutionMinionStatusMeta {
  return TASK_MINION_STATUS_META[status];
}

export function getTaskMinionStatusColor(status: ExecutionMinionStatus): string {
  return STATUS_TONE_COLORS[getTaskMinionStatusMeta(status).tone];
}

export function getTaskMinionStatusProgressColor(status: ExecutionMinionStatus): string {
  if (status === ExecutionMinionStatus.Pending) {
    return PENDING_PROGRESS_COLOR;
  }

  return getTaskMinionStatusColor(status);
}

export function getTaskMinionStatusLabelKey(status: ExecutionMinionStatus): string {
  return getTaskMinionStatusMeta(status).labelKey;
}

export function isKnownTaskMinionStatus(status: string): status is ExecutionMinionStatus {
  return Object.prototype.hasOwnProperty.call(TASK_MINION_STATUS_META, status);
}

export type TaskMinionCountPopoverRow = {
  status: ExecutionMinionStatus;
  countKey: keyof Omit<TaskMinionsCountView, "total">;
  policyOnly?: boolean;
};

export const TASK_MINION_COUNT_POPOVER_ROWS: TaskMinionCountPopoverRow[] = [
  {
    status: ExecutionMinionStatus.InWork,
    countKey: "inWork",
  },
  {
    status: ExecutionMinionStatus.Busy,
    countKey: "busy",
  },
  {
    status: ExecutionMinionStatus.Blocked,
    countKey: "blocked",
    policyOnly: true,
  },
  {
    status: ExecutionMinionStatus.Unreachable,
    countKey: "unreachable",
    policyOnly: true,
  },
  {
    status: ExecutionMinionStatus.Pending,
    countKey: "pending",
  },
  {
    status: ExecutionMinionStatus.Failed,
    countKey: "failed",
  },
  {
    status: ExecutionMinionStatus.Success,
    countKey: "success",
  },
];
