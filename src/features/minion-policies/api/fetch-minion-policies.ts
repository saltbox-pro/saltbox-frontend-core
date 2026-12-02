import type { MinionPolicyGroupSchema } from "@saltbox/saltbox-core-api-client";

import { apiCoreStore } from "saltbox-core/store/api-core-store";

export function fetchMinionPolicies(
  minionInnerId: string
): Promise<MinionPolicyGroupSchema[]> | undefined {
  return apiCoreStore.minionsApi?.minionPoliciesList({ mid: minionInnerId });
}
