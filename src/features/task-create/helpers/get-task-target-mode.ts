import type { TaskTargetingSchema } from "@saltbox/saltbox-core-api-client";
import { isMongoQueryEmpty } from "@saltbox/saltbox-frontend-common";

import { ExecutionKind } from "saltbox-core/shared/execution";

import type { TaskCreationContext } from "../type/types";

export type TaskTargetMode = "selected" | "filtered" | "whole-collection";

export function getTaskTargetMode(
  context: Pick<TaskCreationContext, "minionList" | "query">
): TaskTargetMode {
  if (context.minionList?.length) {
    return "selected";
  }

  if (!isMongoQueryEmpty(context.query)) {
    return "filtered";
  }

  return "whole-collection";
}

export function getTaskTargeting({
  slug,
  collection,
  minionList,
  query,
  executionKind,
}: TaskCreationContext): TaskTargetingSchema | undefined {
  if (!slug?.trim() || (collection && collection.slug !== slug)) return;
  const target = { collection_slug: slug };
  if (executionKind === ExecutionKind.Policy)
    return minionList || !isMongoQueryEmpty(query) ? undefined : target;
  if (minionList !== undefined) {
    if (
      !minionList.length ||
      minionList.some(({ minion_id, salt_master }) => !minion_id?.trim() || !salt_master?.trim())
    )
      return;
    return {
      ...target,
      minions: minionList.map(({ minion_id, salt_master }) => ({ minion_id, salt_master })),
    };
  }
  return { ...target, query };
}
