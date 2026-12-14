import {
  FastTable,
  SelectedItemsCounter,
  createSelectColumn,
  WebSocketMessage,
  WebSocketService,
} from "@saltbox/saltbox-frontend-common";
import { Flex } from "antd";
import { observer } from "mobx-react-lite";
import { useEffect, useState } from "react";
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
import { apiCoreStore, appStore, TasksStore, TasksFilterStore } from "saltbox-core/store";

import styles from "./minions-task-view.module.css";
import { TasksQueryBuilder } from "./tasks-query-builder";

const TasksTable = FastTable.Paginated<ExecutionListItem>;

type MinionsTaskViewProps = {
  slug?: string;
  executionKind?: ExecutionKind;
  filterStore: TasksFilterStore;
};

export const MinionsTaskView = observer((props: MinionsTaskViewProps) => {
  const navigate = useNavigate();
  const { filterStore } = props;
  const executionKind = props.executionKind ?? ExecutionKind.Task;

  const [tasksStore] = useState(() => new TasksStore(executionKind));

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
    includeTargetCollection: false,
    includeSourceType: true,
    executionKind,
  });

  const [webSocketService] = useState(() => new WebSocketService<ExecutionListItem>());

  const taskColumns = useTaskTableColumns({
    executionKind,
  });

  const columns = [createSelectColumn<ExecutionListItem>(), ...taskColumns];
  const listTag = executionKind === ExecutionKind.Policy ? "policy" : "task";
  const listPath = executionKind === ExecutionKind.Policy ? "/policies" : "/tasks";

  useEffect(() => {
    webSocketService.connect(
      `${apiCoreStore.env?.ws_server_url}${listPath}`,
      appStore.authStore?.user?.access_token,
      {
        onMessage: (messages: Array<WebSocketMessage<ExecutionListItem>>) => {
          if (messages?.length > 0) {
            const filteredMessages = messages
              .filter((message) => message.message_tag === listTag)
              .map((message) => message.payload)
              .filter((task) => task.target_collection.slug === tasksStore.collectionSlug);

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
  }, [listPath, listTag, syncSelectedTasks, tasksStore, webSocketService]);

  useEffect(() => {
    filterStore.updateFilterSchema(filterSchema);
  }, [filterSchema, filterStore]);

  useEffect(() => {
    clearSelection();
    if (!props.slug) return;

    tasksStore.init();
    tasksStore.mongoDBQuery = filterStore.searchMongoDBQuery;
    tasksStore.setCollectionSlug(props.slug);
  }, [props.slug, clearSelection, filterStore, tasksStore]);

  const handleSearchButtonClick = () => {
    clearSelection();
    tasksStore.mongoDBQuery = filterStore.searchMongoDBQuery;
    filterStore.handleSearch();
    tasksStore.handleSearch(props.slug);
  };

  const handleResetButtonClick = () => {
    clearSelection();
    filterStore.handleResetFilters();
    tasksStore.mongoDBQuery = filterStore.searchMongoDBQuery;
    tasksStore.handleSearch(props.slug);
  };

  return (
    <Flex className={styles.tabWrapper} vertical>
      <TasksQueryBuilder
        filterStore={filterStore}
        onSearchButtonClick={handleSearchButtonClick}
        onResetButtonClick={handleResetButtonClick}
        searchLoading={tasksStore.isTasksLoading}
      />
      <FastTable.Provider>
        <div className="page-actions-buttons">
          <TaskBulkActionsDropdown
            isPolicy={executionKind === ExecutionKind.Policy}
            selectedTasks={selectedTasks}
            onCompleted={handleBulkActionCompleted}
          />
          <SelectedItemsCounter count={selectedTasks.length} align="start" />
          <FastTable.Toolbar />
        </div>
        <TasksTable
          tableId={
            executionKind === ExecutionKind.Policy ? "core-minion-policies" : "core-minion-tasks"
          }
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
            navigate(buildExecutionPagePath(executionKind, task.id, props.slug))
          }
          useVirtualScroll
        />
      </FastTable.Provider>
    </Flex>
  );
});
