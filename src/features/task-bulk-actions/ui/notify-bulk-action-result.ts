import { notify } from "@saltbox/saltbox-frontend-common";
import type { TFunction } from "i18next";

import { getExecutionStatusLabelKey } from "saltbox-core/shared/execution";

import type { StopCheck } from "../api/stop-tasks";
import { isStoppingOrStopped, type TaskBulkActionResult } from "../model/map-bulk-stop-result";

export const notifyBulkActionResult = (
  t: TFunction,
  { succeeded, failedTaskIds, skipped }: TaskBulkActionResult,
  checks: StopCheck[],
  context?: "policy"
) => {
  const title = t("tasks-bulk.result", {
    succeeded,
    failed: failedTaskIds.length,
    skipped,
    missing: checks.length,
  });

  const checked = checks.map(({ id, status }) => {
    const label =
      status === "not-found" || status === "unknown-status"
        ? t(`tasks-bulk.${status}`)
        : t(getExecutionStatusLabelKey(status));
    return `${id} (${label})`;
  });
  const descriptionParts = [
    failedTaskIds.length > 0
      ? t("tasks-bulk.failed-tasks", { context, ids: failedTaskIds.join(", ") })
      : null,
    checked.length > 0 ? t("tasks-bulk.missing-statuses", { ids: checked.join(", ") }) : null,
  ].filter(Boolean);

  if (failedTaskIds.length === 0 && checks.length === 0) {
    if (succeeded === 0 && skipped > 0) {
      notify.warning(title);
      return;
    }
    if (succeeded === 0) {
      notify.info(title);
      return;
    }
    notify.success(title);
    return;
  }

  const toast = {
    title,
    description: descriptionParts.join("\n"),
  };

  const allMissingStoppingOrStopped =
    failedTaskIds.length === 0 && checks.every(({ status }) => isStoppingOrStopped(status));
  if (succeeded === 0 && !allMissingStoppingOrStopped) {
    notify.error(toast);
    return;
  }

  notify.warning(toast);
};
