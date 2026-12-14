import { ExportOutlined, IssuesCloseOutlined } from "@ant-design/icons";
import {
  ExportToCsv,
  FastTable,
  buildCsvExportFilename,
  formatTimeByUserTZ,
  runMutation,
  useInfoDrawer,
} from "@saltbox/saltbox-frontend-common";
import { createColumnHelper } from "@tanstack/react-table";
import { toJS } from "mobx";
import { observer } from "mobx-react-lite";
import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import { buildMinionDetailsPagePath } from "saltbox-core/features/minion-details";
import { MinionTaskResultsDrawer } from "saltbox-core/features/task/job-return";
import { MinionTaskStatus } from "saltbox-core/shared/components/minion-task-status";
import { exportTaskMinionsCsv } from "saltbox-core/shared/components/task/task-minions/service/export-task-minions-csv.service";
import { DRAWER_IDS } from "saltbox-core/shared/constants/drawer-ids";
import { type ExecutionMinionRow, ExecutionMinionStatus } from "saltbox-core/shared/execution";
import type { TaskStore } from "saltbox-core/store";
import { useRestartFailedMinionHandler } from "saltbox-core/widgets/task/minion-task-restart-failed-button";

import styles from "./task-minions.module.css";

const TaskMinionsTable = FastTable.Paginated<ExecutionMinionRow>;
const columnHelper = createColumnHelper<ExecutionMinionRow>();

const TASK_MINIONS_DEFAULT_HIDDEN_COLUMN_IDS = ["master"];

export interface TaskMinionsProps {
  taskStore: TaskStore;
}

export const TaskMinions = observer(function TaskMinions({ taskStore }: TaskMinionsProps) {
  const { t } = useTranslation();
  const { t: tCommon } = useTranslation("common");

  const taskDrawer = useInfoDrawer<ExecutionMinionRow, string, HTMLTableSectionElement>({
    getId: (minion) => minion.id,
    drawerId: DRAWER_IDS.minionTaskResults,
  });

  const selectedMinion = useMemo(() => {
    if (taskDrawer.openedId == null) return null;
    return taskStore.minions?.find((m) => m.id === taskDrawer.openedId) ?? null;
  }, [taskDrawer.openedId, taskStore.minions]);

  const slug = taskStore.task?.target_collection?.slug ?? null;
  const collectionSlug = taskStore.task?.target_collection?.slug ?? "";
  const taskId = taskStore.task?.id;

  const handleRestartFailedMinionClick = useRestartFailedMinionHandler(
    taskStore.handleRestartFailedMinion,
    t
  );

  const handleExportToCsv = useCallback(async () => {
    if (!taskId) {
      return false;
    }

    const result = await runMutation({
      run: () =>
        exportTaskMinionsCsv(
          taskId,
          buildCsvExportFilename(
            `${taskStore.isPolicy ? "policy_results" : "task_results"}_${taskId}`
          ),
          taskStore.kind
        ),
      errorMessage: tCommon("export-to-csv.error", {
        subject: t("task.export-subject", {
          context: taskStore.isPolicy ? "policy" : undefined,
        }),
      }),
    });

    return result.ok;
  }, [t, tCommon, taskId, taskStore.isPolicy, taskStore.kind]);

  const columns = useMemo(
    () => [
      columnHelper.accessor("minion_id", {
        header: tCommon("fields.minion-id"),
        meta: {
          showCopy: true,
          copyValue: (row: ExecutionMinionRow) => row.minion_id ?? "",
          actions: [
            {
              icon: <ExportOutlined />,
              getHref: (_, row) =>
                buildMinionDetailsPagePath(collectionSlug, row.minion_inner_id ?? ""),
              title: t("minions.open-minion-details-page"),
              visible: (_, row) => !!(collectionSlug && row.minion_inner_id),
            },
            {
              icon: <IssuesCloseOutlined />,
              title: t("task.restart-failed-minion"),
              visible: (_, row) =>
                row.status === ExecutionMinionStatus.Failed &&
                !!taskStore.handleRestartFailedMinion,
              onClick: async (_, row) => {
                await handleRestartFailedMinionClick(row.minion_inner_id, row.minion_id);
              },
              buttonProps: {
                color: "orange",
                variant: "solid",
              },
            },
          ],
          color: "accent",
          width: "23%",
          minWidth: 320,
        },
      }),
      columnHelper.accessor("status", {
        header: tCommon("fields.status"),
        cell: (data) => <MinionTaskStatus status={data.getValue()} showIcon />,
        meta: { width: "15%", minWidth: 200 },
      }),
      columnHelper.accessor("count_runs", {
        header: t("task.minions.table-count-runs"),
        meta: { width: "15%" },
      }),
      columnHelper.accessor("start_last_dt", {
        header: t("task.minions.table-started"),
        cell: (data) =>
          data.getValue()
            ? formatTimeByUserTZ(data.getValue())
            : t("task.minions.table-not-started"),
        meta: { width: "15%", minWidth: 170 },
      }),
      columnHelper.accessor("finished_dt", {
        header: t("task.minions.table-finished"),
        cell: (data) =>
          data.getValue()
            ? formatTimeByUserTZ(data.getValue())
            : t("task.minions.table-not-started"),
        meta: { width: "15%", minWidth: 170 },
      }),
      columnHelper.accessor("master", {
        header: tCommon("fields.master"),
        meta: { width: "17%", minWidth: 240 },
      }),
    ],
    [
      collectionSlug,
      handleRestartFailedMinionClick,
      t,
      tCommon,
      taskStore.handleRestartFailedMinion,
    ]
  );

  return (
    <>
      <FastTable.Provider>
        <div className="page-actions-buttons">
          <div className={styles.toolbarActions}>
            {taskId ? (
              <ExportToCsv
                key={taskId}
                scope={t("task.export-scope", {
                  context: taskStore.isPolicy ? "policy" : undefined,
                })}
                onExport={handleExportToCsv}
              />
            ) : null}
            <FastTable.Toolbar />
          </div>
        </div>

        <TaskMinionsTable
          tableId="core-task-minions"
          columns={columns}
          getRowId={(row) => row.id}
          data={taskStore.minions}
          total={taskStore.totalMinions}
          isLoading={taskStore.isMinionsLoading}
          onRefresh={taskId ? () => taskStore.loadMinions(taskId) : undefined}
          loader={taskStore.taskMinionsLoad}
          pagination={taskStore.minionsPagination}
          sorting={taskStore.minionsSorting}
          onLazyLoad={taskStore.handleMinionsLazyLoad}
          activeRowId={taskDrawer.activeRowId}
          bodyRef={taskDrawer.mainContentRef}
          onRowClick={(minion) => {
            taskDrawer.toggle(toJS(minion));
          }}
          useVirtualScroll={false}
          actionLinkComponent={Link}
          defaultHiddenColumnIds={TASK_MINIONS_DEFAULT_HIDDEN_COLUMN_IDS}
        />
      </FastTable.Provider>

      <MinionTaskResultsDrawer
        taskStore={taskStore}
        taskId={taskStore.task?.id}
        isOpened={taskDrawer.isOpened}
        openedId={taskDrawer.openedId}
        selectedMinion={selectedMinion}
        slug={slug}
        onClose={taskDrawer.close}
        onRestartFailedMinion={taskStore.handleRestartFailedMinion}
      />
    </>
  );
});
