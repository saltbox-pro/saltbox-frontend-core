import type {
  ProcessNoticeAlert,
  ProcessNoticeChip,
  ProcessNoticeFooter,
  ProcessNoticeTone,
} from "@saltbox/saltbox-frontend-common";
import type { TFunction } from "i18next";

import { REFRESH_INVENTORY_TASK_CREATE_FAILED, REFRESH_INVENTORY_TASK_FAILED } from "../constants";
import type { RefreshInventoryNotice, RefreshInventoryNoticeStatus } from "../types/notice";

import { buildRefreshInventoryTaskProcessChips } from "./build-refresh-inventory-task-process-chips";

type RefreshInventoryProcessNoticeInput = {
  key: string;
  status: RefreshInventoryNoticeStatus;
  tone: ProcessNoticeTone;
  title: string;
  description?: string;
  alert?: ProcessNoticeAlert;
  chips?: ProcessNoticeChip[];
  footer?: ProcessNoticeFooter;
  reopen?: boolean;
};

function getNoticeDescription(t: TFunction, notice: RefreshInventoryNotice): string {
  return t("refresh-inventory.collection", {
    collectionTitle: notice.collectionTitle || notice.collectionSlug,
  });
}

function getNoticeAlert(
  t: TFunction,
  notice: RefreshInventoryNotice
): ProcessNoticeAlert | undefined {
  if (notice.status !== "error") {
    return undefined;
  }

  if (notice.errorCode === REFRESH_INVENTORY_TASK_CREATE_FAILED) {
    return {
      type: "error",
      message: t("refresh-inventory.error-task-create"),
    };
  }

  if (notice.errorCode === REFRESH_INVENTORY_TASK_FAILED) {
    return {
      type: "error",
      message: t("refresh-inventory.error-task-failed"),
    };
  }

  return undefined;
}

const NOTICE_STATUS_TONE: Record<RefreshInventoryNoticeStatus, ProcessNoticeTone> = {
  started: "info",
  success: "success",
  partial: "warning",
  error: "error",
};

function resolveNoticeTone(notice: RefreshInventoryNotice): ProcessNoticeTone {
  return NOTICE_STATUS_TONE[notice.status];
}

function getNoticeTitle(t: TFunction, notice: RefreshInventoryNotice): string {
  if (notice.collectionScope === "selection") {
    return t("refresh-inventory.title-scope-selection");
  }

  if (notice.collectionScope === "filter") {
    return t("refresh-inventory.title-scope-filter");
  }

  return t("refresh-inventory.title");
}

export function buildRefreshInventoryProcessNotice(
  t: TFunction,
  notice: RefreshInventoryNotice,
  options?: { forceReopen?: boolean }
): RefreshInventoryProcessNoticeInput {
  const clientsTotal = notice.taskCounts.total;
  const chips = buildRefreshInventoryTaskProcessChips(t, notice.taskCounts);
  const showClientsCount = clientsTotal > 0;

  const footerAction = notice.taskId
    ? {
        label: t("refresh-inventory.open-task"),
        href: `/core/minions/${notice.collectionSlug}/tasks/${notice.taskId}`,
      }
    : undefined;

  return {
    key: notice.key,
    status: notice.status,
    tone: resolveNoticeTone(notice),
    title: getNoticeTitle(t, notice),
    description: getNoticeDescription(t, notice),
    alert: getNoticeAlert(t, notice),
    chips,
    footer:
      showClientsCount || footerAction
        ? {
            left: showClientsCount
              ? t("refresh-inventory.clients-count", { count: clientsTotal })
              : undefined,
            action: footerAction,
          }
        : undefined,
    reopen: Boolean(options?.forceReopen || notice.reopen),
  };
}
