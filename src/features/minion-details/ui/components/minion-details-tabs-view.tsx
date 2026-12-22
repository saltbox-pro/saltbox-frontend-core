import {
  resolvePluginLocalizedLabel,
  useParentDrawerBridge,
} from "@saltbox/saltbox-frontend-common";
import type { TabsProps } from "antd";
import { observer } from "mobx-react-lite";
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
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
  orderMinionDetailsTabs,
  parseMinionDetailsTabKey,
} from "../../model/tabs";
import type { MinionDetailsInDrawerProps } from "../../types/minion-details-props";

import styles from "./minion-details.module.css";
import { MinionExtraDataTab } from "./minion-extra-data-tab";
import { MinionGrainsTab } from "./minion-grains-tab";
import { MinionJobReturnsTab } from "./minion-job-returns-tab";
import { MinionNavigation } from "./minion-navigation";
import { MinionOverview } from "./minion-overview";
import { MinionPillarsTab } from "./minion-pillars-tab";

export const MinionDetailsInDrawer = observer(function MinionDetailsInDrawer({
  activeTab: tabKey,
  onActiveTabChange: onTabChange,
  minion,
  isMinionRefreshing = false,
  syncUrl = false,
  onRefreshMinion,
  collectionSlug,
  onFilterButton,
}: MinionDetailsInDrawerProps) {
  const { t } = useTranslation();
  const pluginTabs = appStore.pluginsStore?.plugins?.["minion.detail.tabs"];
  const parentDrawer = useParentDrawerBridge();
  const [policiesStore] = useState(() => new MinionPoliciesStore(minion.id));
  useDashboardRefresh(tabKey === "dashboard", isMinionRefreshing, onRefreshMinion);

  const isNeverActive = isMinionNeverActive(minion);

  useOnMinionDataRefreshed(minion?.minion_id, () => policiesStore.onMinionDataRefreshed(tabKey), {
    minionInnerId: minion?.id,
    saltMaster: minion?.master,
  });

  const handleTabChange = useCallback(
    (key: string) => {
      onTabChange(
        parseMinionDetailsTabKey(
          key,
          pluginTabs?.map((plugin) => plugin.key)
        )
      );
    },
    [onTabChange, pluginTabs]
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
            <MinionOverview
              collectionSlug={collectionSlug}
              minion={minion}
              onFilterButton={onFilterButton}
              onOpenPolicies={handleOpenPoliciesTab}
              policiesStore={policiesStore}
            />
          </MinionPolicyPanel>
        ),
      },
      policies: {
        key: "policies",
        label: t("minions.tab-policies"),
        children: tabKey === "policies" && (
          <MinionPolicyPanel store={policiesStore}>
            <MinionPoliciesTab store={policiesStore} />
          </MinionPolicyPanel>
        ),
      },
      "job-returns": {
        key: "job-returns",
        label: t("minions.tab-labels.job-returns"),
        children: <MinionJobReturnsTab minion={minion} isActive={tabKey === "job-returns"} />,
      },
      grains: {
        key: "grains",
        label: t("minions.tab-labels.grains"),
        className: styles.minionTabWithBottomOffset,
        children: <MinionGrainsTab minion={minion} isRefreshing={isMinionRefreshing} />,
      },
      pillars: {
        key: "pillars",
        label: t("minions.tab-labels.pillars"),
        children: <MinionPillarsTab targetId={minion.id} targetName={minion.minion_id} />,
      },
      "extra-data": {
        key: "extra-data",
        label: t("minions.extra-data.tab"),
        children: !!collectionSlug && (
          <MinionExtraDataTab
            minionId={minion.id}
            collectionSlug={collectionSlug}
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

    const pluginTabItems = (pluginTabs ?? []).map((pluginTab) => {
      // Only these Toolkit tabs use page mode to sync their own URL parameters.
      const usePageRouting =
        syncUrl && (pluginTab.key === "file-manager" || pluginTab.key === "network");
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
              isInDrawer: !usePageRouting,
              isFullView: usePageRouting,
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
