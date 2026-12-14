import type {
  PolicyMinionForPolicySchema,
  PolicyRequirementResultType,
} from "@saltbox/saltbox-core-api-client";

import { getPolicyMinionId } from "./get-policy-minion-id";

export type PolicyTreeNode = {
  policy: PolicyMinionForPolicySchema;
  condition: PolicyRequirementResultType | null;
  children: PolicyTreeNode[];
};

function resolveParentPolicyId(
  policy: PolicyMinionForPolicySchema,
  byPolicyId: Map<string, PolicyMinionForPolicySchema>
): string | null {
  const requirements = policy.task.requirements ?? [];
  const inCollectionRequirement = requirements.find((requirement) =>
    byPolicyId.has(requirement.task_id)
  );

  return inCollectionRequirement?.task_id ?? null;
}

function breakParentCycles(parentByPolicyId: Map<string, string | null>): void {
  for (const policyId of parentByPolicyId.keys()) {
    const seen = new Set<string>();
    let current: string | null = policyId;

    while (current != null) {
      if (seen.has(current)) {
        parentByPolicyId.set(current, null);
        break;
      }

      seen.add(current);
      current = parentByPolicyId.get(current) ?? null;
    }
  }
}

export function buildPolicyTree(policies: PolicyMinionForPolicySchema[]): PolicyTreeNode[] {
  const byPolicyId = new Map(policies.map((policy) => [getPolicyMinionId(policy), policy]));
  const parentByPolicyId = new Map<string, string | null>();

  for (const policy of policies) {
    parentByPolicyId.set(getPolicyMinionId(policy), resolveParentPolicyId(policy, byPolicyId));
  }

  breakParentCycles(parentByPolicyId);

  const childrenByParent = new Map<string | null, PolicyMinionForPolicySchema[]>();

  for (const policy of policies) {
    const parentPolicyId = parentByPolicyId.get(getPolicyMinionId(policy)) ?? null;
    const siblings = childrenByParent.get(parentPolicyId) ?? [];
    siblings.push(policy);
    childrenByParent.set(parentPolicyId, siblings);
  }

  const walk = (parentPolicyId: string | null): PolicyTreeNode[] => {
    const siblings = childrenByParent.get(parentPolicyId) ?? [];

    return siblings.map((policy) => {
      const requirements = policy.task.requirements ?? [];
      const parentRequirement =
        parentPolicyId == null
          ? undefined
          : requirements.find((requirement) => requirement.task_id === parentPolicyId);

      return {
        policy,
        condition: parentRequirement?.result_type ?? null,
        children: walk(getPolicyMinionId(policy)),
      };
    });
  };

  return walk(null);
}
