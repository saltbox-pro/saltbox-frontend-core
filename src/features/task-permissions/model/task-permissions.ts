import { ExecutionStatus } from "saltbox-core/shared/execution";

export type TaskPermissionsInput = {
  taskStatus: ExecutionStatus | undefined;
  failedCount: number | undefined;
};

export type TaskPermissions = {
  canRun: boolean;
  canStop: boolean;
  canRestartFailed: boolean;
};

export const getTaskPermissions = ({
  taskStatus,
  failedCount = 0,
}: TaskPermissionsInput): TaskPermissions => {
  const canRun = taskStatus === ExecutionStatus.Created || taskStatus === ExecutionStatus.Stopped;

  const canStop =
    taskStatus === ExecutionStatus.Running || taskStatus === ExecutionStatus.WaitMinions;

  const canRestartFailed =
    failedCount > 0 &&
    (taskStatus === ExecutionStatus.Running ||
      taskStatus === ExecutionStatus.WaitMinions ||
      taskStatus === ExecutionStatus.Stopped ||
      taskStatus === ExecutionStatus.Finished);

  return { canRun, canStop, canRestartFailed };
};
