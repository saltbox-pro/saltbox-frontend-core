import { type BaseTaskMinionsCountAggregation } from "@saltbox/saltbox-core-api-client";

import { readTaskMinionsCount } from "saltbox-core/shared/components/minion-task-status";
import { ExecutionStatus } from "saltbox-core/shared/execution";

import type { RefreshInventoryNoticeStatus } from "../types/notice";

export function isRefreshInventoryTaskTerminalStatus(status: ExecutionStatus | undefined): boolean {
  return status === ExecutionStatus.Finished || status === ExecutionStatus.Stopped;
}

export function resolveRefreshInventoryNoticeStatusFromTask(params: {
  status: ExecutionStatus | undefined;
  minionsCount: BaseTaskMinionsCountAggregation | null | undefined;
}): RefreshInventoryNoticeStatus {
  if (params.status === ExecutionStatus.Stopped) {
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
