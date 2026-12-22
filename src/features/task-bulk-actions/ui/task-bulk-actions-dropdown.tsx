import { StopOutlined } from "@ant-design/icons";
import {
  ActionDropdown,
  type ActionDropdownItem,
  Modal,
  notify,
  normalizeApiError,
  notifyAppError,
} from "@saltbox/saltbox-frontend-common";
import { Flex } from "antd";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import { type ExecutionListItem, ExecutionKind } from "saltbox-core/shared/execution";
import { isMutationOutcomeUnknown } from "saltbox-core/shared/helpers/is-mutation-outcome-unknown";

import { checkMissingStops, stopTasks } from "../api/stop-tasks";
import { TasksApiUnavailableError } from "../api/tasks-api-unavailable-error";
import { getStoppableTasks } from "../model/get-stoppable-tasks";
import type { TaskBulkActionResult } from "../model/map-bulk-stop-result";

import { notifyBulkActionResult } from "./notify-bulk-action-result";

type TaskBulkActionsDropdownProps = {
  isPolicy?: boolean;
  selectedTasks: ExecutionListItem[];
  onCompleted: () => Promise<ExecutionListItem[]>;
};

export const TaskBulkActionsDropdown = ({
  isPolicy = false,
  selectedTasks,
  onCompleted,
}: TaskBulkActionsDropdownProps) => {
  const { t } = useTranslation();
  const { t: tCommon } = useTranslation("common");
  const [modalApi, modalContextHolder] = Modal.useModal();

  const kind = isPolicy ? ExecutionKind.Policy : ExecutionKind.Task;
  const context = isPolicy ? "policy" : undefined;
  const stoppableTasks = useMemo(() => getStoppableTasks(selectedTasks), [selectedTasks]);
  const skippedCount = selectedTasks.length - stoppableTasks.length;

  const handleStopClick = () => {
    if (!stoppableTasks.length) return;
    modalApi.confirm({
      title: t("tasks-bulk.stop-confirm-title", { context }),
      content: (
        <Flex vertical gap={8}>
          {skippedCount > 0 && (
            <div>{t("tasks-bulk.skipped-description", { count: skippedCount })}</div>
          )}
          <div>
            {t("tasks-bulk.stop-confirm-description", { context, count: stoppableTasks.length })}
          </div>
        </Flex>
      ),
      icon: null,
      okText: tCommon("actions.stop"),
      okButtonProps: { danger: true },
      cancelText: tCommon("actions.cancel"),
      onOk: async () => {
        let result: TaskBulkActionResult;
        try {
          result = await stopTasks(stoppableTasks, kind);
        } catch (error) {
          if (error instanceof TasksApiUnavailableError) {
            notify.error(t("tasks-bulk.api-unavailable"));
            return;
          }
          const failure = await normalizeApiError(error);
          const unknown = isMutationOutcomeUnknown(failure);
          notifyAppError(
            failure,
            t(unknown ? "tasks-bulk.unknown-result" : "tasks-bulk.stop-error", { context })
          );
          if (unknown) await onCompleted();
          return;
        }
        const { succeeded, skipped, missingTaskIds } = result;
        const page = succeeded || skipped || missingTaskIds.length ? await onCompleted() : [];
        const checks = await checkMissingStops(missingTaskIds, page, kind);
        notifyBulkActionResult(t, { ...result, skipped: skipped + skippedCount }, checks, context);
      },
    });
  };

  const items: ActionDropdownItem[] = [
    {
      key: "stop",
      label: tCommon("actions.stop"),
      icon: <StopOutlined />,
      danger: true,
      disabled: stoppableTasks.length === 0,
      onClick: handleStopClick,
    },
  ];

  return (
    <>
      {modalContextHolder}
      <ActionDropdown
        menu={{ items }}
        disabled={selectedTasks.length === 0}
        disabledTooltip={t("tasks-bulk.select-tasks", { context })}
      />
    </>
  );
};
