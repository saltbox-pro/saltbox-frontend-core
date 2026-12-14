import { CaretRightOutlined, IssuesCloseOutlined, StopOutlined } from "@ant-design/icons";
import { runMutation } from "@saltbox/saltbox-frontend-common";
import { Button, Flex } from "antd";
import { useTranslation } from "react-i18next";

import { type TaskRunControlInput, useTaskPermissions } from "../hooks/useTaskPermissions";

export interface TaskRunControlProps extends TaskRunControlInput {
  isPolicy: boolean;
  onRunTask: () => Promise<void>;
  onStopTask: () => Promise<void>;
  onRestartFailed: () => Promise<void>;
  isRunTaskLoading: boolean;
  isStopTaskLoading: boolean;
  isRestartFailedLoading: boolean;
}

export function TaskRunControl({
  isPolicy,
  taskStatus,
  failedCount,
  pendingCount,
  onRunTask,
  onStopTask,
  onRestartFailed,
  isRunTaskLoading,
  isStopTaskLoading,
  isRestartFailedLoading,
}: TaskRunControlProps) {
  const { t } = useTranslation();
  const { t: tCommon } = useTranslation("common");
  const errorContext = isPolicy ? "policy" : undefined;

  const handleRunClick = () => {
    runMutation({
      run: onRunTask,
      errorMessage: t("task.run-error", { context: errorContext }),
    });
  };

  const handleStopClick = () => {
    runMutation({
      run: onStopTask,
      errorMessage: t("task.stop-error", { context: errorContext }),
    });
  };

  const handleRestartFailedClick = () => {
    runMutation({ run: onRestartFailed, errorMessage: t("task.restart-failed-error") });
  };

  const { canRun, canStop, canRestartFailed } = useTaskPermissions({
    taskStatus,
    failedCount,
    pendingCount,
  });

  return (
    <Flex gap={7}>
      <Button
        onClick={handleRunClick}
        color="primary"
        variant="solid"
        icon={<CaretRightOutlined />}
        disabled={!canRun}
        loading={isRunTaskLoading}
        title={t("task.run")}
      />

      <Button
        onClick={handleStopClick}
        color="danger"
        variant="solid"
        icon={<StopOutlined />}
        disabled={!canStop}
        loading={isStopTaskLoading}
        title={tCommon("actions.stop")}
      />

      <Button
        onClick={handleRestartFailedClick}
        color="orange"
        variant="solid"
        icon={<IssuesCloseOutlined />}
        disabled={!canRestartFailed}
        loading={isRestartFailedLoading}
        title={t("task.restart-failed")}
      />
    </Flex>
  );
}
