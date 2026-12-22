import {
  CollectionModel,
  PolicyCreateRequestSchema,
  TaskCreateRequestSchema,
  TaskData,
  TaskTargetMinion,
  TaskTemplateModel,
} from "@saltbox/saltbox-core-api-client";
import { ReactNode } from "react";
import type { OptionList } from "react-querybuilder";

import type { PlacementDraft } from "saltbox-core/features/policy-placement";
import { ExecutionKind } from "saltbox-core/shared/execution";
import type { DurationFieldUnit } from "saltbox-core/shared/utils/job-modal-utils";

export type SelectedTaskTemplate =
  | { kind: "template"; sourceId: string; templateId: string; sourceName?: string }
  | { kind: "custom-function"; fun: string };

export type TaskDurationParts = {
  value: number | null;
  unit: DurationFieldUnit;
};

export type TaskDurationValue = {
  value: number;
  unit: DurationFieldUnit;
};

export type PolicySettings = PlacementDraft & { description: string };

export type TaskConfigurationFormData = {
  policy?: PolicySettings;
  task_template_id: string;
  batch_size: number;
  max_retries: number;
  retry_delay: TaskDurationParts;
  max_jobs_count_at_same_time: number;
  ttl_jobs?: TaskDurationParts;
  ttl_task?: TaskDurationParts;
  save_pillars_as_default: boolean;
  data: TaskData;
};

export type CompleteTaskConfiguration = Omit<
  TaskConfigurationFormData,
  "retry_delay" | "ttl_jobs" | "ttl_task"
> & {
  retry_delay: TaskDurationValue;
  ttl_jobs?: TaskDurationValue;
  ttl_task?: TaskDurationValue;
};

export type TaskSettingsFormValues = Omit<TaskConfigurationFormData, "data" | "policy"> &
  Partial<PolicySettings>;

export type TaskOverviewData = {
  template: TaskTemplateModel;
  configuration: CompleteTaskConfiguration;
  context: TaskCreationContext;
};

export type TaskTemplateDraft = {
  configuration: TaskConfigurationFormData;
  showAdvanced: boolean;
};

export type TaskCreationContext = {
  executionKind: ExecutionKind;
  collection?: CollectionModel;
  minionList?: Array<TaskTargetMinion>;
  query?: object;
  queryFilterSchema?: OptionList;
  slug: string;
  renderPluginButtons?: (data: PluginRenderData, handlers: PluginRenderHandlers) => ReactNode;
};

export type PluginRenderHandlers = {
  onHandoff: () => void;
};

export type PluginRenderData = {
  taskCreateRequest: TaskCreateRequestSchema | PolicyCreateRequestSchema;
  templateDescription: string;
  collectionName?: string;
};
