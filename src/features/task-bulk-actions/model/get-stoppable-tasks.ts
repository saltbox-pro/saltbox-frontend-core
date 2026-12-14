import { getTaskPermissions } from "saltbox-core/features/task-permissions";
import type { ExecutionListItem } from "saltbox-core/shared/execution";

export const getStoppableTasks = (tasks: ExecutionListItem[]): ExecutionListItem[] =>
  tasks.filter(
    (task) =>
      getTaskPermissions({
        taskStatus: task.status?.type,
        failedCount: task.minions_count?.failed,
        pendingCount: task.minions_count?.pending,
      }).canStop
  );
