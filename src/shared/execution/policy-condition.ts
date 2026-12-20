import { PolicyCondition } from "@saltbox/saltbox-core-api-client";

const LABEL_KEYS = new Map<string, string>([
  [PolicyCondition.Any, "minions.policies.condition-any"],
  [PolicyCondition.OnlySuccess, "minions.policies.condition-only-success"],
  // Условие из прежних зависимостей, которое API больше не принимает.
  ["only_failed", "minions.policies.condition-only-failed"],
]);

export function getPolicyConditionLabelKey(condition: string) {
  return LABEL_KEYS.get(condition);
}
