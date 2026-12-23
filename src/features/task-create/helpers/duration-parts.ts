import { convertDurationUnitToSeconds } from "@saltbox/saltbox-frontend-common";

import { validExecutionSettings } from "saltbox-core/shared/components/task-settings/execution-values";

import type {
  CompleteTaskConfiguration,
  TaskConfigurationFormData,
  TaskDurationParts,
  TaskDurationValue,
} from "../type/types";

const isDurationValue = (
  parts: TaskDurationParts<string | number> | undefined
): parts is TaskDurationValue =>
  typeof parts?.value === "number" && Number.isFinite(parts.value) && parts.value >= 0;

export const durationValueToSeconds = (parts: TaskDurationValue): number =>
  convertDurationUnitToSeconds(parts.value, parts.unit);

export const isCompleteTaskConfiguration = (
  configuration: Partial<TaskConfigurationFormData>
): configuration is CompleteTaskConfiguration =>
  typeof configuration.task_template_id === "string" &&
  (configuration.policy
    ? validExecutionSettings(configuration)
    : typeof configuration.batch_size === "number" &&
      typeof configuration.max_jobs_count_at_same_time === "number" &&
      typeof configuration.max_retries === "number") &&
  typeof configuration.save_pillars_as_default === "boolean" &&
  configuration.data != null &&
  isDurationValue(configuration.retry_delay) &&
  (configuration.ttl_jobs == null || isDurationValue(configuration.ttl_jobs)) &&
  (configuration.ttl_task == null || isDurationValue(configuration.ttl_task));
