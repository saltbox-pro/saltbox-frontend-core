import {
  type BaseTaskMinionsCountAggregation,
  type PolicyListResponseSchema,
  type PolicyMinionListResponse,
  type PolicyMinionsCountAggregation,
  type PolicyModel,
  type TaskListResponseSchema,
  type TaskMinionListResponse,
  type TaskModel,
} from "@saltbox/saltbox-core-api-client";
import { parseApiDatetime } from "@saltbox/saltbox-frontend-common";

export const ExecutionKind = {
  Task: "task",
  Policy: "policy",
} as const;

export type ExecutionKind = (typeof ExecutionKind)[keyof typeof ExecutionKind];

export const ExecutionStatus = {
  Created: "created",
  Running: "running",
  Stopping: "stopping",
  Stopped: "stopped",
  Finished: "finished",
  WaitMinions: "wait_minions",
} as const;

export type ExecutionStatus = (typeof ExecutionStatus)[keyof typeof ExecutionStatus];

export const ExecutionMinionStatus = {
  Pending: "pending",
  Busy: "busy",
  InWork: "in_work",
  Success: "success",
  Failed: "failed",
  Blocked: "blocked",
  Unreachable: "unreachable",
} as const;

export type ExecutionMinionStatus =
  (typeof ExecutionMinionStatus)[keyof typeof ExecutionMinionStatus];

export type ExecutionModel = TaskModel | PolicyModel;
export type ExecutionListItem = TaskListResponseSchema | PolicyListResponseSchema;
export type ExecutionMinionRow = TaskMinionListResponse | PolicyMinionListResponse;
export type ExecutionMinionsCount =
  | BaseTaskMinionsCountAggregation
  | PolicyMinionsCountAggregation
  | null
  | undefined;

export function latestExecution<T extends { modified: string }>(
  current: T,
  incoming: Partial<T> & { modified: string }
): T {
  if (
    incoming.modified !== current.modified &&
    parseApiDatetime(incoming.modified).isBefore(parseApiDatetime(current.modified))
  ) {
    return current;
  }
  // Пропущенные в событии поля сохраняются. Явные null снимают связь с родителем.
  return { ...current, ...incoming };
}

export function hasPolicyFields(model: object): boolean {
  return "weight" in model || "parent_id" in model || "condition" in model;
}

export function isPolicyExecution(
  model: ExecutionModel | ExecutionListItem | null | undefined
): model is PolicyModel | PolicyListResponseSchema {
  return model != null && hasPolicyFields(model);
}

export function resolveExecutionKind(
  model: ExecutionModel | ExecutionListItem | null | undefined,
  fallback: ExecutionKind = ExecutionKind.Task
): ExecutionKind {
  return isPolicyExecution(model) ? ExecutionKind.Policy : fallback;
}
