import type { PolicyMinionForPolicySchema } from "@saltbox/saltbox-core-api-client";

import { buildPolicyTree } from "./build-policy-tree";
import { getPolicyMinionId } from "./get-policy-minion-id";

function makePolicy(
  policyId: string,
  requirements: Array<{
    task_id: string;
    result_type?: "any" | "only_success" | "only_failed";
  }> = []
): PolicyMinionForPolicySchema {
  return {
    id: `tm-${policyId}`,
    created: "2026-01-01T00:00:00Z",
    modified: "2026-01-01T00:00:00Z",
    obj_id: policyId,
    status: "pending",
    task: {
      id: policyId,
      description: "",
      requirements,
    },
    task_template: {
      id: `tpl-${policyId}`,
      title: `Policy ${policyId}`,
      name: `policy_${policyId}`,
    },
  } as PolicyMinionForPolicySchema;
}

describe("buildPolicyTree", () => {
  it("builds a tree by the first in-collection requirement", () => {
    const policies = [
      makePolicy("root"),
      makePolicy("child", [{ task_id: "root", result_type: "only_success" }]),
      makePolicy("other-root"),
    ];

    const tree = buildPolicyTree(policies);

    expect(tree.map((node) => getPolicyMinionId(node.policy))).toEqual(["root", "other-root"]);
    expect(tree[0].children).toHaveLength(1);
    expect(getPolicyMinionId(tree[0].children[0].policy)).toBe("child");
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

    expect(tree.map((node) => getPolicyMinionId(node.policy))).toEqual(["a", "b"]);
    expect(tree[0].children.map((node) => getPolicyMinionId(node.policy))).toEqual(["child"]);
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
      getPolicyMinionId(node.policy),
      ...node.children.map((child) => getPolicyMinionId(child.policy)),
    ]);

    expect(flatIds.sort()).toEqual(["a", "b"]);
    expect(tree.length).toBeGreaterThanOrEqual(1);
  });
});
