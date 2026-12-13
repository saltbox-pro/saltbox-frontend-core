import { apiCoreStore } from "saltbox-core/store/api-core-store";

import { presenceWindow } from "../model/presence";

export async function fetchMinionPresence(
  mid: string,
  collectionSlug: string,
  selectedStart?: Date
) {
  const api = apiCoreStore.minionsApi;
  if (!api) throw new Error("Minions API is unavailable");
  return api.minionActivityPeriods({
    mid,
    collection_slug: collectionSlug,
    ...presenceWindow(new Date(), selectedStart),
  });
}
