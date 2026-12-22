import type { MinionDetailSchema } from "@saltbox/saltbox-core-api-client";
import { createLoader, type LoadSource } from "@saltbox/saltbox-frontend-common";
import { useCallback, useEffect, useRef, useState } from "react";

import { useOnMinionDataRefreshed } from "saltbox-core/features/minion-details";
import { isAbortError } from "saltbox-core/shared/helpers/is-abort-error";
import { isApiNotFoundError } from "saltbox-core/shared/helpers/is-api-not-found-error";
import { apiCoreStore } from "saltbox-core/store";

import type { MinionDetailsDrawerOpenParams } from "../types";

export type UseMinionDetailsDrawerResult = {
  displayedArg: MinionDetailsDrawerOpenParams | null;
  afterOpenChange: (open: boolean) => void;
  minion: MinionDetailSchema | null;
  isMinionMissing: boolean;
  isMinionLoading: boolean;
  isMinionRefreshing: boolean;
  refreshMinion: () => void;
  minionLoad: LoadSource;
  hasData: boolean;
  slug: string | null;
  resolvedDisplayId: string;
  resolvedInnerId: string;
};

export type UseMinionDetailsDrawerArgs = {
  isOpened: boolean;
  openedArg: MinionDetailsDrawerOpenParams | null;
  allowMissingMinion?: boolean;
};

const fetchMinion = (params: MinionDetailsDrawerOpenParams, signal: AbortSignal) =>
  "slug" in params
    ? apiCoreStore.minionsApi?.minionGet(
        { collection_slug: params.slug, mid: params.innerId },
        { signal }
      )
    : apiCoreStore.minionsApi?.minionGetByMasterAndId(
        { master_id: params.masterId, minion_id: params.minionId },
        { signal }
      );

export function useMinionDetailsDrawer({
  isOpened,
  openedArg,
  allowMissingMinion = false,
}: UseMinionDetailsDrawerArgs): UseMinionDetailsDrawerResult {
  const [retainedArg, setRetainedArg] = useState(openedArg);
  const displayedArg = openedArg ?? retainedArg;
  const isOpenedRef = useRef(isOpened);
  isOpenedRef.current = isOpened;

  const [minion, setMinion] = useState<MinionDetailSchema | null>(null);
  const [isMinionMissing, setIsMinionMissing] = useState(false);
  const [isMinionRefreshing, setIsMinionRefreshing] = useState(false);

  const refreshAbortControllerRef = useRef<AbortController | null>(null);

  const [minionLoad] = useState(() =>
    createLoader({
      run: (params: MinionDetailsDrawerOpenParams, signal: AbortSignal, allowMissing: boolean) =>
        fetchMinion(params, signal)?.catch((error: unknown) => {
          if (allowMissing && isApiNotFoundError(error)) {
            return null;
          }
          throw error;
        }),
      onSuccess: (loadedMinion, _params, signal) => {
        if (signal.aborted) return;
        setMinion(loadedMinion ?? null);
        setIsMinionMissing(loadedMinion === null);
      },
    })
  );

  const collection = displayedArg && "slug" in displayedArg ? displayedArg : null;
  const slug = displayedArg ? (collection?.slug ?? "root") : null;
  const resolvedDisplayId = displayedArg?.minionId || minion?.minion_id || "";
  const resolvedInnerId = collection?.innerId ?? minion?.id ?? "";

  // InfoDrawer mounts its resize splitter after opening, remounting any earlier tab content.
  const [isDrawerReady, setIsDrawerReady] = useState(false);
  useEffect(() => {
    if (isOpened) setIsDrawerReady(false);
  }, [isOpened]);

  const hasData = isDrawerReady && (Boolean(minion?.id) || isMinionMissing);

  const resetData = useCallback(() => {
    setMinion(null);
    setIsMinionMissing(false);
    setIsMinionRefreshing(false);
    minionLoad.resetInitial();
  }, [minionLoad]);

  const afterOpenChange = useCallback(
    (open: boolean) => {
      if (open !== isOpenedRef.current) return;
      setIsDrawerReady(open);
      if (open) return;
      setRetainedArg(null);
      resetData();
    },
    [resetData]
  );

  useEffect(() => {
    if (!isOpened || !openedArg) return;

    setRetainedArg(openedArg);
    resetData();
    const abortController = new AbortController();

    minionLoad.run(openedArg, abortController.signal, allowMissingMinion);

    return () => {
      abortController.abort();
      refreshAbortControllerRef.current?.abort();
      refreshAbortControllerRef.current = null;
    };
  }, [allowMissingMinion, isOpened, minionLoad, openedArg, resetData]);

  const refreshMinion = useCallback(() => {
    if (!isOpened || !openedArg || !apiCoreStore.minionsApi) {
      return;
    }

    refreshAbortControllerRef.current?.abort();
    const abortController = new AbortController();
    refreshAbortControllerRef.current = abortController;
    setIsMinionRefreshing(true);

    (async () => {
      try {
        const loadedMinion = await fetchMinion(openedArg, abortController.signal);
        if (refreshAbortControllerRef.current !== abortController || !loadedMinion) {
          return;
        }
        setMinion(loadedMinion);
        setIsMinionMissing(false);
      } catch (error) {
        if (!isAbortError(error)) {
          console.error("Error refreshing minion grains:", error);
        }
      } finally {
        if (refreshAbortControllerRef.current === abortController) {
          setIsMinionRefreshing(false);
        }
      }
    })();
  }, [isOpened, openedArg]);

  const active = isOpened ? openedArg : null;
  const innerId = active && "innerId" in active ? active.innerId : undefined;
  const masterId = active && "masterId" in active ? active.masterId : undefined;
  const loaded =
    minion &&
    (innerId
      ? minion.id === innerId
      : minion.master === masterId && minion.minion_id === active?.minionId);
  useOnMinionDataRefreshed(loaded || isMinionMissing ? resolvedDisplayId : null, refreshMinion, {
    watchGrainsTasks: !!active,
    queueWhenUnset: !!active && !isMinionMissing && minionLoad.status !== "error",
    queueKey: active,
    loadingMinionId: active?.minionId,
    collectionSlug: active && "slug" in active ? active.slug : undefined,
    minionInnerId: innerId ?? (loaded ? minion.id : undefined),
    saltMaster: masterId ?? (loaded ? minion.master : undefined),
  });

  return {
    displayedArg,
    afterOpenChange,
    minion,
    isMinionMissing,
    isMinionLoading: minionLoad.isLoading || (!isDrawerReady && !!minion),
    isMinionRefreshing,
    refreshMinion,
    minionLoad,
    hasData,
    slug,
    resolvedDisplayId,
    resolvedInnerId,
  };
}
