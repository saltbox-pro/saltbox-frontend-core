import type { TaskTargetMinion } from "@saltbox/saltbox-core-api-client";
import { isMongoQueryEmpty } from "@saltbox/saltbox-frontend-common";

import type { RefreshInventoryCollectionScope } from "../types/notice";

type RefreshInventoryTaskTarget = {
  scope: RefreshInventoryCollectionScope;
  minions: TaskTargetMinion[];
  query: Record<string, unknown>;
};

function resolveRefreshInventoryCollectionScope(params: {
  selectedMinions: TaskTargetMinion[];
  query: Record<string, unknown>;
}): RefreshInventoryCollectionScope {
  if (params.selectedMinions.length > 0) {
    return "selection";
  }

  if (!isMongoQueryEmpty(params.query)) {
    return "filter";
  }

  return "collection";
}

export function getRefreshInventoryTaskTarget(params: {
  selectedMinions: TaskTargetMinion[];
  query: Record<string, unknown>;
}): RefreshInventoryTaskTarget {
  const scope = resolveRefreshInventoryCollectionScope(params);

  if (scope === "selection") {
    return {
      scope,
      minions: params.selectedMinions,
      query: {},
    };
  }

  if (scope === "filter") {
    return {
      scope,
      minions: [],
      query: params.query,
    };
  }

  return {
    scope,
    minions: [],
    query: {},
  };
}
