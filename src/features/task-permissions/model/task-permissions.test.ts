import { TaskStatusCodeFromJSON } from "@saltbox/saltbox-core-api-client";

import { type ExecutionStatus } from "saltbox-core/shared/execution";

import { getTaskPermissions } from "./task-permissions";

it.each<[ExecutionStatus | undefined, number, boolean, boolean, boolean]>([
  ["created", 0, true, false, false],
  ["running", 1, false, true, true],
  ["stopping", 1, false, false, false],
  ["stopped", 1, true, false, true],
  ["finished", 0, false, false, false],
  ["finished", 2, false, false, true],
  ["wait_minions", 0, false, true, false],
  ["wait_minions", 1, false, true, true],
  [TaskStatusCodeFromJSON("future_status"), 1, false, false, false],
  [undefined, 1, false, false, false],
])("%s with %i failures", (taskStatus, failedCount, canRun, canStop, canRestartFailed) => {
  expect(getTaskPermissions({ taskStatus, failedCount })).toEqual({
    canRun,
    canStop,
    canRestartFailed,
  });
});
