import {
  FastTable,
  AcceptedMastersActionButton,
  SelectedItemsCounter,
} from "@saltbox/saltbox-frontend-common";
import { Button, Flex, message, theme } from "antd";
import { observer } from "mobx-react-lite";
import { useCallback, useLayoutEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router";
import Parcel from "single-spa-react/parcel";

import { MinionsExportButton } from "saltbox-core/features/minions-export";
import {
  PolicyCreateModal,
  TaskCreateModal,
  useTaskWorkflow,
} from "saltbox-core/features/task-workflow";
import { AddTaskIcon } from "saltbox-core/shared/components/icons";
import { MinionsQueryBuilder } from "saltbox-core/shared/components/minions-query-builder";
import { MinionsTableWithDetailsDrawer } from "saltbox-core/shared/components/minions-table-with-details-drawer";
import { asParcelConfig } from "saltbox-core/shared/utils/as-parcel-config";
import {
  appStore,
  CollectionStore,
  mastersStore,
  MinionFilterStore,
  MinionsStore,
} from "saltbox-core/store";

import { MinionsActionsDropdown } from "./minions-actions-dropdown";
import styles from "./minions-list-view.module.css";
import { useMinionSelection } from "./use-minion-selection";

type MinionListViewProps = {
  slug: string;
  filterStore: MinionFilterStore;
  collectionStore: CollectionStore;
  showFilter: boolean;
  onAddFilter: () => void;
};

export const MinionsListView = observer((props: MinionListViewProps) => {
  const { t } = useTranslation();
  const [messageApi, contextHolder] = message.useMessage();
  const { token } = theme.useToken();
  const location = useLocation();
  const navigate = useNavigate();

  const [minionsStore] = useState(
    () => new MinionsStore(props.filterStore.searchMongoDBQuery, undefined)
  );
  const { rowSelection, selectedMinions, pageCount, handleRowSelectionChange, clearSelection } =
    useMinionSelection(minionsStore.minions);

  const searchQueryKey = JSON.stringify(props.filterStore.searchMongoDBQuery);
  const shouldWaitForFilterSchema =
    props.filterStore.activeFiltersCount > 0 && props.filterStore.isLoading;
  const shouldDeferLoadForNavigationReset = location.state?.resetFilters === true;

  useLayoutEffect(() => {
    if (shouldWaitForFilterSchema || shouldDeferLoadForNavigationReset) {
      return;
    }

    minionsStore.syncAndLoad(props.slug, props.filterStore.searchMongoDBQuery);
  }, [
    props.slug,
    minionsStore,
    searchQueryKey,
    shouldWaitForFilterSchema,
    shouldDeferLoadForNavigationReset,
    props.filterStore,
  ]);

  useLayoutEffect(clearSelection, [clearSelection, props.slug, searchQueryKey]);

  const applySearchFilters = useCallback(() => {
    clearSelection();
    minionsStore.syncAndLoad(props.slug, props.filterStore.searchMongoDBQuery);
  }, [clearSelection, minionsStore, props.slug, props.filterStore]);

  const selectedMinionsCount = selectedMinions.length;

  const {
    isTaskCreateOpen,
    isPolicyCreateOpen,
    openTaskCreate,
    openPolicyCreate,
    closeModal,
    goToTaskPage,
    goToPolicyPage,
  } = useTaskWorkflow();

  const reloadMinions = useCallback(() => {
    minionsStore.loadMinions(props.slug);
  }, [minionsStore, props.slug]);

  let taskModalCreatePlugin: React.ReactNode = null;
  appStore.pluginsStore?.plugins?.["minions.taskmodal.create"]?.forEach((plugin) => {
    taskModalCreatePlugin = (
      <>
        {taskModalCreatePlugin}
        <Parcel config={asParcelConfig(plugin.parcel)} wrapWith="div" />
      </>
    );
  });

  let pageActionsButtonsPlugin: React.ReactNode = null;
  appStore.pluginsStore?.plugins?.["minions.pageactionsbuttons"]?.forEach((plugin) => {
    pageActionsButtonsPlugin = (
      <>
        {pageActionsButtonsPlugin}
        <Parcel
          config={asParcelConfig(plugin.parcel)}
          wrapWith="div"
          selectedMinions={selectedMinions}
        />
      </>
    );
  });

  return (
    <>
      {contextHolder}
      <Flex vertical className={styles.tabWrapper}>
        {props.showFilter && (
          <MinionsQueryBuilder
            slug={props.slug}
            filterStore={props.filterStore}
            onSearch={applySearchFilters}
            onReset={applySearchFilters}
            searchLoading={minionsStore.isLoading}
          />
        )}

        <MinionsTableWithDetailsDrawer
          slug={props.slug}
          minionsStore={minionsStore}
          rowSelection={rowSelection}
          onRowSelectionChange={handleRowSelectionChange}
          filterStore={props.filterStore}
          onAddFilter={props.onAddFilter}
          onFiltersApplied={applySearchFilters}
          onRefresh={reloadMinions}
          toolbar={
            <div className={`page-actions-buttons ${styles.actionsRow}`}>
              <div className={styles.leftGroup}>
                <AcceptedMastersActionButton
                  className={styles.createButton}
                  type="primary"
                  icon={<AddTaskIcon badgeColor={token.colorPrimary} />}
                  messageApi={messageApi}
                  navigate={navigate}
                  checkHasAcceptedMasters={() => mastersStore.hasAcceptedMasters()}
                  warningActionText={t("task-create.warning-action.task")}
                  onAction={openTaskCreate}
                >
                  {t("task-create.create-button")}
                </AcceptedMastersActionButton>

                <AcceptedMastersActionButton
                  className={styles.createButton}
                  icon={<AddTaskIcon />}
                  messageApi={messageApi}
                  navigate={navigate}
                  checkHasAcceptedMasters={() => mastersStore.hasAcceptedMasters()}
                  warningActionText={t("task-create.warning-action.policy")}
                  onAction={openPolicyCreate}
                  disabled={!!selectedMinionsCount}
                >
                  {t("policy-create.create-button")}
                </AcceptedMastersActionButton>

                {pageActionsButtonsPlugin}

                <MinionsActionsDropdown
                  slug={props.slug}
                  collectionTitle={props.collectionStore.collection?.title}
                  query={(props.filterStore.searchMongoDBQuery ?? {}) as Record<string, unknown>}
                  selectedMinions={selectedMinions}
                  clearSelection={clearSelection}
                  reloadMinions={reloadMinions}
                />

                {selectedMinionsCount > 0 && (
                  <div className={styles.selection}>
                    <div
                      className={styles.counts}
                      role="status"
                      style={{
                        backgroundColor: token.colorPrimaryBg,
                        borderRadius: token.borderRadius,
                      }}
                    >
                      <SelectedItemsCounter count={selectedMinionsCount} align="start" />
                      <span style={{ borderColor: token.colorSplit }}>
                        {t("minions.selected-on-page")} <strong>{pageCount}</strong>
                      </span>
                    </div>
                    <Button type="link" size="small" onClick={clearSelection}>
                      {t("minions.clear-selection")}
                    </Button>
                  </div>
                )}
              </div>

              <div className={styles.rightGroup}>
                <MinionsExportButton
                  slug={props.slug}
                  searchFilters={props.filterStore.searchFilters}
                  filterSchema={props.filterStore.filterSchema}
                />
                <FastTable.Toolbar />
              </div>
            </div>
          }
        />

        {isTaskCreateOpen && (
          <TaskCreateModal
            isOpen={isTaskCreateOpen}
            slug={props.slug}
            collection={props.collectionStore.collection}
            minionList={selectedMinions}
            query={selectedMinionsCount > 0 ? undefined : props.filterStore.searchMongoDBQuery}
            queryFilterSchema={props.filterStore.filterSchema}
            onClose={closeModal}
            onTaskCreated={(taskId) => goToTaskPage(taskId, props.slug)}
          />
        )}

        {isPolicyCreateOpen && (
          <PolicyCreateModal
            isOpen={isPolicyCreateOpen}
            slug={props.slug}
            collection={props.collectionStore.collection}
            query={props.filterStore?.searchMongoDBQuery ?? {}}
            queryFilterSchema={props.filterStore.filterSchema}
            onClose={closeModal}
            onTaskCreated={(policyId) => goToPolicyPage(policyId, props.slug)}
          />
        )}
      </Flex>

      {taskModalCreatePlugin}
    </>
  );
});
