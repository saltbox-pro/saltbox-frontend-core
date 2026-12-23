import type { PolicyModel } from "@saltbox/saltbox-core-api-client";

import { PolicyPlacementStore, weightOf } from "saltbox-core/features/policy-placement";
import { apiCoreStore } from "saltbox-core/store";

export async function readPlacement(slug: string) {
  const placement = new PolicyPlacementStore(slug);
  placement.loader.bind();
  await placement.loader.run();
  return placement;
}

export async function readPolicy(
  id: string,
  slug: string,
  current: () => boolean,
  onCard: (policy: PolicyModel) => void
) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const [policy, placement] = await Promise.all([
      apiCoreStore.policiesApi.policyRetrieve({ pid: id }).then((card) => {
        if (current()) onCard(card);
        return card;
      }),
      readPlacement(slug),
    ]);
    if (!current()) return;
    const row = placement.tree?.byId.get(id);
    const consistent =
      !!row &&
      weightOf(row) === weightOf(policy) &&
      (row.parent_id ?? null) === (policy.parent_id ?? null) &&
      (row.condition ?? null) === (policy.condition ?? null);
    if (consistent || placement.loader.error || attempt) return { policy, placement, consistent };
  }
}
