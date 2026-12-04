import { TaskListResponseSchema, TaskType } from "@saltbox/saltbox-core-api-client";
import {
  FastTable,
  PageHeader,
  SelectedItemsCounter,
  createSelectColumn,
  WebSocketMessage,
  WebSocketService,
} from "@saltbox/saltbox-frontend-common";
import { observer } from "mobx-react-lite";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";

import { TaskBulkActionsDropdown, useTaskSelection } from "saltbox-core/features/task-bulk-actions";
import {
  TASK_TABLE_DEFAULT_HIDDEN_COLUMN_IDS,
  useTaskTableColumns,
} from "saltbox-core/shared/components/task/table";
import { getTasksFilterSchema } from "saltbox-core/shared/constants/filter-schemas";
import { apiCoreStore, appStore, TasksFilterStore, TasksStore } from "saltbox-core/store";

import { TasksQueryBuilder } from "../minions.$slug/-components/tasks-query-builder";

const PoliciesTable = FastTable.Paginated<TaskListResponseSchema>;

export default observer(function PoliciesPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [tasksStore] = useState(() => new TasksStore(TaskType.Policy));
  const [filterStore] = useState(() => new TasksFilterStore([], "policiesFilter"));
  const [webSocketService] = useState(() => new WebSocketService<TaskListResponseSchema>());

  const {
    rowSelection,
    selectedTasks,
    handleRowSelectionChange,
    syncSelectedTasks,
    clearSelection,
  } = useTaskSelection(tasksStore.tasks);

  const handleBulkActionCompleted = () => {
    clearSelection();
    tasksStore.loadTasks();
  };

  const filterSchema = useMemo(
    () =>
      getTasksFilterSchema(t, {
        includeTargetCollection: true,
        includeSourceType: false,
        taskType: TaskType.Policy,
      }),
    [t]
  );

  const taskColumns = useTaskTableColumns({
    taskType: TaskType.Policy,
    includeTargetCollection: true,
  });

  const columns = useMemo(
    () => [createSelectColumn<TaskListResponseSchema>(), ...taskColumns],
    [taskColumns]
  );

  useEffect(() => {
    filterStore.updateFilterSchema(filterSchema);
  }, [filterSchema, filterStore]);

  useEffect(() => {
    tasksStore.mongoDBQuery = filterStore.searchMongoDBQuery;
    tasksStore.loadTasks();
  }, [filterStore, tasksStore]);

  useEffect(() => {
    webSocketService.connect(
      `${apiCoreStore.env?.ws_server_url}/tasks`,
      appStore.authStore?.user?.access_token,
      {
        onMessage: (messages: Array<WebSocketMessage<TaskListResponseSchema>>) => {
          if (messages?.length > 0) {
            const filteredMessages = messages
              .filter((message) => message.message_tag === "task")
              .filter((message) => message.payload.task_type === TaskType.Policy)
              .map((message) => message.payload);

            tasksStore.updateTasks(filteredMessages);
            syncSelectedTasks(filteredMessages);
          }
        },
      }
    );
    return () => {
      webSocketService.disconnect();
      tasksStore.init();
    };
  }, [syncSelectedTasks, tasksStore, webSocketService]);

  const handleSearchButtonClick = () => {
    clearSelection();
    tasksStore.mongoDBQuery = filterStore.searchMongoDBQuery;
    tasksStore.handleSearch(undefined);
  };

  const handleResetButtonClick = () => {
    clearSelection();
    filterStore.handleResetFilters();
    tasksStore.mongoDBQuery = filterStore.searchMongoDBQuery;
    tasksStore.handleSearch(undefined);
  };

  return (
    <>
      <PageHeader title={t("aggregated-tasks.policies-title")} />
      <TasksQueryBuilder
        filterStore={filterStore}
        onSearchButtonClick={handleSearchButtonClick}
        onResetButtonClick={handleResetButtonClick}
        searchLoading={tasksStore.isTasksLoading}
      />
      <FastTable.Provider>
        <div className="page-actions-buttons">
          <TaskBulkActionsDropdown
            isPolicy
            selectedTasks={selectedTasks}
            onCompleted={handleBulkActionCompleted}
          />
          <SelectedItemsCounter count={selectedTasks.length} align="start" />
          <FastTable.Toolbar />
        </div>
        <PoliciesTable
          tableId="core-policies"
          columns={columns}
          defaultHiddenColumnIds={TASK_TABLE_DEFAULT_HIDDEN_COLUMN_IDS}
          getRowId={(row) => row.id}
          data={tasksStore.tasks}
          total={tasksStore.total}
          isLoading={tasksStore.isTasksLoading}
          onRefresh={() => tasksStore.loadTasks()}
          loader={tasksStore.tasksLoad}
          pagination={tasksStore.pagination}
          sorting={tasksStore.sorting}
          rowSelection={rowSelection}
          onRowSelectionChange={handleRowSelectionChange}
          onLazyLoad={(pagination, sorting) => tasksStore.handleLazyLoad(pagination, sorting)}
          onRowClick={(task) =>
            navigate(`/core/minions/${task.target_collection.slug}/tasks/${task.id}`)
          }
          useVirtualScroll={false}
        />
      </FastTable.Provider>
    </>
  );
});
