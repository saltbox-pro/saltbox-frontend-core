import { TaskStatus, type TaskMinionsCountAggregation } from "@saltbox/saltbox-core-api-client";

import { readTaskMinionsCount } from "saltbox-core/shared/components/minion-task-status";

import type { RefreshInventoryNoticeStatus } from "../types/notice";

export function isRefreshInventoryTaskTerminalStatus(status: TaskStatus | undefined): boolean {
  return status === TaskStatus.Finished || status === TaskStatus.Stopped;
}

export function resolveRefreshInventoryNoticeStatusFromTask(params: {
  status: TaskStatus | undefined;
  minionsCount: TaskMinionsCountAggregation | null | undefined;
}): RefreshInventoryNoticeStatus {
  if (params.status === TaskStatus.Stopped) {
    return "error";
  }

  const counts = readTaskMinionsCount(params.minionsCount);
  if (counts.total <= 0) {
    return "error";
  }

  const unfinished = counts.pending + counts.busy + counts.inWork;
  const problem = counts.failed + counts.blocked + counts.unreachable;

  if (problem === 0 && unfinished === 0 && counts.success === counts.total) {
    return "success";
  }

  if (counts.success > 0) {
    return "partial";
  }

  return "error";
}
