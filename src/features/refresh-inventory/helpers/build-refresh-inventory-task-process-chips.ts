import { TaskMinionStatus } from "@saltbox/saltbox-core-api-client";
import type { ProcessNoticeChip } from "@saltbox/saltbox-frontend-common";
import type { TFunction } from "i18next";

import {
  getTaskMinionStatusLabelKey,
  type TaskMinionsCountView,
} from "saltbox-core/shared/components/minion-task-status";

const TASK_CHIP_DEFS: Array<{
  id: keyof Omit<TaskMinionsCountView, "total" | "blocked" | "unreachable">;
  status: TaskMinionStatus;
  color: string;
}> = [
  { id: "success", status: TaskMinionStatus.Success, color: "green" },
  { id: "failed", status: TaskMinionStatus.Failed, color: "red" },
  { id: "inWork", status: TaskMinionStatus.InWork, color: "blue" },
  { id: "busy", status: TaskMinionStatus.Busy, color: "orange" },
  { id: "pending", status: TaskMinionStatus.Pending, color: "default" },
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
