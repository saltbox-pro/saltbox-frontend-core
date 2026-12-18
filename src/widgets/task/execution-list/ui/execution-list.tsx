import {
  FastTable,
  SaltBoxJobValueEditor,
  SaltBoxQueryBuilderContainer,
  usePageSelection,
  WebSocketService,
} from "@saltbox/saltbox-frontend-common";
import { Flex } from "antd";
import { observer } from "mobx-react-lite";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";

import { TaskBulkActionsDropdown } from "saltbox-core/features/task-bulk-actions";
import {
  TASK_TABLE_DEFAULT_HIDDEN_COLUMN_IDS,
  useTaskTableColumns,
} from "saltbox-core/shared/components/task/table";
import {
  buildExecutionPagePath,
  ExecutionKind,
  type ExecutionListItem,
  latestExecution,
} from "saltbox-core/shared/execution";
import { useExecutionFilterSchema } from "saltbox-core/shared/hooks/useExecutionFilterSchema";
import { apiCoreStore, appStore, type TasksFilterStore, TasksStore } from "saltbox-core/store";

type ExecutionListProps = {
  executionKind: ExecutionKind;
  collectionSlug?: string;
  filterStore: TasksFilterStore;
};

const getTaskId = (task: ExecutionListItem) => task.id;
const controlElements = { valueEditor: SaltBoxJobValueEditor };

export const ExecutionList = observer(function ExecutionList({
  executionKind,
  collectionSlug,
  filterStore,
}: ExecutionListProps) {
  const navigate = useNavigate();
  const isPolicy = executionKind === ExecutionKind.Policy;
  const list = isPolicy ? "policies" : "tasks";
  const [store] = useState(() => new TasksStore(executionKind, collectionSlug));
  const { rowSelection, selectedItems, handleRowSelectionChange, syncSelected, clearSelection } =
    usePageSelection(store.tasks, getTaskId, latestExecution);
  const columns = useTaskTableColumns({ executionKind, includeTargetCollection: !collectionSlug });
  const filterSchema = useExecutionFilterSchema({
    executionKind,
    includeTargetCollection: !collectionSlug,
    includeSourceType: true,
  });

  useEffect(() => {
    filterStore.updateFilterSchema(filterSchema);
  }, [filterSchema, filterStore]);

  useEffect(() => {
    store.applyQuery(filterStore.searchMongoDBQuery);
  }, [store, filterStore]);

  useEffect(() => {
    const socket = new WebSocketService<ExecutionListItem>();
    socket.connect(
      `${apiCoreStore.env?.ws_server_url}/${list}`,
      appStore.authStore?.user?.access_token,
      {
        onMessage: (messages) => {
          const updates = messages
            .filter(
              ({ message_tag, payload }) =>
                message_tag === executionKind &&
                (!collectionSlug || payload.target_collection.slug === collectionSlug)
            )
            .map(({ payload }) => payload);
          if (!updates.length) return;
          store.updateTasks(updates);
          syncSelected(updates);
        },
      }
    );
    return () => socket.disconnect();
  }, [collectionSlug, executionKind, list, store, syncSelected]);

  const applyFilters = () => {
    clearSelection();
    store.applyQuery(filterStore.searchMongoDBQuery);
  };

  return (
    <>
      <SaltBoxQueryBuilderContainer
        filterStore={filterStore}
        controlElements={controlElements}
        onSearchButtonClick={applyFilters}
        onResetButtonClick={applyFilters}
        searchLoading={store.tasksLoad.isLoading}
      />
      <FastTable.Provider>
        <Flex className="page-actions-buttons" wrap gap="8px 0">
          <TaskBulkActionsDropdown
            isPolicy={isPolicy}
            selectedTasks={selectedItems}
            onCompleted={() => {
              clearSelection();
              store.loadTasks();
            }}
          />
          <FastTable.Toolbar />
        </Flex>
        <FastTable.Paginated
          tableId={collectionSlug ? `core-minion-${list}` : `core-${list}`}
          columns={columns}
          defaultHiddenColumnIds={TASK_TABLE_DEFAULT_HIDDEN_COLUMN_IDS}
          getRowId={getTaskId}
          data={store.tasks}
          total={store.total}
          isLoading={store.tasksLoad.isLoading}
          onRefresh={store.loadTasks}
          loader={store.tasksLoad}
          pagination={store.pagination}
          sorting={store.sorting}
          scrollResetKey={store.mongoDBQuery}
          rowSelection={rowSelection}
          onRowSelectionChange={handleRowSelectionChange}
          onLazyLoad={store.handleLazyLoad}
          onRowClick={(task) =>
            navigate(
              buildExecutionPagePath(
                executionKind,
                task.id,
                collectionSlug ?? task.target_collection.slug
              )
            )
          }
          useVirtualScroll={!!collectionSlug || !isPolicy}
        />
      </FastTable.Provider>
    </>
  );
});
