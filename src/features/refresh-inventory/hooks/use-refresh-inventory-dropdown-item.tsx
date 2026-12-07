import { SyncOutlined } from "@ant-design/icons";
import type { TaskTargetMinion } from "@saltbox/saltbox-core-api-client";
import { type ActionDropdownItem } from "@saltbox/saltbox-frontend-common";
import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";

import type { ActionPluginClickGuard } from "saltbox-core/features/plugins";
import { mastersStore } from "saltbox-core/store";

import { REFRESH_INVENTORY_ACTION_KEY } from "../constants";
import { refreshInventoryController } from "../service/refresh-inventory-controller";

type UseRefreshInventoryDropdownItemParams = {
  collectionSlug: string;
  collectionTitle?: string;
  query: Record<string, unknown>;
  selectedMinions: TaskTargetMinion[];
  actionPluginClickGuard: ActionPluginClickGuard;
};

type UseRefreshInventoryDropdownItemResult = {
  item: ActionDropdownItem;
};

export function useRefreshInventoryDropdownItem({
  collectionSlug,
  collectionTitle,
  query,
  selectedMinions,
  actionPluginClickGuard,
}: UseRefreshInventoryDropdownItemParams): UseRefreshInventoryDropdownItemResult {
  const { t } = useTranslation();

  const isRunning = refreshInventoryController.isCollectionRunning(collectionSlug);
  const isNoticeOpen = refreshInventoryController.isCollectionNoticeOpen(collectionSlug);
  const isDisabled = !collectionSlug || (isRunning && isNoticeOpen);

  const runRefreshInventory = useCallback(() => {
    refreshInventoryController.runForCollection({
      collectionSlug,
      collectionTitle,
      query,
      selectedMinions,
      description: t("refresh-inventory.title"),
    });
  }, [collectionSlug, collectionTitle, query, selectedMinions, t]);

  const handleClick = useCallback(() => {
    if (isDisabled) {
      return;
    }

    actionPluginClickGuard.withAcceptedMastersCheck({
      checkHasAcceptedMasters: () => mastersStore.hasAcceptedMasters(),
      navigate: actionPluginClickGuard.navigate,
      warningActionText: t("refresh-inventory.warning-action"),
      onSuccess: runRefreshInventory,
    });
  }, [actionPluginClickGuard, isDisabled, runRefreshInventory, t]);

  const item = useMemo<ActionDropdownItem>(
    () => ({
      key: REFRESH_INVENTORY_ACTION_KEY,
      label: t("refresh-inventory.action"),
      icon: <SyncOutlined spin={isRunning} />,
      disabled: isDisabled,
      onClick: handleClick,
    }),
    [handleClick, isDisabled, isRunning, t]
  );

  return { item };
}
