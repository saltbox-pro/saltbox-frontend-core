import { retryDelaySeconds, type RetryDelayDraft } from "./duration-parts";

export const executionMinimums = {
  batch_size: 0,
  max_jobs_count_at_same_time: 1,
  max_retries: 0,
} as const;

export type ExecutionNumberField = keyof typeof executionMinimums;
export type ExecutionNumbers<T = number | string> = Record<ExecutionNumberField, T>;
export type ExecutionDraft = ExecutionNumbers & { retry_delay: RetryDelayDraft };

function validInteger(value: unknown, min: number) {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= min;
}

export function validExecutionSettings(draft: Partial<ExecutionDraft>) {
  return (
    validInteger(draft.batch_size, executionMinimums.batch_size) &&
    validInteger(
      draft.max_jobs_count_at_same_time,
      executionMinimums.max_jobs_count_at_same_time
    ) &&
    validInteger(draft.max_retries, executionMinimums.max_retries) &&
    retryDelaySeconds(draft.retry_delay) !== undefined
  );
}
