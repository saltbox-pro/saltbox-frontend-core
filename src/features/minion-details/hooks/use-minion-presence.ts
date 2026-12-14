import type { History } from "@saltbox/saltbox-core-api-client-next";
import { createLoader } from "@saltbox/saltbox-frontend-common";
import { useEffect, useState } from "react";

import { fetchMinionPresence } from "../api/fetch-minion-presence";
import { summarizePresence } from "../model/presence";

import { useOnMinionDataRefreshed } from "./use-on-minion-data-refreshed";

export function useMinionPresence(
  id: string,
  minionId: string,
  collectionSlug: string,
  selectedStart?: Date
) {
  const [history, setHistory] = useState<ReturnType<typeof summarizePresence>>();
  const [loader] = useState(() =>
    createLoader({
      run: fetchMinionPresence,
      onSuccess: (value: History) => setHistory(summarizePresence(value)),
    })
  );

  useEffect(() => {
    loader.run(id, collectionSlug, selectedStart);
    const timer = window.setInterval(() => {
      if (!selectedStart && !document.hidden && !loader.isLoading)
        loader.run(id, collectionSlug, selectedStart);
    }, 60_000);
    return () => {
      window.clearInterval(timer);
      loader.resetInitial();
    };
  }, [loader, id, collectionSlug, selectedStart]);

  useOnMinionDataRefreshed(minionId, () => loader.run(id, collectionSlug, selectedStart));
  return { history, loader };
}
