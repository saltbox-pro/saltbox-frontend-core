import { type JobsListResponse } from "@saltbox/saltbox-core-api-client";
import {
  CellAction,
  FastTable,
  FilterActionButton,
  formatTimeByUserTZ,
} from "@saltbox/saltbox-frontend-common";
import { createColumnHelper } from "@tanstack/react-table";
import { message } from "antd";
import { observer } from "mobx-react-lite";
import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";

import { EntitySourceType } from "saltbox-core/shared/components/entity-source";
import { JobStatusBadge } from "saltbox-core/shared/components/job-status-badge";
import {
  JOB_DATE_RANGE_PRESET,
  type JobDateRangePreset,
} from "saltbox-core/shared/constants/job-date-range-presets";
import type { JobsStore } from "saltbox-core/store";

const Table = FastTable.Paginated<JobsListResponse>;

const PRESET_TO_PERIOD_KEY: Record<JobDateRangePreset, string> = {
  [JOB_DATE_RANGE_PRESET.TODAY]: "jobs.period-today",
  [JOB_DATE_RANGE_PRESET.MINUTES_10]: "jobs.period-10-minutes",
  [JOB_DATE_RANGE_PRESET.MINUTES_30]: "jobs.period-30-minutes",
  [JOB_DATE_RANGE_PRESET.HOUR_1]: "jobs.period-1-hour",
  [JOB_DATE_RANGE_PRESET.HOUR_3]: "jobs.period-3-hours",
  [JOB_DATE_RANGE_PRESET.HOUR_12]: "jobs.period-12-hours",
  [JOB_DATE_RANGE_PRESET.DAY_1]: "jobs.period-1-day",
  [JOB_DATE_RANGE_PRESET.ALL_TIME]: "jobs.period-all-time",
};

const DEFAULT_HIDDEN_COLUMN_IDS = ["tgt_type", "user.name"];

const columnHelper = createColumnHelper<JobsListResponse>();

export interface JobsTableProps {
  store: JobsStore;
  tableId: string;
  hideMasterColumn?: boolean;
  onCellFilterClick: () => void;
}

export const JobsTable = observer<JobsTableProps>(function JobsTable({
  store,
  tableId,
  hideMasterColumn,
  onCellFilterClick,
}) {
  const { t } = useTranslation();
  const { t: tCommon } = useTranslation("common");
  const navigate = useNavigate();
  const jobsEmptyText = useMemo(() => {
    const period = t(PRESET_TO_PERIOD_KEY[store.dateRangePreset]);
    return t("jobs.empty-for-period", { period });
  }, [store.dateRangePreset, t]);

  const createFilterAction = useCallback(
    (fieldName: string): CellAction<JobsListResponse> => ({
      icon: FilterActionButton.getIcon(),
      getPresentation: (value) =>
        FilterActionButton.getPresentation(store.hasCellFilter(fieldName, value)),
      onClick: (value) => {
        const result = store.applyCellFilter(fieldName, value);
        if (result === "unsupported") {
          message.warning(t("jobs.filter-value-unsupported"));
          return;
        }
        if (result === "added") {
          onCellFilterClick();
        }
      },
    }),
    [onCellFilterClick, store, t]
  );

  const masterColumn = useMemo(
    () =>
      hideMasterColumn
        ? []
        : [
            columnHelper.accessor("salt_master", {
              header: tCommon("fields.master"),
              meta: {
                width: "11%",
                actions: [createFilterAction("salt_master")],
              },
            }),
          ],
    [createFilterAction, hideMasterColumn, tCommon]
  );

  const columns = useMemo(
    () => [
      columnHelper.accessor("jid", {
        header: t("jobs.table-jid"),
        meta: {
          showCopy: true,
          color: "accent",
          width: "13%",
          minWidth: 220,
        },
      }),
      columnHelper.accessor("fun", {
        header: t("jobs.table-function"),
        meta: {
          width: "14%",
          minWidth: 180,
          actions: [createFilterAction("fun")],
        },
      }),
      columnHelper.accessor("status", {
        header: tCommon("fields.status"),
        cell: (data) => (
          <JobStatusBadge
            status={data.getValue()}
            launchErrorType={data.row.original.launch_error_type}
          />
        ),
        meta: {
          width: "12%",
          minWidth: 180,
          actions: [createFilterAction("status")],
        },
      }),
      columnHelper.accessor((row) => row.source?.type, {
        id: "source.type",
        header: t("entity-source.column"),
        cell: (data) => {
          return (
            <EntitySourceType type={data.getValue()} sourceId={data.row.original?.source?.id} />
          );
        },
        meta: {
          width: "9%",
          minWidth: 150,
          actions: [createFilterAction("source.type")],
        },
      }),
      columnHelper.accessor("tgt", {
        header: t("jobs.table-targets"),
        meta: {
          showCopy: true,
          getTitle: (value) =>
            t("jobs.table-targets-tooltip", {
              target: String(value ?? ""),
              defaultValue: String(value ?? ""),
            }),
          width: "15%",
          minWidth: 230,
          actions: [createFilterAction("tgt")],
        },
      }),
      columnHelper.accessor("tgt_type", {
        header: t("jobs.table-target-type"),
        meta: {
          width: "10%",
          minWidth: 190,
          actions: [createFilterAction("tgt_type")],
        },
      }),
      ...masterColumn,
      columnHelper.accessor("user.name", {
        id: "user.name",
        header: tCommon("fields.author"),
        meta: {
          width: "10%",
          actions: [createFilterAction("user.name")],
        },
      }),
      columnHelper.accessor("created", {
        header: tCommon("fields.created"),
        cell: (data) => formatTimeByUserTZ(data.getValue()),
        meta: { width: "11%", minWidth: 170 },
      }),
    ],
    [t, tCommon, createFilterAction, masterColumn]
  );

  return (
    <Table
      tableId={tableId}
      columns={columns}
      defaultHiddenColumnIds={DEFAULT_HIDDEN_COLUMN_IDS}
      getRowId={(row) => row.id}
      data={store.jobs}
      total={store.total}
      isLoading={store.isJobsLoading}
      onRefresh={() => store.refreshJobs()}
      loader={store.jobsLoad}
      pagination={store.pagination}
      sorting={store.sorting}
      onLazyLoad={(pagination, sorting) => store.handleLazyLoad(pagination, sorting)}
      onRowClick={(job) => navigate(`/core/jobs/${job.id}`)}
      useVirtualScroll={false}
      locale={{ empty: jobsEmptyText }}
    />
  );
});
