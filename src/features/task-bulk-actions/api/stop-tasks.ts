import { type ExecutionListItem, ExecutionKind } from "saltbox-core/shared/execution";
import { apiCoreStore } from "saltbox-core/store";

import { mapBulkStopResult, type TaskBulkActionResult } from "../model/map-bulk-stop-result";

import { TasksApiUnavailableError } from "./tasks-api-unavailable-error";

export const stopTasks = async (
  tasks: ExecutionListItem[],
  executionKind: ExecutionKind = ExecutionKind.Task
): Promise<TaskBulkActionResult> => {
  if (tasks.length === 0) {
    return { succeeded: 0, skipped: 0, failedTaskIds: [], notFoundTaskIds: [] };
  }

  const ids = tasks.map((task) => task.id);

  if (executionKind === ExecutionKind.Policy) {
    const policiesApi = apiCoreStore.policiesApi;
    if (!policiesApi) {
      throw new TasksApiUnavailableError();
    }

    const results = await policiesApi.policiesBulkStop({
      PolicyBulkStopBody: { policy_ids: ids },
    });

    return mapBulkStopResult(
      ids,
      results.map(({ policy_id, status }) => ({ id: policy_id, status }))
    );
  }

  const tasksApi = apiCoreStore.tasksApi;
  if (!tasksApi) {
    throw new TasksApiUnavailableError();
  }

  const results = await tasksApi.tasksBulkStop({
    TaskBulkStopBody: { task_ids: ids },
  });

  return mapBulkStopResult(
    ids,
    results.map(({ task_id, status }) => ({ id: task_id, status }))
  );
};
