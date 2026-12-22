import type { TaskData } from "@saltbox/saltbox-core-api-client";
import { deepOmitUndefined } from "@saltbox/saltbox-frontend-common";

import type { PolicySettings, TaskConfigurationFormData } from "../type/types";

type ConfigurationDefaults = Pick<
  TaskConfigurationFormData,
  "batch_size" | "max_retries" | "retry_delay" | "max_jobs_count_at_same_time"
>;

type BuildTaskConfigurationFormDataParams = {
  templateId: string;
  settings: Partial<Omit<TaskConfigurationFormData, "data" | "task_template_id" | "policy">>;
  policy?: PolicySettings;
  data?: TaskData;
  defaults: ConfigurationDefaults;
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
    batch_size: settings.batch_size ?? defaults.batch_size,
    max_retries: settings.max_retries ?? defaults.max_retries,
    retry_delay: settings.retry_delay ?? defaults.retry_delay,
    max_jobs_count_at_same_time:
      settings.max_jobs_count_at_same_time ?? defaults.max_jobs_count_at_same_time,
    ttl_jobs: settings.ttl_jobs,
    ttl_task: settings.ttl_task,
    data: deepOmitUndefined(data),
    save_pillars_as_default: settings.save_pillars_as_default ?? true,
  };
}
