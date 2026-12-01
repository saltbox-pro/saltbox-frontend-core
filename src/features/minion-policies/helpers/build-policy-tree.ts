import type {
  TaskMinionForPolicySchema,
  TaskRequirementResultType,
} from "@saltbox/saltbox-core-api-client";

export type PolicyTreeNode = {
  policy: TaskMinionForPolicySchema;
  condition: TaskRequirementResultType | null;
  children: PolicyTreeNode[];
};

function resolveParentTaskId(
  policy: TaskMinionForPolicySchema,
  byTaskId: Map<string, TaskMinionForPolicySchema>
): string | null {
  const requirements = policy.task.requirements ?? [];
  const inCollectionRequirement = requirements.find((requirement) =>
    byTaskId.has(requirement.task_id)
  );

  return inCollectionRequirement?.task_id ?? null;
}

function breakParentCycles(parentByTaskId: Map<string, string | null>): void {
  for (const taskId of parentByTaskId.keys()) {
    const seen = new Set<string>();
    let current: string | null = taskId;

    while (current != null) {
      if (seen.has(current)) {
        parentByTaskId.set(current, null);
        break;
      }

      seen.add(current);
      current = parentByTaskId.get(current) ?? null;
    }
  }
}

export function buildPolicyTree(policies: TaskMinionForPolicySchema[]): PolicyTreeNode[] {
  const byTaskId = new Map(policies.map((policy) => [policy.task_id, policy]));
  const parentByTaskId = new Map<string, string | null>();

  for (const policy of policies) {
    parentByTaskId.set(policy.task_id, resolveParentTaskId(policy, byTaskId));
  }

  breakParentCycles(parentByTaskId);

  const childrenByParent = new Map<string | null, TaskMinionForPolicySchema[]>();

  for (const policy of policies) {
    const parentTaskId = parentByTaskId.get(policy.task_id) ?? null;
    const siblings = childrenByParent.get(parentTaskId) ?? [];
    siblings.push(policy);
    childrenByParent.set(parentTaskId, siblings);
  }

  const walk = (parentTaskId: string | null): PolicyTreeNode[] => {
    const siblings = childrenByParent.get(parentTaskId) ?? [];

    return siblings.map((policy) => {
      const requirements = policy.task.requirements ?? [];
      const parentRequirement =
        parentTaskId == null
          ? undefined
          : requirements.find((requirement) => requirement.task_id === parentTaskId);

      return {
        policy,
        condition: parentRequirement?.result_type ?? null,
        children: walk(policy.task_id),
      };
    });
  };

  return walk(null);
}
