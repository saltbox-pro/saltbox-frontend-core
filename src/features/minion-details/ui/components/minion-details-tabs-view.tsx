import {
  resolvePluginLocalizedLabel,
  useParentDrawerBridge,
} from "@saltbox/saltbox-frontend-common";
import { Flex, Tabs, Tooltip, type TabsProps } from "antd";
import { observer } from "mobx-react-lite";
import { useCallback, useLayoutEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import Parcel from "single-spa-react/parcel";

import { MinionPoliciesStore, MinionPoliciesTab } from "saltbox-core/features/minion-policies";
import { isMinionNeverActive } from "saltbox-core/shared/helpers/minion-activity";
import { asParcelConfig } from "saltbox-core/shared/utils/as-parcel-config";
import { appStore, i18nStore } from "saltbox-core/store";

import { buildToolkitSlug } from "../../helpers/build-toolkit-slug";
import { useOnMinionDataRefreshed } from "../../hooks/use-on-minion-data-refreshed";
import {
  getMinionDetailsTabKeys,
  isMinionDetailsTabDisabled,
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
import { MinionPillarsTab } from "./minion-pillars-tab";

type MinionDetailsTabsViewProps = MinionDetailsCommonProps & {
  isInDrawer: boolean;
  tabKey: MinionDetailsTabKey;
  onTabChange: (key: MinionDetailsTabKey) => void;
};

export const MinionDetailsTabsView = observer(function MinionDetailsTabsView({
  isInDrawer,
  tabKey,
  onTabChange,
  minion,
  isMinionLoading,
  isMinionRefreshing = false,
  isFullView,
  actionsMenu,
  collectionSlug,
  onFilterButton,
}: MinionDetailsTabsViewProps) {
  const { t } = useTranslation();
  const rawPluginTabs = appStore.pluginsStore?.plugins?.["minion.detail.tabs"];
  const pluginTabs = useMemo(() => rawPluginTabs ?? [], [rawPluginTabs]);
  const parentDrawer = useParentDrawerBridge();
  const pluginKeys = useMemo(() => pluginTabs.map((plugin) => plugin.key), [pluginTabs]);
  const policiesStore = useMemo(() => new MinionPoliciesStore(), [minion?.id]);

  const availableTabKeys = useMemo(() => getMinionDetailsTabKeys(isInDrawer), [isInDrawer]);
  const isNeverActive = isMinionNeverActive(minion);

  useOnMinionDataRefreshed(minion?.minion_id, () => {
    if (tabKey === "policies" && minion?.id) {
      policiesStore.reloadIfLoaded(minion.id);
    }
  });

  const handleTabChange = useCallback(
    (key: string) => {
      onTabChange(parseMinionDetailsTabKey(key, isInDrawer, pluginKeys));
    },
    [isInDrawer, onTabChange, pluginKeys]
  );

  const handleOpenPoliciesTab = useCallback(() => {
    onTabChange("policies");
  }, [onTabChange]);

  const handleTabChangeRef = useRef(handleTabChange);
  useLayoutEffect(() => {
    handleTabChangeRef.current = handleTabChange;
  }, [handleTabChange]);
  const handleParcelTabChange = useCallback((key: string) => handleTabChangeRef.current(key), []);

  const fullViewActions = isFullView
    ? {
        right: (
          <div className={styles.tabExtraActions}>
            <Flex gap={8}>
              {!isInDrawer && (
                <>
                  <div
                    id="minion-job-returns-filters-extra"
                    style={{ display: tabKey === "job-returns" ? "block" : "none" }}
                  />
                  <div
                    id="minion-pillars-filters-extra"
                    style={{ display: tabKey === "pillars" ? "block" : "none" }}
                  />
                </>
              )}
              {actionsMenu}
            </Flex>
          </div>
        ),
      }
    : undefined;

  const tabs = useMemo<TabsProps["items"]>(() => {
    type TabItem = NonNullable<TabsProps["items"]>[number];

    const tabConfigs: Record<string, TabItem> = {
      dashboard: {
        key: "dashboard",
        label: t("minions.dashboard"),
        className: styles.minionTabWithBottomOffset,
        children: tabKey === "dashboard" && (
          <MinionDashboardTab
            minion={minion}
            isMinionLoading={isMinionLoading}
            isInDrawer={isInDrawer}
            onFilterButton={onFilterButton}
            onOpenPoliciesTab={handleOpenPoliciesTab}
          />
        ),
      },
      policies: {
        key: "policies",
        label: t("minions.tab-policies"),
        children: !!minion?.id && tabKey === "policies" && (
          <MinionPoliciesTab
            key={minion.id}
            minion={minion}
            store={policiesStore}
            isInDrawer={isInDrawer}
          />
        ),
      },
      "job-returns": {
        key: "job-returns",
        label: t("minions.job-returns"),
        children: !!minion?.id && <MinionJobReturnsTab minion={minion} isFullView={isFullView} />,
      },
      grains: {
        key: "grains",
        label: t("minions.grains"),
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
        label: t("minions.pillars"),
        children: !!minion?.id && (
          <MinionPillarsTab
            targetId={minion.id}
            targetName={minion.minion_id}
            isInDrawer={isInDrawer}
            isFullView={isFullView}
          />
        ),
      },
      "extra-data": {
        key: "extra-data",
        label: t("minions.extra-data.tab"),
        children: !!minion?.id && !!collectionSlug && (
          <MinionExtraDataTab
            minionId={minion.id}
            collectionSlug={collectionSlug}
            isInDrawer={isInDrawer}
            onFilterButton={onFilterButton}
          />
        ),
      },
    };

    const builtInTabs = availableTabKeys.map((key) => ({
      ...tabConfigs[key],
      disabled: isMinionDetailsTabDisabled(key, isNeverActive),
    }));
    const toolkitSlug = buildToolkitSlug(minion);

    const pluginTabItems = pluginTabs.map((pluginTab) => {
      const label =
        pluginTab.key === "remote-desktop"
          ? t("minions.tab-remote-access")
          : resolvePluginLocalizedLabel(
              pluginTab.label ?? pluginTab.key,
              i18nStore.currentLanguage,
              pluginTab.key
            );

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
              isInDrawer,
              isFullView,
              parentDrawer: isInDrawer ? parentDrawer : null,
              onTabChange: handleParcelTabChange,
            }}
          />
        ),
      };
    });

    return orderMinionDetailsTabs<TabItem>([...builtInTabs, ...pluginTabItems]);
  }, [
    availableTabKeys,
    collectionSlug,
    handleOpenPoliciesTab,
    handleParcelTabChange,
    isFullView,
    isMinionRefreshing,
    isInDrawer,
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

  return (
    <Tabs
      items={tabs}
      renderTabBar={(props, TabBar) => (
        <TabBar {...props}>
          {(node) => {
            const description = t(`minions.tab-descriptions.${node.key}`, { defaultValue: "" });
            return description ? (
              <Tooltip key={node.key} title={description} trigger={["hover", "focus"]}>
                {node}
              </Tooltip>
            ) : (
              node
            );
          }}
        </TabBar>
      )}
      className={isInDrawer ? styles.minionsTabs : `${styles.minionsTabs} ${styles.fullPageTabs}`}
      tabBarExtraContent={fullViewActions}
      onChange={handleTabChange}
      activeKey={tabKey}
    />
  );
});
