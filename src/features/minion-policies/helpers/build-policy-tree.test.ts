import type { TaskMinionForPolicySchema } from "@saltbox/saltbox-core-api-client";

import { buildPolicyTree } from "./build-policy-tree";

function makePolicy(
  taskId: string,
  requirements: Array<{
    task_id: string;
    result_type?: "any" | "only_success" | "only_failed";
  }> = []
): TaskMinionForPolicySchema {
  return {
    id: `tm-${taskId}`,
    created: "2026-01-01T00:00:00Z",
    modified: "2026-01-01T00:00:00Z",
    task_id: taskId,
    status: "pending",
    task: {
      id: taskId,
      description: "",
      requirements,
    },
    task_template: {
      id: `tpl-${taskId}`,
      title: `Policy ${taskId}`,
      name: `policy_${taskId}`,
    },
  } as TaskMinionForPolicySchema;
}

describe("buildPolicyTree", () => {
  it("builds a tree by the first in-collection requirement", () => {
    const policies = [
      makePolicy("root"),
      makePolicy("child", [{ task_id: "root", result_type: "only_success" }]),
      makePolicy("other-root"),
    ];

    const tree = buildPolicyTree(policies);

    expect(tree.map((node) => node.policy.task_id)).toEqual(["root", "other-root"]);
    expect(tree[0].children).toHaveLength(1);
    expect(tree[0].children[0].policy.task_id).toBe("child");
    expect(tree[0].children[0].condition).toBe("only_success");
  });

  it("uses only the first in-collection requirement when several are present", () => {
    const policies = [
      makePolicy("a"),
      makePolicy("b"),
      makePolicy("child", [
        { task_id: "a", result_type: "any" },
        { task_id: "b", result_type: "only_failed" },
      ]),
    ];

    const tree = buildPolicyTree(policies);

    expect(tree.map((node) => node.policy.task_id)).toEqual(["a", "b"]);
    expect(tree[0].children.map((node) => node.policy.task_id)).toEqual(["child"]);
    expect(tree[0].children[0].condition).toBe("any");
    expect(tree[1].children).toEqual([]);
  });

  it("breaks cycles so every policy stays visible as a root or descendant", () => {
    const policies = [
      makePolicy("a", [{ task_id: "b", result_type: "any" }]),
      makePolicy("b", [{ task_id: "a", result_type: "any" }]),
    ];

    const tree = buildPolicyTree(policies);
    const flatIds = tree.flatMap((node) => [
      node.policy.task_id,
      ...node.children.map((child) => child.policy.task_id),
    ]);

    expect(flatIds.sort()).toEqual(["a", "b"]);
    expect(tree.length).toBeGreaterThanOrEqual(1);
  });
});
