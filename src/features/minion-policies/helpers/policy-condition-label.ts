import { PolicyRequirementResultType } from "@saltbox/saltbox-core-api-client-next";

export const POLICY_CONDITION_LABEL_KEY: Record<PolicyRequirementResultType, string> = {
  [PolicyRequirementResultType.Any]: "minions.policies.condition-any",
  [PolicyRequirementResultType.OnlySuccess]: "minions.policies.condition-only-success",
  [PolicyRequirementResultType.OnlyFailed]: "minions.policies.condition-only-failed",
};
