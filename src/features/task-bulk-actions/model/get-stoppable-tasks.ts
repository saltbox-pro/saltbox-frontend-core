import { getTaskPermissions } from "saltbox-core/features/task-permissions";
import type { ExecutionListItem } from "saltbox-core/shared/execution";

export type BulkActionItem = Pick<ExecutionListItem, "id" | "status"> &
  Partial<Pick<ExecutionListItem, "minions_count">>;

export const getStoppableTasks = (tasks: BulkActionItem[]) =>
  tasks.filter(
    (task) =>
      getTaskPermissions({
        taskStatus: task.status?.type,
        failedCount: task.minions_count?.failed,
      }).canStop
  );
