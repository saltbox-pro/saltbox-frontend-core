import type { TaskData } from "@saltbox/saltbox-core-api-client";
import { deepOmitUndefined } from "@saltbox/saltbox-frontend-common";

import type { ExecutionDraft } from "saltbox-core/shared/components/task-settings/execution-values";

import type { PolicySettings, TaskConfigurationFormData } from "../type/types";

type Settings = Partial<Omit<TaskConfigurationFormData, "data" | "task_template_id" | "policy">>;

export function resolveTaskSettings(settings: Settings, defaults: ExecutionDraft) {
  return {
    batch_size: settings.batch_size ?? defaults.batch_size,
    max_jobs_count_at_same_time:
      settings.max_jobs_count_at_same_time ?? defaults.max_jobs_count_at_same_time,
    max_retries: settings.max_retries ?? defaults.max_retries,
    retry_delay: settings.retry_delay ?? defaults.retry_delay,
    ttl_jobs: settings.ttl_jobs,
    ttl_task: settings.ttl_task,
    save_pillars_as_default: settings.save_pillars_as_default ?? true,
  };
}

type BuildTaskConfigurationFormDataParams = {
  templateId: string;
  settings: Settings;
  policy?: PolicySettings;
  data?: TaskData;
  defaults: ExecutionDraft;
};

export function buildTaskConfigurationFormData({
  templateId,
  settings,
  policy,
  data = {},
  defaults,
}: BuildTaskConfigurationFormDataParams): TaskConfigurationFormData {
  return {
    ...(policy && { policy }),
    task_template_id: templateId,
    ...resolveTaskSettings(settings, defaults),
    data: deepOmitUndefined(data),
  };
}
