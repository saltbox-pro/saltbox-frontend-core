import type { PolicyMinionForPolicySchema } from "@saltbox/saltbox-core-api-client";

import { getPolicyMinionId } from "./get-policy-minion-id";

export type PolicyTreeNode = {
  policy: PolicyMinionForPolicySchema;
  position: number;
  children: PolicyTreeNode[];
};

function breakParentCycles(parentByPolicyId: Map<string, string | null>): void {
  const visited = new Set<string>();
  for (const policyId of parentByPolicyId.keys()) {
    const seen = new Set<string>();
    let current: string | null = policyId;

    while (current != null && !visited.has(current)) {
      if (seen.has(current)) {
        parentByPolicyId.set(current, null);
        break;
      }

      seen.add(current);
      current = parentByPolicyId.get(current) ?? null;
    }
    for (const id of seen) visited.add(id);
  }
}

export function buildPolicyTree(policies: PolicyMinionForPolicySchema[]): PolicyTreeNode[] {
  const nodes = policies.map<PolicyTreeNode>((policy, index) => ({
    policy,
    position: index + 1,
    children: [],
  }));
  const byId = new Map(nodes.map((node) => [getPolicyMinionId(node.policy), node]));
  const parents = new Map(
    policies.map((policy) => [getPolicyMinionId(policy), policy.task.parent_id ?? null])
  );
  breakParentCycles(parents);

  const roots: PolicyTreeNode[] = [];
  for (const node of nodes) {
    const parentId = parents.get(getPolicyMinionId(node.policy));
    const parent = parentId ? byId.get(parentId) : undefined;
    // В выдаче конкретного клиента может не оказаться строки родителя.
    if (parent) parent.children.push(node);
    else roots.push(node);
  }
  return roots;
}
