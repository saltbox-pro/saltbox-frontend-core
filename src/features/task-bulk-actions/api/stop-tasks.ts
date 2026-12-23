import { ExecutionKind, ExecutionStatus } from "saltbox-core/shared/execution";
import { isApiNotFoundError } from "saltbox-core/shared/helpers/is-api-not-found-error";
import { apiCoreStore } from "saltbox-core/store";

import type { BulkActionItem } from "../model/get-stoppable-tasks";
import { mapBulkStopResult, type TaskBulkActionResult } from "../model/map-bulk-stop-result";

import { TasksApiUnavailableError } from "./tasks-api-unavailable-error";

const CHECK_BATCH_SIZE = 4;
const knownStatuses = new Set(Object.values(ExecutionStatus));

export type StopCheck = { id: string; status: ExecutionStatus | "not-found" | "unknown-status" };

function checkedStatus(status?: ExecutionStatus): StopCheck["status"] {
  return status && knownStatuses.has(status) ? status : "unknown-status";
}

export async function checkMissingStops(
  ids: string[],
  page: BulkActionItem[],
  kind: ExecutionKind
): Promise<StopCheck[]> {
  if (!ids.length) return [];

  const visible = new Map(page.map((item) => [item.id, item.status?.type]));
  const check = async (id: string): Promise<StopCheck> => {
    const status = visible.get(id);
    if (status) return { id, status: checkedStatus(status) };
    try {
      const item =
        kind === ExecutionKind.Policy
          ? await apiCoreStore.policiesApi?.policyRetrieve({ pid: id })
          : await apiCoreStore.tasksApi?.taskRetrieve({ tid: id });
      return {
        id,
        status: item?.id === id ? checkedStatus(item.status?.type) : "unknown-status",
      };
    } catch (error) {
      return { id, status: isApiNotFoundError(error) ? "not-found" : "unknown-status" };
    }
  };
  const checks: StopCheck[] = [];
  for (let start = 0; start < ids.length; start += CHECK_BATCH_SIZE) {
    checks.push(...(await Promise.all(ids.slice(start, start + CHECK_BATCH_SIZE).map(check))));
  }
  return checks;
}

export const stopTasks = async (
  tasks: BulkActionItem[],
  executionKind: ExecutionKind
): Promise<TaskBulkActionResult> => {
  if (!tasks.length) return mapBulkStopResult([], []);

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
