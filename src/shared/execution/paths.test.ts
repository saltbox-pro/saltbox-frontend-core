import { buildExecutionPagePath } from "./paths";
import { ExecutionKind } from "./types";

describe("buildExecutionPagePath", () => {
  it("builds list-context cards for tasks and policies", () => {
    expect(buildExecutionPagePath(ExecutionKind.Task, "task-1")).toBe("/core/task/task-1");
    expect(buildExecutionPagePath(ExecutionKind.Policy, "policy-1")).toBe("/core/policy/policy-1");
  });

  it("builds collection cards for tasks and policies", () => {
    expect(buildExecutionPagePath(ExecutionKind.Task, "task-1", "root")).toBe(
      "/core/minions/root/tasks/task-1"
    );
    expect(buildExecutionPagePath(ExecutionKind.Policy, "policy-1", "root")).toBe(
      "/core/minions/root/policies/policy-1"
    );
  });
});
