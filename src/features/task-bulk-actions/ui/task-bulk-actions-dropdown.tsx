import { StopOutlined } from "@ant-design/icons";
import {
  ActionDropdown,
  type ActionDropdownItem,
  Modal,
  notify,
  notifyApiError,
} from "@saltbox/saltbox-frontend-common";
import { Flex } from "antd";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import { type ExecutionListItem, ExecutionKind } from "saltbox-core/shared/execution";

import { stopTasks } from "../api/stop-tasks";
import { TasksApiUnavailableError } from "../api/tasks-api-unavailable-error";
import { getStoppableTasks } from "../model/get-stoppable-tasks";

import { notifyBulkActionResult } from "./notify-bulk-action-result";

type TaskBulkActionsDropdownProps = {
  isPolicy?: boolean;
  selectedTasks: ExecutionListItem[];
  onCompleted: () => void;
};

export const TaskBulkActionsDropdown = ({
  isPolicy = false,
  selectedTasks,
  onCompleted,
}: TaskBulkActionsDropdownProps) => {
  const { t } = useTranslation();
  const { t: tCommon } = useTranslation("common");
  const [modalApi, modalContextHolder] = Modal.useModal();

  const context = isPolicy ? "policy" : undefined;
  const stoppableTasks = useMemo(() => getStoppableTasks(selectedTasks), [selectedTasks]);
  const skippedCount = selectedTasks.length - stoppableTasks.length;

  const handleStopClick = () => {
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
        try {
          const result = await stopTasks(
            stoppableTasks,
            isPolicy ? ExecutionKind.Policy : ExecutionKind.Task
          );
          notifyBulkActionResult(t, { ...result, skipped: result.skipped + skippedCount }, context);
          if (result.succeeded > 0 || result.skipped > 0) {
            onCompleted();
          }
        } catch (error) {
          if (error instanceof TasksApiUnavailableError) {
            notify.error(t("tasks-bulk.api-unavailable"));
            return;
          }
          await notifyApiError(error, t("tasks-bulk.stop-error", { context }));
        }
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
