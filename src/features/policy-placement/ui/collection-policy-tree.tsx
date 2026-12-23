import {
  FastTable,
  RefreshButton,
  SearchHighlightText,
  SearchInput,
} from "@saltbox/saltbox-frontend-common";
import { createColumnHelper } from "@tanstack/react-table";
import { Flex, Tooltip } from "antd";
import { observer } from "mobx-react-lite";
import { type ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import { TaskBulkActionsDropdown } from "saltbox-core/features/task-bulk-actions";
import { PolicyTreeTitle } from "saltbox-core/shared/components/task/policy-tree-title";
import { TaskStatusBadge } from "saltbox-core/shared/components/task-status-badge";
import { buildExecutionPagePath, ExecutionKind } from "saltbox-core/shared/execution";

import { type PolicyRow, weightOf } from "../helpers/placement";
import { resolvePolicyTitle } from "../helpers/policy-label";
import { searchPolicyTree } from "../helpers/search-policy-tree";
import { usePolicyTreeSelection } from "../hooks/use-policy-tree-selection";
import { PolicyPlacementStore } from "../store/policy-placement-store";
import { watchCollectionPolicies } from "../store/watch-collection-policies";

import styles from "./collection-policy-tree.module.css";
import { PolicyTreeHeaderContext } from "./policy-tree-header";
import { PolicyTreeSelectionSummary } from "./policy-tree-selection-summary";

const columnHelper = createColumnHelper<PolicyRow>();

type Props = { slug: string; toolbar: ReactNode };

export const CollectionPolicyTree = observer(function CollectionPolicyTree({
  slug,
  toolbar,
}: Props) {
  const { t, i18n } = useTranslation();
  const { t: tCommon } = useTranslation("common");
  const [store] = useState(() => new PolicyPlacementStore(slug));
  const [searchQuery, setSearchQuery] = useState("");
  const { tree, loader } = store;

  useEffect(() => watchCollectionPolicies(store), [store]);

  const getLabel = useCallback(
    (policy: PolicyRow) => {
      const title =
        resolvePolicyTitle(policy.task_template, i18n.language) ?? policy.description?.trim();
      return title ? t("task.page-title", { templateName: title, taskId: policy.id }) : policy.id;
    },
    [t, i18n.language]
  );
  const result = useMemo(
    () => tree && searchPolicyTree(tree, searchQuery, getLabel),
    [tree, searchQuery, getLabel]
  );
  const { column, rowSelection, selectedItems, handleChange, clearSelection } =
    usePolicyTreeSelection(result, getLabel);

  const columns = useMemo(
    () => [
      column,
      columnHelper.display({
        id: "title",
        header: t("minions.policies.table-policy"),
        meta: { minWidth: 520 },
        cell: ({ row: { original: policy } }) => {
          const label = getLabel(policy);
          return (
            <PolicyTreeTitle
              className={result.selectable.has(policy.id) ? undefined : styles.contextOnly}
              position={tree.position.get(policy.id)}
              positionTitle={t("policy-placement.collection-position")}
              condition={policy.parent_id ? policy.condition : null}
            >
              <Link
                to={buildExecutionPagePath(ExecutionKind.Policy, policy.id, slug)}
                title={label}
              >
                <SearchHighlightText text={label} query={searchQuery} />
              </Link>
            </PolicyTreeTitle>
          );
        },
      }),
      columnHelper.accessor("status", {
        header: tCommon("fields.status"),
        meta: { fixedWidth: 220, tdClassName: styles.details },
        cell: ({ getValue }) => (
          <TaskStatusBadge status={getValue()?.type} reason={getValue()?.data?.reason} />
        ),
      }),
      columnHelper.accessor(weightOf, {
        id: "weight",
        header: t("minions.policies.table-weight"),
        meta: { width: "8%", minWidth: 64, tdClassName: styles.details },
      }),
    ],
    [column, t, tCommon, getLabel, tree, slug, searchQuery, result]
  );

  const handleSearch = (query: string) => {
    if (query === searchQuery) return;
    clearSelection();
    setSearchQuery(query);
  };

  const handleCompleted = async () => {
    clearSelection();
    if (loader.status === "idle") return [];
    await loader.run();
    return store.ready ? Array.from(store.tree.byId.values()) : [];
  };

  const searchLabel = t("minions.policies.tree-search");
  const refreshLabel = tCommon("actions.refresh");
  const hasSearch = Boolean(searchQuery && tree?.byId.size);
  return (
    <FastTable.Provider>
      <Flex className="page-actions-buttons" gap="small" wrap>
        <SearchInput
          className={styles.search}
          aria-label={searchLabel}
          placeholder={searchLabel}
          onSearch={handleSearch}
        />
        <TaskBulkActionsDropdown
          isPolicy
          selectedTasks={selectedItems}
          onCompleted={handleCompleted}
        />
        {selectedItems.length > 0 && (
          <PolicyTreeSelectionSummary count={selectedItems.length} onClear={clearSelection} />
        )}
        <FastTable.Toolbar>
          {toolbar}
          {/* isLoading у Listed скрывает строки, поэтому загрузку при обновлении показываем на кнопке. */}
          <Tooltip title={refreshLabel}>
            <span>
              <RefreshButton
                title={false}
                aria-label={refreshLabel}
                aria-busy={loader.isLoading}
                loading={loader.isLoading}
                disabled={loader.isLoading}
                onClick={() => {
                  if (!loader.isLoading) loader.run();
                }}
              />
            </span>
          </Tooltip>
        </FastTable.Toolbar>
      </Flex>
      <PolicyTreeHeaderContext.Provider
        value={{
          selectable: result?.selectable,
          selectedCount: selectedItems.length,
          searchGroups: searchQuery ? result?.groups : undefined,
        }}
      >
        {/* Новый запрос сбрасывает прокрутку и раскрывает ветви. */}
        <FastTable.Listed<PolicyRow>
          key={searchQuery}
          tableId="core-collection-policy-tree"
          tableAria={{ "aria-label": t("minions.policies.execution-order") }}
          columns={columns}
          data={result?.groups.get("") ?? []}
          getRowId={(row) => row.id}
          rowSelection={rowSelection}
          onRowSelectionChange={handleChange}
          showSelectionSummary={false}
          getSubRows={(row) => result.groups.get(row.id)}
          forceExpandAll
          showTreeLines
          useVirtualScroll
          estimatedExpandedRowHeight={45}
          enableColumnSettings={false}
          total={result?.total ?? 0}
          isEmpty={!result?.total}
          isLoading={!tree && loader.isLoading}
          loader={loader}
          locale={{
            empty: hasSearch
              ? t("collection.search-no-results")
              : t("minions.policies.collection-empty"),
            total: hasSearch ? t("minions.policies.tree-matches") : undefined,
          }}
        />
      </PolicyTreeHeaderContext.Provider>
    </FastTable.Provider>
  );
});
