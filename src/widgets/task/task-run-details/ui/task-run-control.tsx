import { CaretRightOutlined, IssuesCloseOutlined, StopOutlined } from "@ant-design/icons";
import { Button, Flex } from "antd";
import { observer } from "mobx-react-lite";
import { useTranslation } from "react-i18next";

import type { TaskStore } from "saltbox-core/store";

import { runExecutionAction } from "../helpers/run-execution-action";

interface TaskRunControlProps {
  taskStore: TaskStore;
}

export const TaskRunControl = observer(function TaskRunControl({ taskStore }: TaskRunControlProps) {
  const { t } = useTranslation();
  const { t: tCommon } = useTranslation("common");
  const errorContext = taskStore.isPolicy ? "policy" : undefined;
  const uncertainMessage = t("task.action-uncertain");

  const handleRunClick = () => {
    runExecutionAction(
      taskStore.handleRunTask,
      t("task.run-error", { context: errorContext }),
      uncertainMessage
    );
  };

  const handleStopClick = () => {
    runExecutionAction(
      taskStore.handleStopTask,
      t("task.stop-error", { context: errorContext }),
      uncertainMessage
    );
  };

  const handleRestartFailedClick = () => {
    runExecutionAction(
      taskStore.handleRestartFailed,
      t("task.restart-failed-error"),
      uncertainMessage
    );
  };

  return (
    <Flex gap={7}>
      <Button
        onClick={handleRunClick}
        color="primary"
        variant="solid"
        icon={<CaretRightOutlined />}
        disabled={!taskStore.canRun}
        loading={taskStore.isRunTaskLoading}
        title={t("task.run")}
      />

      <Button
        onClick={handleStopClick}
        color="danger"
        variant="solid"
        icon={<StopOutlined />}
        disabled={!taskStore.canStop}
        loading={taskStore.isStopTaskLoading}
        title={tCommon("actions.stop")}
      />

      <Button
        onClick={handleRestartFailedClick}
        color="orange"
        variant="solid"
        icon={<IssuesCloseOutlined />}
        disabled={!taskStore.canRestartFailed}
        loading={taskStore.isRestartFailedLoading}
        title={t("task.restart-failed")}
      />
    </Flex>
  );
});
