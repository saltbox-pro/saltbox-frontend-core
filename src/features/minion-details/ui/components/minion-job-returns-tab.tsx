import {
  ExportOutlined,
  MinusSquareOutlined,
  PlusOutlined,
  PlusSquareOutlined,
  ReloadOutlined,
} from "@ant-design/icons";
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
import { Button, Flex, message, Spin } from "antd";
import { autorun, toJS } from "mobx";
import { observer } from "mobx-react-lite";
import {
  createContext,
  useContext,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router";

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

const ExpandedReturns = createContext<ReadonlySet<string>>(new Set());

interface ReturnHistoryState {
  minionId: string;
  pagination: PaginationState;
  sorting: SortingState;
  expandedIds: string[];
  shownFilters: boolean;
  filters: Pick<JobFilterStore, "currentFilters" | "searchFilters" | "inputMode" | "freeTextQuery">;
}

function ReturnExpander({
  row,
  onToggle,
}: {
  row: Row<JobReturnModel>;
  onToggle: (id: string) => void;
}) {
  const { t } = useTranslation();
  const expanded = useContext(ExpandedReturns).has(row.id);

  useEffect(() => {
    if (row.getIsExpanded() !== expanded) row.toggleExpanded(expanded);
  }, [expanded, row]);

  return (
    <Button
      className="fast-table-expander-button"
      type="link"
      size="small"
      icon={expanded ? <MinusSquareOutlined /> : <PlusSquareOutlined />}
      aria-expanded={expanded}
      aria-label={t(expanded ? "minions.hide-return" : "minions.show-return")}
      onClick={() => onToggle(row.id)}
    />
  );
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
  onToggleReturn: (id: string) => void;
  onOpenJob: (jobId: JobReturnModel["job_id"]) => void;
}

interface MinionJobReturnsTableProps extends JobReturnsConfig {
  tableId: string;
}

interface MinionJobReturnsTabViewProps {
  jobReturnsConfig: JobReturnsConfig;
  isFullView?: boolean;
  hideHistory: boolean;
  jobReturnsTabActions: React.ReactElement;
  drawerFilterButton?: React.ReactNode;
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
  onToggleReturn,
  tableId,
}: MinionJobReturnsTableProps) => {
  const { t } = useTranslation();
  const { t: tCommon } = useTranslation("common");

  const columns = useMemo<ColumnDef<JobReturnModel>[]>(
    () => [
      {
        ...createExpanderColumn<JobReturnModel>(),
        cell: ({ row }) => <ReturnExpander row={row} onToggle={onToggleReturn} />,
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
    [onOpenJob, onReplayJob, onToggleReturn, t, tCommon]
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
        onRowClick={(jobReturn) => onToggleReturn(jobReturn.id)}
        useVirtualScroll={false}
        renderSubComponent={renderJobResult}
        getRowCanExpand={() => true}
      />
    </div>
  );
};

function MinionJobReturnsTabView({
  jobReturnsConfig,
  isFullView = false,
  hideHistory,
  jobReturnsTabActions,
  drawerFilterButton,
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
            {drawerFilterButton}
            <FastTable.Toolbar />
          </div>
        </div>
        <MinionJobReturnsTable
          {...jobReturnsConfig}
          tableId={isFullView ? "core-minion-job-returns" : "core-minion-job-returns-drawer"}
        />
      </FastTable.Provider>
    </Flex>
  );
}

export const MinionJobReturnsTab = observer(function MinionJobReturnsTab({
  minion,
  isFullView = false,
  isInDrawer,
  isActive,
  historyKey,
  filtersExtraContainer,
}: {
  minion: MinionDetailSchema;
  isFullView?: boolean;
  isInDrawer: boolean;
  isActive: boolean;
  historyKey?: string;
  filtersExtraContainer: HTMLElement | null;
}) {
  const { t } = useTranslation();
  const [messageApi, contextHolder] = message.useMessage();
  const navigate = useNavigate();
  const { state } = useLocation();
  const [restored] = useState<ReturnHistoryState | undefined>(() => {
    const saved = window.history.state?.minionReturnHistory ?? state?.minionReturnHistory;
    return !isInDrawer && saved?.minionId === minion.id ? saved : undefined;
  });
  const { isOpen: shownFilters, toggle: toggleShownFilters } = useFiltersToggle(
    restored?.shownFilters
  );
  const [expandedIds, setExpandedIds] = useState(() => new Set<string>(restored?.expandedIds));
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const jobStore = useMemo(() => new JobStore(minionJobReturnsSorting), []);
  const lastLoadedMinionIdRef = useRef<string | null>(null);

  const jobReturnsFilterStore = useMemo(() => {
    const store = new JobFilterStore([], `jobReturnsFilter:${minion.id}`);
    if (restored) Object.assign(store, restored.filters);
    return store;
  }, [minion.id, restored]);

  const handleToggleReturn = useCallback((id: string) => {
    setExpandedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const saveHistory = useCallback(() => {
    const historyState: ReturnHistoryState = {
      minionId: minion.id,
      pagination: { ...jobStore.pagination },
      sorting: jobStore.sorting.map((sort) => ({ ...sort })),
      expandedIds: [...expandedIds],
      shownFilters,
      filters: {
        currentFilters: toJS(jobReturnsFilterStore.currentFilters),
        searchFilters: toJS(jobReturnsFilterStore.searchFilters),
        inputMode: jobReturnsFilterStore.inputMode,
        freeTextQuery: jobReturnsFilterStore.freeTextQuery,
      },
    };
    window.history.replaceState({ ...window.history.state, minionReturnHistory: historyState }, "");
  }, [expandedIds, jobReturnsFilterStore, jobStore, minion.id, shownFilters]);

  const handleOpenJob = useCallback(
    (jobId: JobReturnModel["job_id"]) => {
      if (!jobId) return;
      if (isInDrawer) {
        setSelectedJobId(jobId);
        return;
      }
      saveHistory();
      navigate(`/core/jobs/${jobId}`);
    },
    [isInDrawer, navigate, saveHistory]
  );
  const handleBackToHistory = useCallback(() => setSelectedJobId(null), []);

  const minionTargeting = useMemo(
    () => ({
      target: minion.minion_id ?? "",
      targetType: CreateJobRequestTgtTypeEnum.Glob,
      defaultMaster: minion.master ?? "",
    }),
    [minion.master, minion.minion_id]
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
    const minionId = minion.minion_id;
    const masterId = minion.master;
    if (!minionId || !masterId) return;

    jobStore.setMinionContext(minionId, masterId);
    jobStore.mongoDBQuery = jobReturnsFilterStore.searchMongoDBQuery;
    jobStore.pagination.pageIndex = 0;
    jobStore.loadJobReturns();
  }, [jobReturnsFilterStore, jobStore, minion.master, minion.minion_id]);

  const handleJobReturnsFilterReset = useCallback(() => {
    jobReturnsFilterStore.handleResetFilters();
    handleJobReturnsFilterSearch();
  }, [handleJobReturnsFilterSearch, jobReturnsFilterStore]);

  useEffect(() => {
    jobStore.reset();
    if (restored) {
      jobStore.pagination = { ...restored.pagination };
      jobStore.sorting = restored.sorting;
    }
    lastLoadedMinionIdRef.current = null;
  }, [jobStore, minion.id, restored]);

  useEffect(() => {
    const minionId = minion.minion_id;
    const masterId = minion.master;
    if (!minionId || !masterId) return;

    jobStore.setMinionContext(minionId, masterId);

    if (lastLoadedMinionIdRef.current === minionId) {
      return;
    }

    jobStore.mongoDBQuery = jobReturnsFilterStore.searchMongoDBQuery;
    jobStore.loadJobReturns();
    lastLoadedMinionIdRef.current = minionId;
  }, [jobReturnsFilterStore, jobStore, minion.master, minion.minion_id]);

  useEffect(() => {
    if (!historyKey || !isActive) return;
    return autorun(() => {
      if ((window.history.state?.key ?? "default") === historyKey) {
        saveHistory();
      }
    });
  }, [historyKey, isActive, saveHistory]);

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
      {!selectedJobId &&
        filtersExtraContainer &&
        createPortal(jobReturnsFilterButton, filtersExtraContainer)}

      <ExpandedReturns.Provider value={expandedIds}>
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
            onToggleReturn: handleToggleReturn,
          }}
          isFullView={isFullView}
          hideHistory={!!selectedJobId}
          jobReturnsTabActions={jobReturnsTabActions}
          drawerFilterButton={isInDrawer && !selectedJobId ? jobReturnsFilterButton : undefined}
          jobReturnsFilter={jobReturnsFilter}
        />
      </ExpandedReturns.Provider>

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
