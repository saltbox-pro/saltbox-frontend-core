import { ExportOutlined, PlusOutlined, ReloadOutlined } from "@ant-design/icons";
import {
  CreateJobRequestTgtTypeEnum,
  JobReturnModel,
  type MinionDetailSchema,
} from "@saltbox/saltbox-core-api-client";
import {
  BaseActionButton,
  CopyToClipboardButton,
  FastTable,
  createExpanderColumn,
  FastTableRowExpander,
  FilterToggleButton,
  formatTimeByUserTZ,
  useFiltersToggle,
  AcceptedMastersActionButton,
  JsonPreview,
  type LoadSource,
} from "@saltbox/saltbox-frontend-common";
import {
  ColumnDef,
  createColumnHelper,
  PaginationState,
  Row,
  SortingState,
} from "@tanstack/react-table";
import { Flex, message, Spin } from "antd";
import { observer } from "mobx-react-lite";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";

import {
  JobModalShell,
  useJobModalFlowState,
  type JobReplayBaseline,
} from "saltbox-core/features/job-modal";
import {
  JobReturnExecutionTime,
  JobReturnStatusBadge,
} from "saltbox-core/shared/components/job-return";
import { JobReturnRow } from "saltbox-core/shared/components/job-return-row";
import { getMinionJobReturnsFilterSchema } from "saltbox-core/shared/constants/filter-schemas";
import { JobFilterStore, JobStore, mastersStore } from "saltbox-core/store";

import { JobReturnsQueryBuilder } from "./job-returns-query-builder";
import styles from "./minion-job-returns-tab.module.css";

const jobReturnsColumnHelper = createColumnHelper<JobReturnModel>();
const JobReturnsTable = FastTable.Paginated<JobReturnModel>;
const minionJobReturnsSorting: SortingState = [{ id: "created", desc: true }];
const JobDetails = lazy(() =>
  import("saltbox-core/features/job-details").then(({ JobDetails }) => ({ default: JobDetails }))
);

function ReturnExpander({
  row,
  rows,
}: {
  row: Row<JobReturnModel>;
  rows: Map<string, Row<JobReturnModel>>;
}) {
  // FastTable passes only the original record to onRowClick. Share its row with the built-in button.
  useLayoutEffect(() => {
    rows.set(row.id, row);
    return () => {
      rows.delete(row.id);
    };
  }, [row, rows]);
  return <FastTableRowExpander row={row} />;
}

interface JobReturnsConfig {
  jobReturns: JobReturnModel[];
  jobStore: JobStore;
  isLoading: boolean;
  loader?: LoadSource;
  pagination: PaginationState;
  sorting: SortingState;
  total: number;
  onLazyLoad: (pagination: PaginationState, sorting: SortingState) => void;
  onRefresh?: () => void;
  onReplayJob: (row: JobReturnModel) => void;
  onOpenJob: (jobId: JobReturnModel["job_id"]) => void;
}

interface MinionJobReturnsTableProps extends JobReturnsConfig {
  tableId: string;
}

interface MinionJobReturnsTabViewProps {
  jobReturnsConfig: JobReturnsConfig;
  hideHistory: boolean;
  jobReturnsTabActions?: React.ReactNode;
  filterButton: React.ReactNode;
  jobReturnsFilter?: React.ReactNode;
}

const MinionJobReturnsTable = ({
  onLazyLoad,
  sorting,
  jobReturns,
  jobStore,
  isLoading,
  loader,
  total,
  pagination,
  onRefresh,
  onReplayJob,
  onOpenJob,
  tableId,
}: MinionJobReturnsTableProps) => {
  const { t } = useTranslation();
  const { t: tCommon } = useTranslation("common");

  const visibleRows = useMemo(() => new Map<string, Row<JobReturnModel>>(), []);
  const columns = useMemo<ColumnDef<JobReturnModel>[]>(
    () => [
      {
        ...createExpanderColumn<JobReturnModel>(),
        cell: ({ row }) => <ReturnExpander row={row} rows={visibleRows} />,
      },
      jobReturnsColumnHelper.accessor("jid", {
        header: t("jobs.table-jid"),
        cell: ({ getValue }) => <span className={styles.jid}>{getValue()}</span>,
        meta: {
          renderCopy: (row) => (
            <>
              {row.job_id && (
                <BaseActionButton
                  icon={<ExportOutlined />}
                  title={t("minions.open-job")}
                  onClick={() => onOpenJob(row.job_id)}
                />
              )}
              {row.jid && <CopyToClipboardButton text={row.jid} />}
            </>
          ),
          color: "accent",
          actions: [
            {
              icon: <ReloadOutlined />,
              onClick: (_, row) => {
                onReplayJob(row);
              },
              title: t("jobs.replay-job"),
            },
          ],
          width: "13%",
          minWidth: 290,
        },
      }),
      jobReturnsColumnHelper.accessor("fun", {
        header: t("task.job-returns-table.table-fun"),
        meta: { width: "14%", minWidth: 180 },
      }),
      jobReturnsColumnHelper.accessor("status", {
        header: tCommon("fields.status"),
        cell: (data) => (
          <JobReturnStatusBadge status={data.getValue()} retcode={data.row.original.retcode} />
        ),
        meta: { width: "10%" },
      }),
      jobReturnsColumnHelper.accessor("fun_args", {
        header: t("jobs.arguments"),
        cell: (data) => (
          <JsonPreview
            singleLine
            value={data.getValue()}
            title={t("jobs.arguments")}
            emptyLabel={t("jobs.no-arguments")}
          />
        ),
        meta: { width: "15%", minWidth: 200 },
      }),
      jobReturnsColumnHelper.accessor("fun_kwarg", {
        header: t("jobs.key-value-arguments"),
        cell: (data) => (
          <JsonPreview
            singleLine
            value={data.getValue()}
            title={t("jobs.key-value-arguments")}
            emptyLabel={t("jobs.no-key-value-arguments")}
          />
        ),
        meta: { width: "15%", minWidth: 200 },
      }),
      jobReturnsColumnHelper.accessor("stamp", {
        header: t("task.job-returns-table.table-execution-time"),
        cell: (data) => (
          <JobReturnExecutionTime stamp={data.getValue()} status={data.row.original.status} />
        ),
        meta: { width: "15%", minWidth: 170 },
      }),
      jobReturnsColumnHelper.accessor("created", {
        header: tCommon("fields.created"),
        cell: (data) => formatTimeByUserTZ(data.getValue()),
        meta: { width: "15%", minWidth: 170 },
      }),
    ],
    [onOpenJob, onReplayJob, visibleRows, t, tCommon]
  );

  const renderJobResult = useCallback(
    ({ row }: { row: Row<JobReturnModel> }) => (
      <JobReturnRow jobStore={jobStore} row={row.original} />
    ),
    [jobStore]
  );

  return (
    <div className={styles.jobReturnsTableWrapper}>
      <JobReturnsTable
        tableId={tableId}
        columns={columns}
        data={jobReturns}
        total={total}
        isLoading={isLoading}
        loader={loader}
        pagination={pagination}
        sorting={sorting}
        onLazyLoad={onLazyLoad}
        onRefresh={onRefresh}
        getRowId={(row) => row.id}
        onRowClick={(jobReturn) => visibleRows.get(jobReturn.id)?.toggleExpanded()}
        useVirtualScroll={false}
        renderSubComponent={renderJobResult}
        getRowCanExpand={() => true}
      />
    </div>
  );
};

function MinionJobReturnsTabView({
  jobReturnsConfig,
  hideHistory,
  jobReturnsTabActions,
  filterButton,
  jobReturnsFilter,
}: MinionJobReturnsTabViewProps) {
  return (
    <Flex
      vertical
      className={styles.jobReturnsWrapper}
      style={hideHistory ? { display: "none" } : undefined}
    >
      {jobReturnsFilter && <div className={styles.jobReturnsFilterWrapper}>{jobReturnsFilter}</div>}
      <FastTable.Provider>
        <div className="page-actions-buttons">
          {jobReturnsTabActions}
          <div className={styles.tableTools}>
            {filterButton}
            <FastTable.Toolbar />
          </div>
        </div>
        <MinionJobReturnsTable {...jobReturnsConfig} tableId="core-minion-job-returns-drawer" />
      </FastTable.Provider>
    </Flex>
  );
}

export const MinionJobReturnsTab = observer(function MinionJobReturnsTab({
  minion,
  isActive,
}: {
  minion: MinionDetailSchema | null;
  isActive: boolean;
}) {
  const { t } = useTranslation();
  const [messageApi, contextHolder] = message.useMessage();
  const navigate = useNavigate();
  const { isOpen: shownFilters, toggle: toggleShownFilters } = useFiltersToggle(false);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const jobStore = useMemo(() => new JobStore(minionJobReturnsSorting), []);
  const lastLoadedMinionIdRef = useRef<string | null>(null);

  const jobReturnsFilterStore = useMemo(
    () => new JobFilterStore([], `jobReturnsFilter:${minion?.id ?? "unknown"}`),
    [minion?.id]
  );

  const handleOpenJob = useCallback((jobId: JobReturnModel["job_id"]) => {
    if (jobId) setSelectedJobId(jobId);
  }, []);
  const handleBackToHistory = useCallback(() => setSelectedJobId(null), []);

  const minionTargeting = useMemo(
    () => ({
      target: minion?.minion_id ?? "",
      targetType: CreateJobRequestTgtTypeEnum.Glob,
      defaultMaster: minion?.master ?? "",
    }),
    [minion?.master, minion?.minion_id]
  );

  const {
    pickerOpen,
    setPickerOpen,
    configureFunction,
    setConfigureFunction,
    targeting,
    setTargeting,
    openConfigureWithFunction,
  } = useJobModalFlowState(messageApi, minionTargeting);
  const [replayBaseline, setReplayBaseline] = useState<JobReplayBaseline | null>(null);

  useEffect(() => {
    setTargeting(minionTargeting);
  }, [minionTargeting, setTargeting]);

  const handleOpenCreateJob = useCallback(() => {
    setReplayBaseline(null);
    setTargeting(minionTargeting);
    setPickerOpen(true);
  }, [minionTargeting, setTargeting, setPickerOpen]);

  const handleReplayJob = useCallback(
    (row: JobReturnModel) => {
      if (!row.fun) {
        return;
      }
      setReplayBaseline({
        fun: row.fun,
        arg: row.fun_args ?? undefined,
        kwarg: row.fun_kwarg ?? undefined,
      });
      openConfigureWithFunction(row.fun, {
        target: row.minion_id ?? minionTargeting.target,
        targetType: CreateJobRequestTgtTypeEnum.Glob,
        defaultMaster: row.salt_master ?? minionTargeting.defaultMaster,
      });
    },
    [minionTargeting, openConfigureWithFunction]
  );

  const handleJobModalAfterConfigureClose = useCallback(() => {
    setReplayBaseline(null);
  }, []);

  const jobReturnsFilterSchema = useMemo(() => getMinionJobReturnsFilterSchema(t), [t]);

  useEffect(() => {
    jobReturnsFilterStore.updateFilterSchema(jobReturnsFilterSchema);
  }, [jobReturnsFilterSchema, jobReturnsFilterStore]);

  const handleJobReturnsFilterSearch = useCallback(() => {
    const minionId = minion?.minion_id;
    const masterId = minion?.master;
    if (!minionId || !masterId) return;

    jobStore.setMinionContext(minionId, masterId);
    jobStore.mongoDBQuery = jobReturnsFilterStore.searchMongoDBQuery;
    jobStore.pagination.pageIndex = 0;
    jobStore.loadJobReturns();
  }, [jobReturnsFilterStore, jobStore, minion?.master, minion?.minion_id]);

  const handleJobReturnsFilterReset = useCallback(() => {
    jobReturnsFilterStore.handleResetFilters();
    handleJobReturnsFilterSearch();
  }, [handleJobReturnsFilterSearch, jobReturnsFilterStore]);

  useEffect(() => {
    jobStore.reset();
    lastLoadedMinionIdRef.current = null;
  }, [jobStore, minion?.id]);

  useEffect(() => {
    const minionId = minion?.minion_id;
    const masterId = minion?.master;
    if (!minionId || !masterId) return;

    jobStore.setMinionContext(minionId, masterId);

    if (lastLoadedMinionIdRef.current === minionId) {
      return;
    }

    jobStore.mongoDBQuery = jobReturnsFilterStore.searchMongoDBQuery;
    jobStore.loadJobReturns();
    lastLoadedMinionIdRef.current = minionId;
  }, [jobReturnsFilterStore, jobStore, minion?.master, minion?.minion_id]);

  const jobReturnsFilterButton = (
    <FilterToggleButton
      isOpen={shownFilters}
      activeFiltersCount={jobReturnsFilterStore.activeFiltersCount}
      onToggle={toggleShownFilters}
    />
  );

  const jobReturnsFilter = shownFilters ? (
    <JobReturnsQueryBuilder
      filterStore={jobReturnsFilterStore}
      jobStore={jobStore}
      onSearchButtonClick={handleJobReturnsFilterSearch}
      onResetButtonClick={handleJobReturnsFilterReset}
      searchLoading={jobStore.isJobReturnsLoading}
    />
  ) : null;

  const handleRefreshJobReturns = useCallback(() => {
    jobStore.loadJobReturns();
  }, [jobStore]);

  const jobReturnsTabActions = (
    <AcceptedMastersActionButton
      type="primary"
      icon={<PlusOutlined />}
      messageApi={messageApi}
      navigate={navigate}
      checkHasAcceptedMasters={() => mastersStore.hasAcceptedMasters()}
      warningActionText={t("job-modal.warning-action.create-job")}
      onAction={handleOpenCreateJob}
    >
      {t("job-modal.create-job")}
    </AcceptedMastersActionButton>
  );

  return (
    <>
      {contextHolder}
      <MinionJobReturnsTabView
        jobReturnsConfig={{
          jobReturns: jobStore.jobReturns,
          jobStore,
          isLoading: jobStore.isJobReturnsLoading,
          loader: jobStore.jobReturnsLoad,
          pagination: jobStore.pagination,
          sorting: jobStore.sorting,
          total: jobStore.total,
          onLazyLoad: jobStore.handleLazyLoad,
          onRefresh: handleRefreshJobReturns,
          onReplayJob: handleReplayJob,
          onOpenJob: handleOpenJob,
        }}
        hideHistory={!!selectedJobId}
        jobReturnsTabActions={jobReturnsTabActions}
        filterButton={jobReturnsFilterButton}
        jobReturnsFilter={jobReturnsFilter}
      />

      {isActive && selectedJobId && (
        <Suspense fallback={<Spin />}>
          <JobDetails jobId={selectedJobId} onBack={handleBackToHistory} />
        </Suspense>
      )}

      <JobModalShell
        pickerOpen={pickerOpen}
        onPickerOpenChange={setPickerOpen}
        configureFunction={configureFunction}
        onConfigureFunctionChange={setConfigureFunction}
        targeting={targeting}
        onTargetingChange={setTargeting}
        repeatBaseline={replayBaseline}
        onAfterConfigureClose={handleJobModalAfterConfigureClose}
      />
    </>
  );
});
