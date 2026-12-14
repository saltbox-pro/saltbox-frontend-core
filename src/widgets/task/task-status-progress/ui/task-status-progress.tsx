import { useMemo } from "react";

import {
  getTaskMinionStatusProgressColor,
  includesPolicyClientStatuses,
  readTaskMinionsCount,
} from "saltbox-core/shared/components/minion-task-status";
import {
  StatusSegmentsProgress,
  type StatusSegmentInput,
} from "saltbox-core/shared/components/status-segments-progress";
import {
  type ExecutionMinionsCount,
  ExecutionKind,
  ExecutionMinionStatus,
} from "saltbox-core/shared/execution";

interface TaskStatusProgressProps {
  counts: ExecutionMinionsCount;
  executionKind?: ExecutionKind | null;
}

export function TaskStatusProgress({ counts, executionKind }: TaskStatusProgressProps) {
  const showPolicyStatuses = includesPolicyClientStatuses(executionKind);
  const { total, pending, busy, blocked, unreachable, inWork, failed, success } =
    readTaskMinionsCount(counts);

  const progressSegments = useMemo((): StatusSegmentInput[] => {
    const segments: StatusSegmentInput[] = [
      {
        id: ExecutionMinionStatus.Success,
        count: success,
        color: getTaskMinionStatusProgressColor(ExecutionMinionStatus.Success),
      },
      {
        id: ExecutionMinionStatus.Failed,
        count: failed,
        color: getTaskMinionStatusProgressColor(ExecutionMinionStatus.Failed),
      },
      {
        id: ExecutionMinionStatus.InWork,
        count: inWork,
        color: getTaskMinionStatusProgressColor(ExecutionMinionStatus.InWork),
      },
      {
        id: ExecutionMinionStatus.Busy,
        count: busy,
        color: getTaskMinionStatusProgressColor(ExecutionMinionStatus.Busy),
      },
    ];

    if (showPolicyStatuses) {
      segments.push(
        {
          id: ExecutionMinionStatus.Blocked,
          count: blocked,
          color: getTaskMinionStatusProgressColor(ExecutionMinionStatus.Blocked),
        },
        {
          id: ExecutionMinionStatus.Unreachable,
          count: unreachable,
          color: getTaskMinionStatusProgressColor(ExecutionMinionStatus.Unreachable),
        }
      );
    }

    segments.push({
      id: ExecutionMinionStatus.Pending,
      count: pending,
      color: getTaskMinionStatusProgressColor(ExecutionMinionStatus.Pending),
    });
    return segments;
  }, [blocked, busy, failed, inWork, pending, showPolicyStatuses, success, unreachable]);

  return <StatusSegmentsProgress total={total} segments={progressSegments} />;
}
