import type { PolicyModel } from "@saltbox/saltbox-core-api-client";
import pick from "lodash-es/pick";

import type { positionOf } from "saltbox-core/features/policy-placement";
import type { TaskStore } from "saltbox-core/store";

import type { Draft } from "../helpers/policy-edit";

import type { PolicyEditor } from "./policy-editor";

export type Position = ReturnType<typeof positionOf>;

type Submission = {
  base: ReturnType<typeof baseline>;
  draft: Draft;
  explicit: boolean;
};

export const remainingDrafts = new WeakMap<TaskStore, Submission>();
type Unconfirmed = Submission & { release: () => void };
export const pending = new Map<string, PolicyEditor | Unconfirmed>();

export function baseline(policy: PolicyModel) {
  return pick(policy, [
    "id",
    "description",
    "parent_id",
    "condition",
    "weight",
    "batch_size",
    "max_jobs_count_at_same_time",
    "max_retries",
    "retry_delay",
    "status",
  ] as const);
}
