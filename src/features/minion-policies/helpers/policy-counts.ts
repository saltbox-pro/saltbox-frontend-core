import type { MinionPolicyGroupSchema } from "@saltbox/saltbox-core-api-client-next";

export function buildPolicyCountByCollectionId(
  groups: MinionPolicyGroupSchema[]
): Record<string, number> {
  const counts: Record<string, number> = {};

  for (const group of groups) {
    const count = group.policies?.length ?? 0;
    if (count > 0) {
      counts[group.target_collection.id] = count;
    }
  }

  return counts;
}
