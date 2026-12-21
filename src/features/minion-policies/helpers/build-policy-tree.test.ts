import type {
  PolicyCondition,
  PolicyMinionForPolicySchema,
} from "@saltbox/saltbox-core-api-client";

import { buildPolicyTree } from "./build-policy-tree";
import { getPolicyMinionId } from "./get-policy-minion-id";

function makePolicy(
  policyId: string,
  parentId: string | null = null,
  condition: PolicyCondition | null = null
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
      created: "2026-01-01T00:00:00Z",
      parent_id: parentId,
      condition,
    },
    task_template: {
      id: `tpl-${policyId}`,
      title: `Policy ${policyId}`,
      name: `policy_${policyId}`,
    },
  } as PolicyMinionForPolicySchema;
}

describe("buildPolicyTree", () => {
  it("builds a tree by parent_id", () => {
    const policies = [
      makePolicy("root"),
      makePolicy("child", "root", "only_success"),
      makePolicy("other-root"),
    ];

    const tree = buildPolicyTree(policies);

    expect(tree.map((node) => getPolicyMinionId(node.policy))).toEqual(["root", "other-root"]);
    expect(tree[0].children).toHaveLength(1);
    expect(getPolicyMinionId(tree[0].children[0].policy)).toBe("child");
    expect(tree[0].children[0].policy.task.condition).toBe("only_success");
  });

  it("preserves API positions and keeps a missing parent's child visible", () => {
    const tree = buildPolicyTree([
      makePolicy("child", "later", "any"),
      makePolicy("orphan", "missing", "only_success"),
      makePolicy("later"),
    ]);
    expect(tree).toMatchObject([
      {
        position: 2,
        policy: { obj_id: "orphan", task: { parent_id: "missing", condition: "only_success" } },
      },
      {
        position: 3,
        policy: { task: { condition: null } },
        children: [{ position: 1, policy: { task: { condition: "any" } } }],
      },
    ]);
  });

  it("keeps the API order of siblings with equal weights", () => {
    const first = makePolicy("z", "root", "any");
    const second = makePolicy("a", "root", "only_success");
    first.task.weight = 100;
    second.task.weight = 100;

    const [root] = buildPolicyTree([makePolicy("root"), first, second]);

    expect(root.children.map(({ policy }) => policy.task.id)).toEqual(["z", "a"]);
  });

  it("breaks cycles so every policy stays visible as a root or descendant", () => {
    const policies = [makePolicy("a", "b", "any"), makePolicy("b", "a", "any")];

    const tree = buildPolicyTree(policies);
    const flatIds = tree.flatMap((node) => [
      getPolicyMinionId(node.policy),
      ...node.children.map((child) => getPolicyMinionId(child.policy)),
    ]);

    expect(flatIds.sort()).toEqual(["a", "b"]);
    expect(tree.length).toBeGreaterThanOrEqual(1);
  });
});
