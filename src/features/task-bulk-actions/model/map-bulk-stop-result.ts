import { ExecutionStatus } from "saltbox-core/shared/execution";

export type TaskBulkActionResult = {
  succeeded: number;
  skipped: number;
  failedTaskIds: string[];
  missingTaskIds: string[];
};

type BulkStopStatus = {
  id: string;
  status: string;
};

export const isStoppingOrStopped = (status: string) =>
  status === ExecutionStatus.Stopping || status === ExecutionStatus.Stopped;

export const mapBulkStopResult = (
  taskIds: string[],
  results: BulkStopStatus[]
): TaskBulkActionResult => {
  const statuses = new Map(results.map(({ id, status }) => [id, status]));
  const result: TaskBulkActionResult = {
    succeeded: 0,
    skipped: 0,
    failedTaskIds: [],
    missingTaskIds: [],
  };

  for (const id of taskIds) {
    const status = statuses.get(id);
    if (status === undefined) {
      result.missingTaskIds.push(id);
    } else if (isStoppingOrStopped(status)) {
      result.succeeded++;
    } else if (status === ExecutionStatus.Finished || status === ExecutionStatus.Created) {
      result.skipped++;
    } else {
      result.failedTaskIds.push(id);
    }
  }

  return result;
};
