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
import { ExecutionKind } from "saltbox-core/shared/execution";
import { isDefaultTaskTemplate } from "saltbox-core/shared/sls-templates";
import { resolveTemplateDefaultTtlSeconds } from "saltbox-core/shared/utils/job-ttl-utils";
import { apiCoreStore } from "saltbox-core/store";

import { durationPartsToSeconds, durationValueToSeconds } from "../helpers/duration-parts";
import { getTaskTargeting } from "../helpers/get-task-target-mode";
import type {
  CompleteTaskConfiguration,
  TaskConfigurationFormData,
  TaskCreationContext,
} from "../type/types";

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
      max_retries: formData.max_retries,
      retry_delay: durationValueToSeconds(formData.retry_delay),
      max_jobs_count_at_same_time: formData.max_jobs_count_at_same_time,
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

  getDefaultConfiguration(): Pick<
    TaskConfigurationFormData,
    "batch_size" | "max_retries" | "retry_delay" | "max_jobs_count_at_same_time"
  > {
    return {
      batch_size: 0,
      max_retries: 1,
      retry_delay: { value: 10, unit: "seconds" },
      max_jobs_count_at_same_time: 1,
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
