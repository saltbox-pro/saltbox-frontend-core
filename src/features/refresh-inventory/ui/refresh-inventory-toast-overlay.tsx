import { SaltboxLocaleProvider, mountSingletonReactRoot } from "@saltbox/saltbox-frontend-common";
import { observer } from "mobx-react";
import { useTranslation } from "react-i18next";

import { coreResources } from "saltbox-core/i18n-resources";
import { i18nStore } from "saltbox-core/store";

import { useRefreshInventoryProcessNoticePublisher } from "../hooks/use-refresh-inventory-process-notice-publisher";
import { refreshInventoryController } from "../service/refresh-inventory-controller";

const OVERLAY_ELEMENT_ID = "saltbox-refresh-inventory-toast-overlay";

const RefreshInventoryToastPublisher = observer(function RefreshInventoryToastPublisher() {
  const { t, i18n } = useTranslation("base");
  useRefreshInventoryProcessNoticePublisher(t, i18n.language);
  return null;
});

const RefreshInventoryToastOverlayApp = observer(function RefreshInventoryToastOverlayApp() {
  return (
    <SaltboxLocaleProvider locale={i18nStore.currentLanguage} resources={coreResources}>
      <RefreshInventoryToastPublisher />
    </SaltboxLocaleProvider>
  );
});

export function ensureRefreshInventoryToastOverlayMounted(): void {
  mountSingletonReactRoot(OVERLAY_ELEMENT_ID, <RefreshInventoryToastOverlayApp />);
}

export function disposeRefreshInventory(): void {
  refreshInventoryController.dispose();
}
