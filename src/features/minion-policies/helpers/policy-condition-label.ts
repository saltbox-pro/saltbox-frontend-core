import { TaskRequirementResultType } from "@saltbox/saltbox-core-api-client";

export const POLICY_CONDITION_LABEL_KEY: Record<TaskRequirementResultType, string> = {
  [TaskRequirementResultType.Any]: "minions.policies.condition-any",
  [TaskRequirementResultType.OnlySuccess]: "minions.policies.condition-only-success",
  [TaskRequirementResultType.OnlyFailed]: "minions.policies.condition-only-failed",
};
