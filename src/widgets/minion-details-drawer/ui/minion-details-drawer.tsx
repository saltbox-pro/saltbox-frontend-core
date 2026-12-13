import { FullscreenExitOutlined, FullscreenOutlined } from "@ant-design/icons";
import { Button, Flex } from "antd";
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
  const fromLink = !!drawer.openedArg && "slug" in drawer.openedArg && !!drawer.openedArg.fromLink;
  const { tabKey, onTabChange } = useMinionDetailsDrawerTab(drawer.isOpened, minion, fromLink);
  const size = useMinionDrawerSize(drawer.isOpened, fromLink);
  const sizeLabel = t(size.expanded ? "minions.drawer.collapse" : "minions.drawer.expand");

  return (
    <BaseMinionDrawer
      id={resolvedDisplayId}
      innerId={resolvedInnerId}
      slug={slug}
      activeTab={tabKey}
      open={drawer.isOpened}
      loading={!!isMinionLoading}
      hasData={hasData}
      loaders={[minionLoad]}
      mask={mask}
      rootClassName={size.canToggle && !size.expanded ? styles.compact : undefined}
      width={size.width}
      minWidth={size.minWidth}
      transitionKey={minion?.minion_id}
      push={{ distance: tabKey === "extra-data" ? 370 : 180 }}
      extra={
        <Flex align="center" gap="small">
          {size.canToggle && (
            <Button
              title={sizeLabel}
              aria-label={sizeLabel}
              icon={size.expanded ? <FullscreenExitOutlined /> : <FullscreenOutlined />}
              onClick={size.toggle}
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
          isMinionLoading={false}
          isMinionRefreshing={isMinionRefreshing}
          onRefreshMinion={refreshMinion}
          collectionSlug={slug ?? ""}
          onFilterButton={onFilterButton}
        />
      )}
    </BaseMinionDrawer>
  );
});
