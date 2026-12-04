import { processNotice } from "@saltbox/saltbox-frontend-common";
import type { TFunction } from "i18next";

import { buildRefreshInventoryProcessNotice } from "../helpers/build-refresh-inventory-process-notice";
import type { RefreshInventoryNotice } from "../types/notice";

import { refreshInventoryNotices } from "./refresh-inventory-notices";

export function toRefreshInventoryProcessNoticeKey(noticeKey: string): string {
  return `refresh-inventory:${noticeKey}`;
}

export function publishRefreshInventoryNotice(
  t: TFunction,
  notice: RefreshInventoryNotice,
  options?: { forceReopen?: boolean }
): void {
  const input = buildRefreshInventoryProcessNotice(t, notice, options);
  const isStarted = input.status === "started";

  processNotice.upsert({
    key: toRefreshInventoryProcessNoticeKey(input.key),
    title: input.title,
    description: input.description,
    alert: input.alert,
    tone: input.tone,
    chips: input.chips,
    footer: input.footer,
    canClose: true,
    busy: isStarted,
    durationSec: null,
    reopen: Boolean(input.reopen),
    onClose: () => {
      refreshInventoryNotices.markClosed(input.key);
    },
  });
}
