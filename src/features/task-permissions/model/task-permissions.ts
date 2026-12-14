import { ExecutionStatus } from "saltbox-core/shared/execution";

export type TaskPermissionsInput = {
  taskStatus: ExecutionStatus | undefined;
  failedCount: number | undefined;
  pendingCount: number | undefined;
};

export type TaskPermissions = {
  canRun: boolean;
  canStop: boolean;
  canRestartFailed: boolean;
};

export const getTaskPermissions = ({
  taskStatus,
  failedCount = 0,
  pendingCount = 0,
}: TaskPermissionsInput): TaskPermissions => {
  if (taskStatus === undefined) {
    return { canRun: false, canStop: false, canRestartFailed: false };
  }

  const canRun =
    taskStatus !== ExecutionStatus.Finished &&
    taskStatus !== ExecutionStatus.WaitMinions &&
    taskStatus !== ExecutionStatus.Running &&
    taskStatus !== ExecutionStatus.Stopping;

  const canStop =
    taskStatus !== ExecutionStatus.Created &&
    taskStatus !== ExecutionStatus.Finished &&
    taskStatus !== ExecutionStatus.Stopping &&
    taskStatus !== ExecutionStatus.Stopped;

  const canRestartFailed =
    (taskStatus !== ExecutionStatus.Stopping &&
      taskStatus !== ExecutionStatus.Created &&
      failedCount > 0) ||
    (pendingCount > 0 && taskStatus === ExecutionStatus.Finished);

  return { canRun, canStop, canRestartFailed };
};
