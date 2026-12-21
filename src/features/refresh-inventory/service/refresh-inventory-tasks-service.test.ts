import { TaskCreateRequestSchemaToJSON } from "@saltbox/saltbox-core-api-client";

import { apiCoreStore } from "saltbox-core/store";

import { getRefreshInventoryTaskTarget } from "../helpers/get-refresh-inventory-task-target";

import {
  createRefreshInventoryTask,
  runRefreshInventoryTask,
} from "./refresh-inventory-tasks-service";

jest.mock("saltbox-core/store", () => ({
  apiCoreStore: {
    tasksApi: { taskCreate: jest.fn().mockResolvedValue({ id: "T" }), taskRun: jest.fn() },
  },
}));

const selected = [{ minion_id: "pc", salt_master: "m2" }];
const filter = { active: true };
it.each([
  { selectedMinions: [], query: {}, expected: {} },
  { selectedMinions: [], query: filter, expected: filter },
  { selectedMinions: selected, query: {}, expected: {} },
  { selectedMinions: selected, query: filter, expected: {} },
])(
  "serializes the inventory target and runs only the created task %j",
  async ({ selectedMinions, query, expected }) => {
    const target = getRefreshInventoryTaskTarget({ selectedMinions, query });
    const created = await createRefreshInventoryTask({
      collectionSlug: "K",
      description: "test",
      minions: target.minions,
      query: target.query,
    });
    const [{ TaskCreateRequestSchema }] = jest.mocked(apiCoreStore.tasksApi.taskCreate).mock
      .calls[0];
    expect(
      JSON.parse(JSON.stringify(TaskCreateRequestSchemaToJSON(TaskCreateRequestSchema)))
    ).toStrictEqual({
      targeting: { collection_slug: "K", minions: selectedMinions, query: expected },
      fun: "state.apply",
      ttl_jobs: 300,
      description: "test",
      data: { kwargs: { mods: "inventory" } },
    });
    await runRefreshInventoryTask(created.id);
    expect(apiCoreStore.tasksApi.taskRun).toHaveBeenCalledWith({ tid: "T" });
  }
);
