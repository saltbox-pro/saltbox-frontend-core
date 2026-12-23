import {
  FastTable,
  SaltBoxJobValueEditor,
  SaltBoxQueryBuilderContainer,
  usePageSelection,
} from "@saltbox/saltbox-frontend-common";
import { Flex } from "antd";
import { observer } from "mobx-react-lite";
import { type ReactNode, useEffect, useState } from "react";
import { useNavigate } from "react-router";

import { TaskBulkActionsDropdown } from "saltbox-core/features/task-bulk-actions";
import {
  TASK_TABLE_DEFAULT_HIDDEN_COLUMN_IDS,
  useTaskTableColumns,
} from "saltbox-core/shared/components/task/table";
import {
  buildExecutionPagePath,
  connectExecutionSocket,
  ExecutionKind,
  type ExecutionListItem,
  latestExecution,
} from "saltbox-core/shared/execution";
import { useExecutionFilterSchema } from "saltbox-core/shared/hooks/useExecutionFilterSchema";
import { apiCoreStore, appStore, type TasksFilterStore, TasksStore } from "saltbox-core/store";

type ExecutionListProps = {
  active?: boolean;
  toolbar?: ReactNode;
  executionKind: ExecutionKind;
  collectionSlug?: string;
  filterStore: TasksFilterStore;
};

const getTaskId = (task: ExecutionListItem) => task.id;
const controlElements = { valueEditor: SaltBoxJobValueEditor };

export const ExecutionList = observer(function ExecutionList({
  active = true,
  toolbar,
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
    if (!active) {
      clearSelection();
      return;
    }
    store.applyQuery(filterStore.searchMongoDBQuery, { keepPage: true });
    return store.resetList;
  }, [active, store, filterStore, clearSelection]);

  useEffect(() => {
    if (!active) return;
    return connectExecutionSocket<ExecutionListItem>(
      `${apiCoreStore.env?.ws_server_url}/${list}`,
      () => appStore.authStore?.user?.access_token ?? null,
      (messages) => {
        const updates = messages
          .filter(({ message_tag }) => message_tag === executionKind)
          .map(({ payload }) => payload);
        if (!updates.length) return;
        syncSelected(store.updateTasks(updates));
      },
      store.loadTasks
    );
  }, [active, executionKind, list, store, syncSelected]);

  if (!active) return null;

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
            onCompleted={async () => {
              clearSelection();
              await store.tasksLoad.run();
              return store.tasksLoad.status === "success" ? store.tasks : [];
            }}
          />
          <FastTable.Toolbar>{toolbar}</FastTable.Toolbar>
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
