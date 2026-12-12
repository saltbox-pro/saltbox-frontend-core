import { ExportOutlined } from "@ant-design/icons";
import type { JobReturnModel } from "@saltbox/saltbox-core-api-client";
import {
  FastTable,
  createExpanderColumn,
  useInfoDrawer,
  type LoadSource,
} from "@saltbox/saltbox-frontend-common";
import {
  type PaginationState,
  type SortingState,
  type ColumnDef,
  createColumnHelper,
  Row,
} from "@tanstack/react-table";
import { Flex } from "antd";
import { observer } from "mobx-react-lite";
import { type ComponentProps, type ReactNode, useMemo, useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import { EditableTtl, setMinionsTtl } from "saltbox-core/features/job-ttl";
import { buildMasterMinionRedirectPath } from "saltbox-core/features/minion-details";
import {
  JobReturnExecutionTime,
  JobReturnStatusBadge,
} from "saltbox-core/shared/components/job-return";
import { JobReturnRow } from "saltbox-core/shared/components/job-return-row";
import { DRAWER_IDS } from "saltbox-core/shared/constants/drawer-ids";
import {
  isJobReturnTtlEditable,
  resolveEffectiveTtl,
} from "saltbox-core/shared/utils/job-ttl-utils";
import type { JobStore } from "saltbox-core/store";
import {
  MinionDetailsDrawer,
  type MinionDetailsDrawerOpenParams,
} from "saltbox-core/widgets/minion-details-drawer";

import { ExecutionDuration } from "./components/execution-duration";
import { TableView } from "./components/table-view/table-view";
import styles from "./default-job-return-table.module.css";

const columnHelper = createColumnHelper<JobReturnModel>();

const JobReturnsTable = FastTable.Paginated<JobReturnModel>;

type OnLazyLoad = ComponentProps<typeof JobReturnsTable>["onLazyLoad"];

interface DefaultJobReturnTableProps {
  jobReturns: JobReturnModel[];
  jobStore: JobStore;
  enableMinionDrawer?: boolean;
  isFullOutput?: boolean;
  isStepsView?: boolean;
  isTableViewMode?: boolean;
  isLoading?: boolean;
  forceExpand?: boolean;
  pagination: PaginationState;
  sorting: SortingState;
  total: number;
  onLazyLoad: OnLazyLoad;
  tableColumns?: string[];
  tableRows?: Array<Record<string, unknown>>;
  isTableLoading?: boolean;
  tableLoader?: LoadSource;
  loader?: LoadSource;
  onTableLazyLoad?: (pagination: PaginationState) => void;
  onRefresh?: () => void;
  toolbar?: ReactNode;
}

export const DefaultJobReturnTable = observer<DefaultJobReturnTableProps>(
  ({
    jobReturns,
    jobStore,
    enableMinionDrawer = true,
    isFullOutput = false,
    isStepsView = false,
    isTableViewMode = false,
    isLoading = false,
    forceExpand,
    pagination,
    sorting,
    total,
    onLazyLoad,
    tableColumns = [],
    tableRows = [],
    isTableLoading = false,
    tableLoader,
    loader,
    onTableLazyLoad,
    onRefresh,
    toolbar,
  }) => {
    const { t } = useTranslation();
    const { t: tCommon } = useTranslation("common");
    const [isTableInfoAlertVisible, setIsTableInfoAlertVisible] = useState(true);

    const drawer = useInfoDrawer<MinionDetailsDrawerOpenParams, string, HTMLTableSectionElement>({
      getId: (params) => params.drawerId ?? params.minionId,
      drawerId: DRAWER_IDS.minionDetails,
    });

    const handleMinionTtlSubmit = useCallback(
      async (minionId: string, ttlSeconds: number | null) => {
        const jobId = jobStore.jobId;
        if (!jobId) {
          return false;
        }

        const result = await setMinionsTtl({
          jobId,
          minions: [minionId],
          ttl: ttlSeconds,
          errorMessage: t("jobs.ttl-update-error"),
        });

        if (result.ok) {
          jobStore.applyJobReturnsTtl([minionId], ttlSeconds);
        }

        return result.ok;
      },
      [jobStore, t]
    );

    const columns = useMemo<ColumnDef<JobReturnModel>[]>(
      () => [
        createExpanderColumn<JobReturnModel>(),
        columnHelper.accessor("id", {
          header: tCommon("fields.minion-id"),
          cell: (data) => {
            return data.row.original.minion_id;
          },
          meta: {
            showCopy: true,
            copyValue: (row) => row.minion_id,
            actions: [
              {
                icon: <ExportOutlined />,
                getHref: (_, row) => buildMasterMinionRedirectPath(row.salt_master, row.minion_id),
                title: t("minions.open-minion-details-page"),
              },
            ],
            color: "accent",
            minWidth: 300,
          },
        }),
        columnHelper.accessor("status", {
          id: "status",
          header: tCommon("fields.status"),
          cell: (data) => (
            <JobReturnStatusBadge status={data.getValue()} retcode={data.row.original.retcode} />
          ),
          meta: { width: 220 },
        }),
        columnHelper.accessor("retcode", {
          id: "retcode",
          header: t("task.job-returns-table.table-return-code"),
          meta: { width: 150 },
        }),
        columnHelper.accessor("duration_ms", {
          header: t("task.job-returns-table.table-execution-duration"),
          cell: ({ row }) => {
            return (
              <ExecutionDuration
                stamp={row.original.stamp}
                jobReturn={row.original}
                jobReturns={jobReturns}
              />
            );
          },
          meta: { width: "18%" },
        }),
        columnHelper.accessor("stamp", {
          header: t("task.job-returns-table.table-execution-time"),
          cell: (data) => (
            <JobReturnExecutionTime stamp={data.getValue()} status={data.row.original.status} />
          ),
          meta: { width: "15%", minWidth: 170 },
        }),
        columnHelper.display({
          id: "ttl",
          header: t("task.job-returns-table.table-ttl"),
          cell: ({ row }) => {
            const { seconds, isInherited } = resolveEffectiveTtl(
              row.original.ttl,
              jobStore.job?.ttl
            );

            return (
              <EditableTtl
                value={seconds}
                isInherited={isInherited}
                allowInherit
                disabled={!isJobReturnTtlEditable(row.original)}
                onSubmit={(ttlSeconds) => handleMinionTtlSubmit(row.original.minion_id, ttlSeconds)}
              />
            );
          },
          meta: { width: 200 },
        }),
      ],
      [handleMinionTtlSubmit, jobReturns, jobStore.job?.ttl, t, tCommon]
    );

    const handleRowClick = useCallback(
      (jobReturn: JobReturnModel) => {
        drawer.toggle({
          masterId: jobReturn.salt_master,
          minionId: jobReturn.minion_id,
          drawerId: jobReturn.id,
        });
      },
      [drawer]
    );

    const renderJobResult = useCallback(
      ({ row }: { row: Row<JobReturnModel> }) => (
        <JobReturnRow
          jobStore={jobStore}
          row={row.original}
          isFullOutput={isFullOutput}
          isStepsView={isStepsView}
        />
      ),
      [isFullOutput, isStepsView, jobStore]
    );

    return (
      <>
        <FastTable.Provider>
          {toolbar}

          <Flex vertical className={styles.jobReturnTableContainer}>
            {isTableViewMode && onTableLazyLoad ? (
              <TableView
                columns={tableColumns}
                rows={tableRows}
                total={total}
                pagination={pagination}
                isLoading={isTableLoading}
                loader={tableLoader}
                onLazyLoad={onTableLazyLoad}
                onRefresh={onRefresh}
                isInfoAlertVisible={isTableInfoAlertVisible}
                onInfoAlertClose={() => setIsTableInfoAlertVisible(false)}
              />
            ) : (
              <JobReturnsTable
                tableId="core-job-returns-standard"
                columns={columns}
                getRowId={(row) => row.id}
                data={jobReturns}
                total={total}
                isLoading={isLoading}
                loader={loader}
                pagination={pagination}
                sorting={sorting}
                onLazyLoad={onLazyLoad}
                onRefresh={onRefresh}
                useVirtualScroll
                forceExpandAll={forceExpand}
                getRowCanExpand={() => true}
                renderSubComponent={renderJobResult}
                activeRowId={enableMinionDrawer ? drawer.activeRowId : undefined}
                bodyRef={enableMinionDrawer ? drawer.mainContentRef : undefined}
                onRowClick={enableMinionDrawer ? handleRowClick : undefined}
                actionLinkComponent={Link}
              />
            )}
          </Flex>
        </FastTable.Provider>

        {enableMinionDrawer && <MinionDetailsDrawer drawer={drawer} />}
      </>
    );
  }
);
