import {
  TaskCreateRequestSchemaToJSON,
  TaskTargetingMastersRequestSchemaToJSON,
  PolicyCreateRequestSchemaToJSON,
  PolicyTargetingMastersRequestSchemaToJSON,
} from "@saltbox/saltbox-core-api-client";

import { ExecutionKind } from "saltbox-core/shared/execution";
import { buildDefaultTaskTemplate } from "saltbox-core/shared/sls-templates";
import { apiCoreStore } from "saltbox-core/store";

import { type CompleteTaskConfiguration } from "../type/types";

import { taskCreationService as service } from "./task-creation.service";

jest.mock("saltbox-core/store", () => ({
  apiCoreStore: {
    tasksApi: {
      taskCreate: jest.fn().mockResolvedValue({ id: "T" }),
      taskTargetingMasters: jest.fn().mockResolvedValue([]),
    },
    policiesApi: {
      policyCreate: jest.fn().mockResolvedValue({ id: "P" }),
      policyTargetingMasters: jest.fn().mockResolvedValue([]),
    },
  },
}));

const wire = (value: unknown) => JSON.parse(JSON.stringify(value));
const form: CompleteTaskConfiguration = {
  task_template_id: "template",
  batch_size: 0,
  max_retries: 2,
  retry_delay: { value: 15, unit: "seconds" },
  max_jobs_count_at_same_time: 1,
  ttl_jobs: { value: 1, unit: "minutes" },
  ttl_task: { value: 0, unit: "seconds" },
  save_pillars_as_default: false,
  data: { kwargs: { key: "value" } },
};
const collection = { collection_slug: "K" };
const query = { active: true };
const minions = [
  { minion_id: "pc", salt_master: "m1" },
  { minion_id: "pc", salt_master: "m2" },
];
const minionList = minions.map((item, mid) => ({ ...item, mid: String(mid) }));

describe.each([true, false])("custom function: %s", (custom) => {
  const template = {
    ...buildDefaultTaskTemplate("test.ping"),
    id: custom ? "" : "template",
    json_schema: undefined,
  };
  const source = custom ? { fun: "test.ping" } : { task_template_id: "template" };
  it.each([
    [ExecutionKind.Task, {}, collection],
    [ExecutionKind.Task, { query }, { ...collection, query }],
    [ExecutionKind.Task, { minionList }, { ...collection, minions }],
    [ExecutionKind.Task, { query, minionList }, { ...collection, minions }],
    [ExecutionKind.Policy, {}, collection],
  ] as const)(
    "sends the same target to preview and create for %s %j",
    async (executionKind, options, targeting) => {
      const context = { slug: "K", executionKind, ...options };
      const policy = executionKind === ExecutionKind.Policy;
      const body = service.buildTargetingMastersBody(context, template);
      const request = service.buildCreateRequest(form, context, template);
      await service.loadTargetingMasters(body, executionKind);
      expect(
        policy
          ? apiCoreStore.policiesApi.policyTargetingMasters
          : apiCoreStore.tasksApi.taskTargetingMasters
      ).toHaveBeenCalledWith(
        policy
          ? { PolicyTargetingMastersRequestSchema: body }
          : { TaskTargetingMastersRequestSchema: body }
      );
      expect(await service.createTask(request, executionKind)).toBe(policy ? "P" : "T");
      expect(
        policy ? apiCoreStore.policiesApi.policyCreate : apiCoreStore.tasksApi.taskCreate
      ).toHaveBeenCalledWith(
        policy ? { PolicyCreateRequestSchema: request } : { TaskCreateRequestSchema: request }
      );
      expect(
        wire(
          (policy
            ? PolicyTargetingMastersRequestSchemaToJSON
            : TaskTargetingMastersRequestSchemaToJSON)(body)
        )
      ).toStrictEqual({ ...(custom ? {} : source), targeting });
      expect(
        wire((policy ? PolicyCreateRequestSchemaToJSON : TaskCreateRequestSchemaToJSON)(request))
      ).toStrictEqual(
        wire({
          ...form,
          task_template_id: undefined,
          ...source,
          targeting,
          ttl_jobs: 60,
          ttl_task: 0,
          retry_delay: 15,
        })
      );
    }
  );
});

it.each([
  { slug: "" },
  { slug: "K", minionList: [] },
  { slug: "K", minionList: [{ minion_id: "pc", salt_master: "" }] },
  { slug: "K", executionKind: ExecutionKind.Policy, minionList },
  { slug: "K", executionKind: ExecutionKind.Policy, query },
])("refuses to broaden invalid targeting %j", (options) => {
  const context = { executionKind: ExecutionKind.Task, ...options };
  expect(() => service.buildTargetingMastersBody(context)).toThrow("Invalid task targeting");
  expect(() => service.buildCreateRequest(form, context)).toThrow("Invalid task targeting");
});

it("sends placement and description only when creating a policy", () => {
  const context = { slug: "K", executionKind: ExecutionKind.Policy };
  const policy = { description: "setup", weight: "0", parent_id: "P", condition: "any" as const };
  const request = service.buildCreateRequest({ ...form, policy }, context);
  expect(wire(PolicyCreateRequestSchemaToJSON(request))).toMatchObject({ ...policy, weight: 0 });
  expect(service.buildTargetingMastersBody(context)).toEqual({ targeting: collection });
  const task = { ...context, executionKind: ExecutionKind.Task };
  expect(service.buildCreateRequest({ ...form, policy }, task)).toStrictEqual(
    service.buildCreateRequest(form, task)
  );
});
