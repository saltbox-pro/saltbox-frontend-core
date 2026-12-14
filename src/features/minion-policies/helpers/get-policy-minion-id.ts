import type { PolicyMinionForPolicySchema } from "@saltbox/saltbox-core-api-client";

export function getPolicyMinionId(policy: PolicyMinionForPolicySchema): string {
  return policy.obj_id || policy.task.id;
}
