import {
  FastTable,
  PageHeader,
  SelectedItemsCounter,
  WebSocketMessage,
  WebSocketService,
  createSelectColumn,
} from "@saltbox/saltbox-frontend-common";
import { observer } from "mobx-react-lite";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";

import { TaskBulkActionsDropdown, useTaskSelection } from "saltbox-core/features/task-bulk-actions";
import {
  TASK_TABLE_DEFAULT_HIDDEN_COLUMN_IDS,
  useTaskTableColumns,
} from "saltbox-core/shared/components/task/table";
import {
  buildExecutionPagePath,
  ExecutionKind,
  type ExecutionListItem,
} from "saltbox-core/shared/execution";
import { useExecutionFilterSchema } from "saltbox-core/shared/hooks/useExecutionFilterSchema";
import { apiCoreStore, appStore, TasksFilterStore, TasksStore } from "saltbox-core/store";

import { TasksQueryBuilder } from "../minions.$slug/-components/tasks-query-builder";

const TasksTable = FastTable.Paginated<ExecutionListItem>;

export default observer(function TasksPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [tasksStore] = useState(() => new TasksStore(ExecutionKind.Task));
  const [filterStore] = useState(() => new TasksFilterStore([], "tasksFilter"));
  const [webSocketService] = useState(() => new WebSocketService<ExecutionListItem>());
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

  const filterSchema = useExecutionFilterSchema({
    includeTargetCollection: true,
    includeSourceType: true,
    executionKind: ExecutionKind.Task,
  });

  const taskColumns = useTaskTableColumns({
    executionKind: ExecutionKind.Task,
    includeTargetCollection: true,
  });
  const columns = [createSelectColumn<ExecutionListItem>(), ...taskColumns];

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
        onMessage: (messages: Array<WebSocketMessage<ExecutionListItem>>) => {
          if (messages?.length > 0) {
            const filteredMessages = messages
              .filter((message) => message.message_tag === "task")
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
  }, []);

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
      <PageHeader title={t("aggregated-tasks.title")} />
      <TasksQueryBuilder
        filterStore={filterStore}
        onSearchButtonClick={handleSearchButtonClick}
        onResetButtonClick={handleResetButtonClick}
        searchLoading={tasksStore.isTasksLoading}
      />
      <FastTable.Provider>
        <div className="page-actions-buttons">
          <TaskBulkActionsDropdown
            selectedTasks={selectedTasks}
            onCompleted={handleBulkActionCompleted}
          />
          <SelectedItemsCounter count={selectedTasks.length} align="start" />
          <FastTable.Toolbar />
        </div>
        <TasksTable
          tableId="core-tasks"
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
            navigate(
              buildExecutionPagePath(ExecutionKind.Task, task.id, task.target_collection.slug)
            )
          }
          useVirtualScroll
        />
      </FastTable.Provider>
    </>
  );
});
