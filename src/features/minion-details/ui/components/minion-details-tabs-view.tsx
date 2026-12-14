import {
  resolvePluginLocalizedLabel,
  useParentDrawerBridge,
} from "@saltbox/saltbox-frontend-common";
import type { TabsProps } from "antd";
import { observer } from "mobx-react-lite";
import { useCallback, useLayoutEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import Parcel from "single-spa-react/parcel";

import {
  MinionPoliciesStore,
  MinionPoliciesTab,
  MinionPolicyPanel,
} from "saltbox-core/features/minion-policies";
import { isMinionNeverActive } from "saltbox-core/shared/helpers/minion-activity";
import { asParcelConfig } from "saltbox-core/shared/utils/as-parcel-config";
import { appStore, i18nStore } from "saltbox-core/store";

import { buildToolkitSlug } from "../../helpers/build-toolkit-slug";
import { useDashboardRefresh } from "../../hooks/use-dashboard-refresh";
import { useOnMinionDataRefreshed } from "../../hooks/use-on-minion-data-refreshed";
import {
  isMinionDetailsTabDisabled,
  MINION_DETAILS_TAB_KEYS,
  type MinionDetailsTabKey,
  orderMinionDetailsTabs,
  parseMinionDetailsTabKey,
} from "../../model/tabs";
import type { MinionDetailsCommonProps } from "../../types/minion-details-props";

import { MinionDashboardTab } from "./minion-dashboard-tab";
import styles from "./minion-details.module.css";
import { MinionExtraDataTab } from "./minion-extra-data-tab";
import { MinionGrainsTab } from "./minion-grains-tab";
import { MinionJobReturnsTab } from "./minion-job-returns-tab";
import { MinionNavigation } from "./minion-navigation";
import { MinionPillarsTab } from "./minion-pillars-tab";

type MinionDetailsTabsViewProps = MinionDetailsCommonProps & {
  tabKey: MinionDetailsTabKey;
  onTabChange: (key: MinionDetailsTabKey) => void;
};

export const MinionDetailsTabsView = observer(function MinionDetailsTabsView({
  tabKey,
  onTabChange,
  minion,
  isMinionLoading,
  isMinionRefreshing = false,
  syncUrl = false,
  onRefreshMinion,
  collectionSlug,
  onFilterButton,
}: MinionDetailsTabsViewProps) {
  const { t } = useTranslation();
  const rawPluginTabs = appStore.pluginsStore?.plugins?.["minion.detail.tabs"];
  const pluginTabs = useMemo(() => rawPluginTabs ?? [], [rawPluginTabs]);
  const parentDrawer = useParentDrawerBridge();
  const pluginKeys = useMemo(() => pluginTabs.map((plugin) => plugin.key), [pluginTabs]);
  const policiesStore = useMemo(() => new MinionPoliciesStore(), [minion?.id]);
  useDashboardRefresh(minion?.id, tabKey === "dashboard", isMinionRefreshing, onRefreshMinion);

  const isNeverActive = isMinionNeverActive(minion);

  useOnMinionDataRefreshed(minion?.minion_id, () => {
    if (tabKey === "policies" && minion?.id) {
      policiesStore.reloadIfLoaded(minion.id);
    }
  });

  const handleTabChange = useCallback(
    (key: string) => {
      onTabChange(parseMinionDetailsTabKey(key, pluginKeys));
    },
    [onTabChange, pluginKeys]
  );

  const handleOpenPoliciesTab = useCallback(() => {
    onTabChange("policies");
  }, [onTabChange]);

  const handleTabChangeRef = useRef(handleTabChange);
  useLayoutEffect(() => {
    handleTabChangeRef.current = handleTabChange;
  }, [handleTabChange]);
  const handleParcelTabChange = useCallback((key: string) => handleTabChangeRef.current(key), []);

  const tabs = useMemo<TabsProps["items"]>(() => {
    type TabItem = NonNullable<TabsProps["items"]>[number];

    const tabConfigs: Record<string, TabItem> = {
      dashboard: {
        key: "dashboard",
        label: t("minions.tab-labels.dashboard"),
        className: styles.minionTabWithBottomOffset,
        children: tabKey === "dashboard" && (
          <MinionPolicyPanel store={policiesStore}>
            <MinionDashboardTab
              collectionSlug={collectionSlug}
              minion={minion}
              isMinionLoading={isMinionLoading}
              onFilterButton={onFilterButton}
              onOpenPoliciesTab={handleOpenPoliciesTab}
              policiesStore={policiesStore}
            />
          </MinionPolicyPanel>
        ),
      },
      policies: {
        key: "policies",
        label: t("minions.tab-policies"),
        children: !!minion?.id && tabKey === "policies" && (
          <MinionPolicyPanel store={policiesStore}>
            <MinionPoliciesTab key={minion.id} minion={minion} store={policiesStore} isInDrawer />
          </MinionPolicyPanel>
        ),
      },
      "job-returns": {
        key: "job-returns",
        label: t("minions.tab-labels.job-returns"),
        children: !!minion?.id && (
          <MinionJobReturnsTab
            key={minion.id}
            minion={minion}
            isActive={tabKey === "job-returns"}
          />
        ),
      },
      grains: {
        key: "grains",
        label: t("minions.tab-labels.grains"),
        className: styles.minionTabWithBottomOffset,
        children: (
          <MinionGrainsTab
            minion={minion}
            isMinionLoading={isMinionLoading}
            isRefreshing={isMinionRefreshing}
          />
        ),
      },
      pillars: {
        key: "pillars",
        label: t("minions.tab-labels.pillars"),
        children: !!minion?.id && (
          <MinionPillarsTab targetId={minion.id} targetName={minion.minion_id} />
        ),
      },
      "extra-data": {
        key: "extra-data",
        label: t("minions.extra-data.tab"),
        children: !!minion?.id && !!collectionSlug && (
          <MinionExtraDataTab
            minionId={minion.id}
            collectionSlug={collectionSlug}
            isInDrawer
            onFilterButton={onFilterButton}
          />
        ),
      },
    };

    const builtInTabs = MINION_DETAILS_TAB_KEYS.map((key) => ({
      ...tabConfigs[key],
      disabled: isMinionDetailsTabDisabled(key, isNeverActive),
    }));
    const toolkitSlug = buildToolkitSlug(minion);

    const pluginTabItems = pluginTabs.map((pluginTab) => {
      const label =
        pluginTab.key === "remote-desktop"
          ? t("minions.tab-remote-access")
          : t(`minions.tab-labels.${pluginTab.key}`, {
              defaultValue: resolvePluginLocalizedLabel(
                pluginTab.label ?? pluginTab.key,
                i18nStore.currentLanguage,
                pluginTab.key
              ),
            });

      return {
        key: pluginTab.key,
        label,
        style: pluginTab.tabStyle,
        disabled: isMinionDetailsTabDisabled(pluginTab.key, isNeverActive),
        children: tabKey === pluginTab.key && (
          <Parcel
            config={asParcelConfig(pluginTab.parcel)}
            wrapWith={pluginTab.wrapWith}
            wrapStyle={{ ...(pluginTab.wrapStyle || {}) }}
            customProps={{
              slug: toolkitSlug,
              minion,
              // Toolkit uses these flags to synchronise direct links with its own router.
              isInDrawer: !syncUrl,
              isFullView: syncUrl,
              parentDrawer,
              onTabChange: handleParcelTabChange,
            }}
          />
        ),
      };
    });

    return orderMinionDetailsTabs<TabItem>([...builtInTabs, ...pluginTabItems]);
  }, [
    collectionSlug,
    handleOpenPoliciesTab,
    handleParcelTabChange,
    syncUrl,
    isMinionRefreshing,
    isMinionLoading,
    isNeverActive,
    minion,
    onFilterButton,
    parentDrawer,
    pluginTabs,
    policiesStore,
    t,
    tabKey,
  ]);

  return <MinionNavigation tabs={tabs} activeKey={tabKey} onChange={handleTabChange} />;
});
