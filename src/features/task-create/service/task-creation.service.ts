import type {
  PolicyCreateRequestSchema,
  TaskCreateRequestSchema,
  TaskData,
  TaskTargetingMasterSchema,
  PolicyTargetingMastersRequestSchema,
  TaskTargetingMastersRequestSchema,
  TaskTargetingSchema,
  TaskTemplateModel,
} from "@saltbox/saltbox-core-api-client";
import { isValidDataWithAjv } from "@saltbox/saltbox-frontend-common";

import { buildPlacementRequest } from "saltbox-core/features/policy-placement";
import {
  durationInSeconds,
  durationPartsToSeconds,
} from "saltbox-core/shared/components/task-settings/duration-parts";
import type { ExecutionDraft } from "saltbox-core/shared/components/task-settings/execution-values";
import { ExecutionKind } from "saltbox-core/shared/execution";
import { isDefaultTaskTemplate } from "saltbox-core/shared/sls-templates";
import { resolveTemplateDefaultTtlSeconds } from "saltbox-core/shared/utils/job-ttl-utils";
import { apiCoreStore } from "saltbox-core/store";

import { durationValueToSeconds } from "../helpers/duration-parts";
import { getTaskTargeting } from "../helpers/get-task-target-mode";
import type { CompleteTaskConfiguration, TaskCreationContext } from "../type/types";

type ExecutionCreateRequest = TaskCreateRequestSchema | PolicyCreateRequestSchema;

export type TargetingMastersRequest =
  | TaskTargetingMastersRequestSchema
  | PolicyTargetingMastersRequestSchema;

export class TaskCreationService {
  buildCreateRequest(
    formData: CompleteTaskConfiguration,
    context: TaskCreationContext,
    taskTemplate?: TaskTemplateModel
  ): ExecutionCreateRequest {
    const isCustomFunction = isDefaultTaskTemplate(taskTemplate);

    return {
      task_template_id: isCustomFunction ? undefined : formData.task_template_id,
      fun: isCustomFunction ? taskTemplate?.fun : undefined,
      ...(context.executionKind === ExecutionKind.Policy &&
        formData.policy && {
          description: formData.policy.description,
          ...buildPlacementRequest(formData.policy),
        }),
      targeting: this.buildTargeting(context),
      batch_size: formData.batch_size,
      max_jobs_count_at_same_time: formData.max_jobs_count_at_same_time,
      max_retries: formData.max_retries,
      retry_delay: durationValueToSeconds(formData.retry_delay),
      ttl_jobs:
        durationPartsToSeconds(formData.ttl_jobs) ?? resolveTemplateDefaultTtlSeconds(taskTemplate),
      ttl_task: durationPartsToSeconds(formData.ttl_task),
      save_pillars_as_default: formData.save_pillars_as_default,
      data: this.filterTaskData(formData.data, taskTemplate),
    };
  }

  async createTask(request: ExecutionCreateRequest, executionKind: ExecutionKind): Promise<string> {
    if (executionKind === ExecutionKind.Policy) {
      const pending = apiCoreStore.policiesApi?.policyCreate({
        PolicyCreateRequestSchema: request,
      });

      if (!pending) {
        return Promise.reject(new Error("Policies API is not available"));
      }

      const policy = await pending;
      return policy.id;
    }

    const pending = apiCoreStore.tasksApi?.taskCreate({
      TaskCreateRequestSchema: request,
    });

    if (!pending) {
      return Promise.reject(new Error("Tasks API is not available"));
    }

    const task = await pending;
    return task.id;
  }

  buildTargetingMastersBody(
    context: TaskCreationContext,
    taskTemplate?: TaskTemplateModel
  ): TargetingMastersRequest {
    return {
      targeting: this.buildTargeting(context),
      task_template_id: isDefaultTaskTemplate(taskTemplate) ? undefined : taskTemplate?.id,
    };
  }

  async loadTargetingMasters(
    body: TargetingMastersRequest,
    executionKind: ExecutionKind
  ): Promise<Array<TaskTargetingMasterSchema>> {
    const response =
      executionKind === ExecutionKind.Policy
        ? await apiCoreStore.policiesApi?.policyTargetingMasters({
            PolicyTargetingMastersRequestSchema: body,
          })
        : await apiCoreStore.tasksApi?.taskTargetingMasters({
            TaskTargetingMastersRequestSchema: body,
          });

    if (!response) {
      throw new Error("Execution API is not available");
    }

    return response;
  }

  getDefaultConfiguration(
    defaults?: TaskTemplateModel["defaults"]
  ): Pick<CompleteTaskConfiguration, keyof ExecutionDraft> {
    const delay = defaults?.retry_delay;
    return {
      batch_size: typeof defaults?.batch_size === "number" ? defaults.batch_size : 0,
      max_jobs_count_at_same_time:
        typeof defaults?.max_jobs_count_at_same_time === "number"
          ? defaults.max_jobs_count_at_same_time
          : 1,
      max_retries: typeof defaults?.max_retries === "number" ? defaults.max_retries : 1,
      retry_delay: durationInSeconds(
        delay != null && Number.isFinite(delay) && delay >= 0 ? delay : 10
      ),
    };
  }

  private buildTargeting(context: TaskCreationContext): TaskTargetingSchema {
    const targeting = getTaskTargeting(context);
    if (!targeting) throw new Error("Invalid task targeting");
    return targeting;
  }

  private filterTaskData(data: TaskData, taskTemplate?: TaskTemplateModel): TaskData | undefined {
    const { json_schema: schema } = taskTemplate ?? {};

    if (!schema) {
      return data;
    }

    try {
      if (isValidDataWithAjv({ data, schema })) {
        return data;
      }
    } catch {
      return undefined;
    }

    return undefined;
  }
}

export const taskCreationService = new TaskCreationService();
