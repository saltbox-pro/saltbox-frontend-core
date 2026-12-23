import type { PolicyModel, PolicySafeUpdateSchema } from "@saltbox/saltbox-core-api-client";
import isEqual from "lodash-es/isEqual";

import {
  isValidCondition,
  parseWeight,
  policySettingsDraft,
  type PolicySettings,
} from "saltbox-core/features/policy-placement";
import {
  durationInSeconds,
  retryDelaySeconds,
} from "saltbox-core/shared/components/task-settings/duration-parts";
import {
  validExecutionSettings,
  type ExecutionDraft,
} from "saltbox-core/shared/components/task-settings/execution-values";
import { getPolicyMigration } from "saltbox-core/shared/execution";

export type Draft = PolicySettings & ExecutionDraft;

export function initialDraft(policy: PolicyModel): Draft {
  return {
    ...policySettingsDraft(policy),
    batch_size: policy.batch_size,
    max_jobs_count_at_same_time: policy.max_jobs_count_at_same_time,
    max_retries: policy.max_retries,
    retry_delay: durationInSeconds(policy.retry_delay),
  };
}

export function valid(d: Draft) {
  return parseWeight(d.weight) !== undefined && isValidCondition(d) && validExecutionSettings(d);
}

export function values(d: Draft) {
  return {
    description: d.description,
    batch_size: d.batch_size,
    max_jobs_count_at_same_time: d.max_jobs_count_at_same_time,
    max_retries: d.max_retries,
    retry_delay: retryDelaySeconds(d.retry_delay),
    weight: parseWeight(d.weight),
    parent_id: { parent_id: d.parent_id || null, condition: d.parent_id ? d.condition : null },
  };
}
export const migrationOf = (p: PolicyModel) => getPolicyMigration(p.status?.data);
export function resolved(p: PolicyModel) {
  return p.status?.data?.reason === "dependencies_resolved";
}

export function reconcile(base: PolicyModel, input: Draft, fresh: PolicyModel, explicit: boolean) {
  const original = values(initialDraft(base));
  const current = initialDraft(fresh);
  const server = values(current);
  const mine = values(input);
  const draft = { ...input };
  const patch: PolicySafeUpdateSchema = {};
  const conflicts: { key: keyof typeof mine; server: unknown; mine: unknown }[] = [];
  const differences: typeof conflicts = [];
  const deciding =
    !!migrationOf(base)?.blocked && (explicit || !isEqual(original.parent_id, mine.parent_id));
  let changedTree = false;
  let matched = false;
  for (const key of Object.keys(mine) as (keyof typeof mine)[]) {
    const decision = key === "parent_id" && deciding;
    if (!decision && isEqual(original[key], mine[key])) {
      if (!isEqual(original[key], server[key])) {
        Object.assign(draft, { [key]: current[key] });
        if (key === "parent_id") draft.condition = current.condition;
      }
      continue;
    }
    if (key === "weight" || key === "parent_id") changedTree = true;
    const same = isEqual(mine[key], server[key]);
    if (same && (!decision || resolved(fresh))) {
      matched = true;
      continue;
    }
    const difference = { key, server: server[key], mine: mine[key] };
    differences.push(difference);
    if (!isEqual(original[key], server[key]) || (decision && !migrationOf(fresh)?.blocked))
      conflicts.push(difference);
    if (!same || (decision && migrationOf(fresh)?.blocked))
      Object.assign(patch, key === "parent_id" ? mine.parent_id : { [key]: mine[key] });
  }
  return {
    draft,
    patch,
    conflicts,
    differences,
    changedTree,
    deciding,
    outcome: !differences.length
      ? "present"
      : matched || conflicts.length
        ? "partial"
        : "unchanged",
  };
}
