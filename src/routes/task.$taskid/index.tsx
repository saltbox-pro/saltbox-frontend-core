import { type JobReturnModel } from "@saltbox/saltbox-core-api-client";
import {
  EMPTY_VALUE,
  ErrorZone,
  PageHeader,
  WebSocketMessage,
  WebSocketService,
  getLocalizedText,
} from "@saltbox/saltbox-frontend-common";
import { Flex } from "antd";
import { observer } from "mobx-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router";

import { TaskMinions } from "saltbox-core/shared/components/task/task-minions";
import {
  ExecutionKind,
  type ExecutionMinionRow,
  type ExecutionModel,
} from "saltbox-core/shared/execution";
import { apiCoreStore, appStore, TaskStore } from "saltbox-core/store";
import { TaskMinionStatusFilter } from "saltbox-core/widgets/task/task-minions-status-filter";
import { TaskRunDetails } from "saltbox-core/widgets/task/task-run-details";
import { TaskStatusProgress } from "saltbox-core/widgets/task/task-status-progress";

type TaskWebSocketMessage = ExecutionModel | ExecutionMinionRow | JobReturnModel;

const useWebSocket = (
  taskId: string | undefined,
  kind: ExecutionKind,
  onUpdate: (messages: Array<WebSocketMessage<TaskWebSocketMessage>>) => void
) => {
  const [webSocketService] = useState(() => new WebSocketService<TaskWebSocketMessage>());
  const onUpdateRef = useRef(onUpdate);
  onUpdateRef.current = onUpdate;

  useEffect(() => {
    if (!taskId) {
      return;
    }

    const resource = kind === ExecutionKind.Policy ? "policies" : "tasks";
    webSocketService.connect(
      `${apiCoreStore.env?.ws_server_url}/${resource}/${taskId}`,
      appStore.authStore?.user?.access_token,
      {
        onMessage: (messages) => onUpdateRef.current(messages),
      }
    );
    return () => webSocketService.disconnect();
  }, [kind, taskId, webSocketService]);
};

const TaskPage = observer(() => {
  const { t, i18n } = useTranslation();
  const { taskid, policyid } = useParams();
  const executionId = policyid ?? taskid;
  const executionKind = policyid ? ExecutionKind.Policy : ExecutionKind.Task;
  const navigate = useNavigate();

  const taskStore = useMemo(() => new TaskStore(executionKind), [executionKind]);

  useEffect(() => {
    if (executionId) {
      taskStore.reload(executionId);
    }
  }, [executionId, taskStore]);

  useWebSocket(executionId, taskStore.kind, (messages) => {
    if (messages?.length > 0) {
      const entityTag = taskStore.isPolicy ? "policy" : "task";
      const minionTag = taskStore.isPolicy ? "policy-minion" : "task-minion";

      taskStore.updateTasks(
        messages
          .filter((message) => message.message_tag === entityTag)
          .map((message) => message.payload) as ExecutionModel[]
      );
      taskStore.updateMinions(
        messages
          .filter((message) => message.message_tag === minionTag)
          .map((message) => message.payload) as ExecutionMinionRow[]
      );
      taskStore.mergeTaskJobReturnsFromSocket(
        messages
          .filter((message) => message.message_tag === "job-return")
          .map((message) => message.payload as JobReturnModel)
      );
    }
  });

  const listPath = `/core/${taskStore.isPolicy ? "policies" : "tasks"}`;

  return (
    <>
      <PageHeader
        title={t("task.page-title", {
          templateName:
            getLocalizedText(taskStore.task?.task_template?.title, i18n.language) ||
            taskStore.task?.task_template?.name ||
            EMPTY_VALUE,
          taskId: executionId ?? EMPTY_VALUE,
        })}
        customParentPathGenerator={() => listPath}
      />

      <ErrorZone
        level="page"
        loaders={[taskStore.taskLoad]}
        onNavigateHome={() => navigate(listPath)}
      >
        <Flex vertical gap={10} flex={1} style={{ minHeight: 0 }}>
          <TaskRunDetails taskStore={taskStore} />

          <TaskStatusProgress
            counts={taskStore.task?.minions_count}
            executionKind={taskStore.kind}
          />

          <TaskMinionStatusFilter
            counts={taskStore.task?.minions_count}
            executionKind={taskStore.kind}
            selectedCategory={taskStore.minionCategoryFilter}
            onSelectCategory={taskStore.setMinionCategoryFilter}
          />

          <TaskMinions taskStore={taskStore} />
        </Flex>
      </ErrorZone>
    </>
  );
});

export default TaskPage;
