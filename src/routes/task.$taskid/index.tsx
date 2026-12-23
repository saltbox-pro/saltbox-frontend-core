import { type JobReturnModel } from "@saltbox/saltbox-core-api-client";
import {
  EMPTY_VALUE,
  ErrorZone,
  PageHeader,
  Modal,
  getLocalizedText,
} from "@saltbox/saltbox-frontend-common";
import { Alert, Flex, Typography } from "antd";
import { observer } from "mobx-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router";

import { PolicyMigrationWarning } from "saltbox-core/shared/components/task/policy-migration-warning";
import { TaskMinions } from "saltbox-core/shared/components/task/task-minions";
import {
  connectExecutionSocket,
  ExecutionKind,
  type ExecutionMinionRow,
  type ExecutionModel,
} from "saltbox-core/shared/execution";
import { apiCoreStore, appStore, TaskStore } from "saltbox-core/store";
import { TaskMinionStatusFilter } from "saltbox-core/widgets/task/task-minions-status-filter";
import {
  PolicyDependencyResolution,
  TaskRunDetails,
} from "saltbox-core/widgets/task/task-run-details";
import { TaskStatusProgress } from "saltbox-core/widgets/task/task-status-progress";

type TaskWebSocketMessage = ExecutionModel | ExecutionMinionRow | JobReturnModel;

const TaskPage = observer(() => {
  const { t, i18n } = useTranslation();
  const { t: tCommon } = useTranslation("common");
  const { taskid, policyid } = useParams();
  const executionId = policyid ?? taskid ?? "";
  const executionKind = policyid ? ExecutionKind.Policy : ExecutionKind.Task;
  const navigate = useNavigate();

  const resolveScopeRef = useRef<((confirmed: boolean) => void) | null>(null);
  const [isScopeOpen, setIsScopeOpen] = useState(false);
  const taskStore = useMemo(() => {
    const confirmScope = () =>
      new Promise<boolean>((resolve) => {
        resolveScopeRef.current = resolve;
        setIsScopeOpen(true);
      });

    return new TaskStore(executionKind, executionId, confirmScope);
  }, [executionKind, executionId]);

  const closeScope = useCallback((confirmed: boolean) => {
    if (!resolveScopeRef.current) return;
    resolveScopeRef.current(confirmed);
    resolveScopeRef.current = null;
    setIsScopeOpen(false);
  }, []);

  // Отменяем ожидающее действие до отрисовки другой карточки.
  useLayoutEffect(() => () => closeScope(false), [taskStore, closeScope]);

  useEffect(() => {
    if (!executionId) return;
    taskStore.reload();
    const resource = taskStore.isPolicy ? "policies" : "tasks";
    return connectExecutionSocket<TaskWebSocketMessage>(
      `${apiCoreStore.env?.ws_server_url}/${resource}/${executionId}`,
      () => appStore.authStore?.user?.access_token ?? null,
      (messages) => {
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
      },
      taskStore.reload
    );
  }, [executionId, taskStore]);

  const listPath = `/core/${taskStore.isPolicy ? "policies" : "tasks"}`;
  const collection = taskStore.task?.target_collection;
  const collectionName =
    collection?.title || collection?.slug || taskStore.task?.target_collection_id || EMPTY_VALUE;

  return (
    <>
      <Modal
        open={isScopeOpen}
        title={tCommon("confirm.launch-title")}
        okText={tCommon("actions.confirm")}
        cancelText={tCommon("actions.cancel")}
        okButtonProps={{ danger: true }}
        onOk={() => closeScope(true)}
        onCancel={() => closeScope(false)}
      >
        <Typography.Paragraph>
          {t(taskStore.scopeUnknown ? "task.policy-scope-unknown" : "task.policy-filter-removed")}
        </Typography.Paragraph>
        {t("task.confirm-policy-scope", { collectionName, policyId: executionId })}
      </Modal>
      <PageHeader
        title={t("task.page-title", {
          templateName:
            getLocalizedText(taskStore.task?.task_template?.title, i18n.language) ||
            taskStore.task?.task_template?.name ||
            EMPTY_VALUE,
          taskId: executionId || EMPTY_VALUE,
        })}
        customParentPathGenerator={() => listPath}
      />

      <ErrorZone
        level="page"
        loaders={[taskStore.taskLoad]}
        onNavigateHome={() => navigate(listPath)}
      >
        <Flex key={executionId} vertical gap={10} flex={1} style={{ minHeight: 0 }}>
          {taskStore.scopeUnknown && (
            <Alert type="warning" showIcon message={t("task.policy-scope-unknown")} />
          )}
          <PolicyMigrationWarning migration={taskStore.migration} />
          <PolicyDependencyResolution taskStore={taskStore} />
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
