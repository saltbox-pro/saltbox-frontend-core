import { TaskListResponseSchema, TaskType } from "@saltbox/saltbox-core-api-client";
import {
  FastTable,
  SelectedItemsCounter,
  createSelectColumn,
  WebSocketMessage,
  WebSocketService,
} from "@saltbox/saltbox-frontend-common";
import { Flex } from "antd";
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
import { apiCoreStore, appStore, TasksStore, TasksFilterStore } from "saltbox-core/store";

import styles from "./minions-task-view.module.css";
import { TasksQueryBuilder } from "./tasks-query-builder";

const TasksTable = FastTable.Paginated<TaskListResponseSchema>;

type MinionsTaskViewProps = {
  slug?: string;
  taskType?: TaskType;
  filterStore: TasksFilterStore;
};

export const MinionsTaskView = observer((props: MinionsTaskViewProps) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { filterStore } = props;

  const [tasksStore] = useState(new TasksStore(props.taskType));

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
        includeTargetCollection: false,
        includeSourceType: true,
        taskType: props.taskType,
      }),
    [props.taskType, t]
  );

  const [webSocketService] = useState(() => new WebSocketService<TaskListResponseSchema>());

  const taskColumns = useTaskTableColumns({
    taskType: props.taskType,
  });

  const columns = useMemo(
    () => [createSelectColumn<TaskListResponseSchema>(), ...taskColumns],
    [taskColumns]
  );

  useEffect(() => {
    webSocketService.connect(
      `${apiCoreStore.env?.ws_server_url}/tasks`,
      appStore.authStore?.user?.access_token,
      {
        onMessage: (messages: Array<WebSocketMessage<TaskListResponseSchema>>) => {
          if (messages?.length > 0) {
            const filteredMessages = messages
              .filter((message) => message.message_tag === "task")
              .filter((message) => !props.taskType || message.payload.task_type === props.taskType)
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
  }, [props.taskType, syncSelectedTasks, tasksStore, webSocketService]);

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
            isPolicy={props.taskType === TaskType.Policy}
            selectedTasks={selectedTasks}
            onCompleted={handleBulkActionCompleted}
          />
          <SelectedItemsCounter count={selectedTasks.length} align="start" />
          <FastTable.Toolbar />
        </div>
        <TasksTable
          tableId={
            props.taskType === TaskType.Policy ? "core-minion-policies" : "core-minion-tasks"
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
          onRowClick={(task) => navigate(`/core/minions/${props.slug}/tasks/${task.id}`)}
          useVirtualScroll
        />
      </FastTable.Provider>
    </Flex>
  );
});
