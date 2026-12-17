import { FullscreenExitOutlined, FullscreenOutlined } from "@ant-design/icons";
import { BaseActionButton } from "@saltbox/saltbox-frontend-common";
import { Flex } from "antd";
import { observer } from "mobx-react-lite";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import {
  MinionDetailActionsMenu,
  MinionDetailsInDrawer,
  type OnFilterButtonHandler,
  useMinionDetailsDrawerTab,
} from "saltbox-core/features/minion-details";
import { BaseMinionDrawer } from "saltbox-core/shared/components/minion-base-drawer";

import { useMinionDetailsDrawer } from "../hooks/use-minion-details-drawer";
import { useMinionDrawerSize } from "../hooks/use-minion-drawer-size";
import type { MinionDetailsDrawerOpenParams } from "../types";

import styles from "./minion-details-drawer.module.css";

interface MinionDetailsDrawerProps {
  drawer: {
    isOpened: boolean;
    openedArg: MinionDetailsDrawerOpenParams | null;
    close: () => void;
  };
  mask?: boolean;
  onFilterButton?: OnFilterButtonHandler;
  allowMissingMinion?: boolean;
  topContent?: ReactNode;
}

export const MinionDetailsDrawer = observer(function MinionDetailsDrawer({
  drawer,
  onFilterButton,
  mask,
  allowMissingMinion,
  topContent,
}: MinionDetailsDrawerProps) {
  const {
    displayedArg,
    afterOpenChange,
    minion,
    isMinionMissing,
    isMinionLoading,
    isMinionRefreshing,
    refreshMinion,
    minionLoad,
    hasData,
    slug,
    resolvedDisplayId,
    resolvedInnerId,
  } = useMinionDetailsDrawer({
    isOpened: drawer.isOpened,
    openedArg: drawer.openedArg,
    allowMissingMinion,
  });

  const { t } = useTranslation();
  const fromLink = !!displayedArg && "slug" in displayedArg && !!displayedArg.fromLink;
  const { tabKey, onTabChange } = useMinionDetailsDrawerTab(
    !!displayedArg,
    minion,
    fromLink && drawer.isOpened
  );
  const { expanded, canToggle, toggle, animateWidth, ...drawerSize } = useMinionDrawerSize(
    !!displayedArg,
    fromLink
  );
  const sizeLabel = t(expanded ? "minions.drawer.collapse" : "minions.drawer.expand");

  return (
    <BaseMinionDrawer
      id={resolvedDisplayId}
      innerId={resolvedInnerId}
      slug={slug}
      activeTab={tabKey}
      open={drawer.isOpened}
      afterOpenChange={afterOpenChange}
      loading={!!isMinionLoading}
      hasData={hasData}
      loaders={[minionLoad]}
      mask={mask}
      rootClassName={drawer.isOpened && animateWidth ? styles.animateWidth : undefined}
      {...drawerSize}
      transitionKey={minion?.minion_id}
      push={{ distance: tabKey === "extra-data" ? 370 : 180 }}
      extra={
        <Flex align="center" gap="small">
          {canToggle && (
            <BaseActionButton
              size="middle"
              title={sizeLabel}
              aria-label={sizeLabel}
              icon={expanded ? <FullscreenExitOutlined /> : <FullscreenOutlined />}
              onClick={toggle}
            />
          )}
          {!isMinionMissing && (
            <MinionDetailActionsMenu
              minion={minion}
              collectionSlug={slug}
              minionMongoId={resolvedInnerId}
              onDeleted={drawer.close}
            />
          )}
        </Flex>
      }
      onClose={drawer.close}
    >
      {topContent}
      {minion && (
        <MinionDetailsInDrawer
          syncUrl={fromLink}
          activeTab={tabKey}
          onActiveTabChange={onTabChange}
          minion={minion}
          key={minion.id}
          isMinionRefreshing={isMinionRefreshing}
          onRefreshMinion={refreshMinion}
          collectionSlug={slug ?? ""}
          onFilterButton={onFilterButton}
        />
      )}
    </BaseMinionDrawer>
  );
});
