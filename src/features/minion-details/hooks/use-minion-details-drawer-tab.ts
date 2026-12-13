import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router";

import type { MinionActivityFlags } from "saltbox-core/shared/helpers/minion-activity";
import { appStore } from "saltbox-core/store";

import {
  DEFAULT_MINION_DETAILS_TAB,
  type MinionDetailsTabKey,
  parseMinionDetailsTabKey,
} from "../model/tabs";

import { useResolvedMinionDetailsTab } from "./use-resolved-minion-details-tab";

export function useMinionDetailsDrawerTab(
  isDrawerOpen: boolean,
  minion: MinionActivityFlags | null | undefined,
  fromLink = false
) {
  const [drawerTab, setDrawerTab] = useState<MinionDetailsTabKey>(DEFAULT_MINION_DETAILS_TAB);
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => {
    if (!isDrawerOpen) setDrawerTab(DEFAULT_MINION_DETAILS_TAB);
  }, [isDrawerOpen]);

  const onTabChange = useCallback(
    (key: MinionDetailsTabKey) => {
      if (!fromLink) {
        setDrawerTab(key);
        return;
      }
      // The file manager updates path and file through its own router.
      const params = new URLSearchParams(window.location.search);
      params.set("tab", key);
      if (key !== "file-manager") {
        params.delete("path");
        params.delete("file");
        params.delete("source");
      }
      setSearchParams(params, { replace: true });
    },
    [fromLink, setSearchParams]
  );

  const requested = fromLink
    ? parseMinionDetailsTabKey(
        searchParams.get("tab"),
        appStore.pluginsStore?.plugins?.["minion.detail.tabs"]?.map((plugin) => plugin.key) ?? []
      )
    : drawerTab;
  const tabKey = useResolvedMinionDetailsTab(requested, minion, onTabChange);

  return { tabKey, onTabChange };
}
