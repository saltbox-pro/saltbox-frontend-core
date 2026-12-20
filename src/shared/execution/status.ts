import { ExecutionStatus } from "./types";

const STATUS_LABEL_KEYS: Record<ExecutionStatus, string> = {
  [ExecutionStatus.Created]: "task.created",
  [ExecutionStatus.Running]: "task.running",
  [ExecutionStatus.Stopping]: "task.stopping",
  [ExecutionStatus.Stopped]: "task.stopped",
  [ExecutionStatus.Finished]: "task.finished",
  [ExecutionStatus.WaitMinions]: "task.wait-minions",
};

export function getExecutionStatusLabelKey(status: ExecutionStatus) {
  return STATUS_LABEL_KEYS[status];
}
