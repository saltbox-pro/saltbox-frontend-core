import type { ProcessNoticeChip } from "@saltbox/saltbox-frontend-common";
import type { TFunction } from "i18next";

import {
  getTaskMinionStatusLabelKey,
  type TaskMinionsCountView,
} from "saltbox-core/shared/components/minion-task-status";
import { ExecutionMinionStatus } from "saltbox-core/shared/execution";

const TASK_CHIP_DEFS: Array<{
  id: keyof Omit<TaskMinionsCountView, "total" | "blocked" | "unreachable">;
  status: ExecutionMinionStatus;
  color: string;
}> = [
  { id: "success", status: ExecutionMinionStatus.Success, color: "green" },
  { id: "failed", status: ExecutionMinionStatus.Failed, color: "red" },
  { id: "inWork", status: ExecutionMinionStatus.InWork, color: "blue" },
  { id: "busy", status: ExecutionMinionStatus.Busy, color: "orange" },
  { id: "pending", status: ExecutionMinionStatus.Pending, color: "default" },
];

export function buildRefreshInventoryTaskProcessChips(
  t: TFunction,
  counts: TaskMinionsCountView
): ProcessNoticeChip[] {
  return TASK_CHIP_DEFS.map((def) => ({
    id: def.id,
    label: t(getTaskMinionStatusLabelKey(def.status)),
    count: counts[def.id],
    color: def.color,
  }));
}
