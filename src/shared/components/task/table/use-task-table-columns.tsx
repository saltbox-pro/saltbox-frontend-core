import {
  createSelectColumn,
  formatTimeByUserTZ,
  getLocalizedText,
} from "@saltbox/saltbox-frontend-common";
import { createColumnHelper } from "@tanstack/react-table";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import { CollectionLink } from "saltbox-core/shared/components/collection-link";
import { EntitySourceType } from "saltbox-core/shared/components/entity-source";
import { PolicyMigrationWarning } from "saltbox-core/shared/components/task/policy-migration-warning";
import { TaskMinionsCountProgress } from "saltbox-core/shared/components/task/task-minions-count-progress";
import { TaskStatusBadge } from "saltbox-core/shared/components/task-status-badge";
import {
  ExecutionKind,
  getPolicyMigration,
  type ExecutionListItem,
} from "saltbox-core/shared/execution";

const columnHelper = createColumnHelper<ExecutionListItem>();

export const TASK_TABLE_DEFAULT_HIDDEN_COLUMN_IDS = ["id", "task_template.name", "user.name"];

export function useTaskTableColumns({
  executionKind,
  includeTargetCollection = false,
}: {
  executionKind?: ExecutionKind;
  includeTargetCollection?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const { t: tCommon } = useTranslation("common");

  return useMemo(() => {
    const templateTitleColumn = columnHelper.accessor("task_template.title", {
      id: "task_template.title",
      header: t("minions.table-task-template-title"),
      cell: (data) => getLocalizedText(data.getValue(), i18n.language) || null,
      meta: { width: "15%", minWidth: 180 },
    });

    return [
      createSelectColumn<ExecutionListItem>("page"),
      ...(includeTargetCollection
        ? [
            columnHelper.accessor("target_collection.title", {
              id: "target_collection.title",
              header: tCommon("fields.collection-name"),
              cell: (data) => (
                <CollectionLink slug={data.row.original?.target_collection?.slug}>
                  {data.getValue()}
                </CollectionLink>
              ),
              meta: { width: "15%", minWidth: 180 },
            }),
            templateTitleColumn,
          ]
        : [templateTitleColumn]),
      columnHelper.accessor("status.type", {
        id: "status.type",
        header: tCommon("fields.status"),
        cell: (data) => (
          <>
            <TaskStatusBadge
              status={data.getValue()}
              reason={data.row.original.status?.data?.reason}
            />
            {executionKind === ExecutionKind.Policy && (
              <PolicyMigrationWarning
                compact
                migration={getPolicyMigration(data.row.original.status?.data)}
              />
            )}
          </>
        ),
        meta: { width: "12%", minWidth: 190 },
      }),
      columnHelper.accessor("minions_count.total", {
        id: "minions_count.total",
        header: t("minions.table-total-clients"),
        cell: (data) => data.getValue() ?? 0,
        meta: { width: "10%", minWidth: 150 },
      }),
      columnHelper.accessor("minions_count.failed", {
        id: "minions_count.failed",
        header: t("minions.table-failed-clients"),
        cell: (data) => data.getValue() ?? 0,
        meta: { width: "10%", minWidth: 180 },
      }),
      columnHelper.display({
        id: "minions_count.progress",
        header: t("minions.table-progress"),
        enableSorting: false,
        cell: (data) => (
          <TaskMinionsCountProgress
            counts={data.row.original?.minions_count}
            executionKind={executionKind}
          />
        ),
        meta: { width: "10%", minWidth: 130 },
      }),
      ...(executionKind === ExecutionKind.Policy
        ? []
        : [
            columnHelper.accessor("source.type", {
              id: "source.type",
              header: t("entity-source.column"),
              cell: (data) => (
                <EntitySourceType type={data.getValue()} sourceId={data.row.original?.source?.id} />
              ),
              meta: { width: "10%", minWidth: 150 },
            }),
          ]),
      columnHelper.accessor("task_template.name", {
        id: "task_template.name",
        header: t("minions.table-task-template-name"),
        meta: { width: "12%", minWidth: 210 },
      }),
      columnHelper.accessor("id", {
        header:
          executionKind === ExecutionKind.Policy
            ? t("minions.table-policy-id")
            : t("minions.table-task-id"),
        meta: { showCopy: true, color: "accent", width: "12%", minWidth: 170 },
      }),
      columnHelper.accessor("user.name", {
        id: "user.name",
        header: tCommon("fields.author"),
        meta: { width: "10%", minWidth: 150 },
      }),
      columnHelper.accessor("created", {
        header: tCommon("fields.created"),
        cell: (data) => formatTimeByUserTZ(data.getValue()),
        meta: { width: "13%", minWidth: 170 },
      }),
    ];
  }, [i18n.language, includeTargetCollection, t, tCommon, executionKind]);
}
