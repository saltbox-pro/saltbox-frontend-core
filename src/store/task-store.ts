import {
  JobReturnModel,
  ResponseError,
  TaskCreateRequestSchema,
  TaskModel,
} from "@saltbox/saltbox-core-api-client";
import { createLoader, toBackendSorting } from "@saltbox/saltbox-frontend-common";
import { PaginationState, SortingState } from "@tanstack/react-table";
import { action, comparer, computed, makeObservable, observable, runInAction } from "mobx";

import {
  TaskJobReturnsStore,
  type TaskJobReturnsContext,
  type TaskJobReturnsErrorKey,
} from "saltbox-core/features/task/job-return";
import { getTaskPermissions } from "saltbox-core/features/task-permissions";
import {
  ExecutionKind,
  latestExecution,
  getPolicyMigration,
  isPolicyWriting,
  reservePolicyWrite,
  isPolicyExecution,
  ExecutionMinionStatus,
  type ExecutionMinionRow,
  type ExecutionModel,
} from "saltbox-core/shared/execution";
import { apiCoreStore } from "saltbox-core/store";

const PAGE_SIZE = 50;
const DEFAULT_SORTING: SortingState = [{ id: "start_last_dt", desc: true }];

export class TaskStore {
  @observable task: ExecutionModel | null;
  @observable minions: Array<ExecutionMinionRow>;
  @observable totalMinions: number;
  @observable isRunTaskLoading: boolean;
  @observable isStopTaskLoading: boolean;
  @observable isRestartFailedLoading: boolean;
  @observable isResolveDependenciesLoading: boolean;
  @observable minionsPagination: PaginationState;
  @observable minionsSorting: SortingState;
  @observable minionCategoryFilter: ExecutionMinionStatus | null;
  private pendingExecution: ExecutionModel | null = null;
  private readonly pendingMinions = new Map<string, ExecutionMinionRow>();
  private minionRefreshQueued = false;
  taskJobReturnsStore: TaskJobReturnsStore;

  private readonly executionLoad = createLoader({
    run: async () => {
      const previous = this.task;
      const drawer = this.taskJobReturnsContext;
      this.pendingExecution = null;
      const task = await this.retrieveExecution();
      return { task: previous ? latestExecution(previous, task) : task, drawer };
    },
    onSuccess: ({ task, drawer }) => {
      // При равном modified ответ заменяет старую карточку, затем применяем события за время GET.
      this.setExecution(
        this.pendingExecution ? latestExecution(task, this.pendingExecution) : task
      );
      this.pendingExecution = null;
      this.loadMinions();
      if (drawer && drawer === this.taskJobReturnsContext) {
        this.taskJobReturnsStore.reloadTaskJobReturns();
      }
    },
  });

  readonly taskLoad = this.createTaskLoadSource();

  private createTaskLoadSource() {
    const loader = this.executionLoad;
    const hasCard = () => this.task != null;
    return {
      get status() {
        return loader.status;
      },
      get error() {
        return loader.error;
      },
      get isLoading() {
        return loader.isLoading;
      },
      get isInitialLoad() {
        return loader.isInitialLoad || !hasCard();
      },
      bind: loader.bind,
      unbind: loader.unbind,
      retry: () => this.reload(),
      run: async () => {
        await loader.run();
        // Loader уже отсеял устаревшие ответы. Сохраняем ошибку для ErrorZone и повтора.
        if (loader.error?.status === 404) this.clearMissingExecution();
      },
    };
  }

  readonly taskMinionsLoad = createLoader({
    run: (_reconcile: boolean) => {
      const previous = new Map<string, ExecutionMinionRow>();
      // События видимых клиентов уже учтены в снимке, в том числе при повторе запроса.
      for (const row of this.minions) {
        previous.set(row.id, row);
        this.pendingMinions.delete(row.id);
      }
      return this.listExecutionMinions()?.then((response) => ({ response, previous }));
    },
    onSuccess: ({ response, previous }, reconcile) => {
      const rows: ExecutionMinionRow[] = [];
      const excluded: ExecutionMinionRow[] = [];
      for (const row of response.data) {
        // При равном modified сначала обновляем строку из списка, затем применяем ожидающие события.
        const before = previous.get(row.id);
        const listed = before ? latestExecution(before, row) : row;
        const event = this.pendingMinions.get(row.id);
        const latest = event ? latestExecution(listed, event) : listed;
        if (this.minionCategoryFilter && latest.status !== this.minionCategoryFilter) {
          excluded.push(latest);
        } else {
          rows.push(latest);
        }
      }
      this.minions = rows;
      this.totalMinions = Math.max(0, response.total - excluded.length);
      // Клиент за пределами страницы может впервые попасть в следующий ответ.
      if (!this.minionRefreshQueued) this.pendingMinions.clear();
      for (const row of excluded) this.pendingMinions.set(row.id, row);
      // Дозаполняем страницу один раз, даже если REST всё ещё отстаёт от событий.
      if (this.minionRefreshQueued || (reconcile && excluded.length)) {
        this.loadMinions(false);
      }
    },
  });

  constructor(
    readonly kind: ExecutionKind,
    private readonly executionId: string,
    private readonly confirmScope: () => Promise<boolean>
  ) {
    this.task = null;
    this.minions = [];
    this.totalMinions = 0;
    this.isRunTaskLoading = false;
    this.isStopTaskLoading = false;
    this.isRestartFailedLoading = false;
    this.isResolveDependenciesLoading = false;

    this.minionsPagination = { pageIndex: 0, pageSize: PAGE_SIZE };
    this.minionsSorting = [...DEFAULT_SORTING];
    this.minionCategoryFilter = null;

    this.taskJobReturnsStore = new TaskJobReturnsStore(
      () => this.task?.id ?? null,
      () => this.kind
    );
    makeObservable(this);
  }

  @computed
  get isMinionsLoading(): boolean {
    return this.taskMinionsLoad.isLoading;
  }

  @computed
  get taskJobReturnsHasData(): boolean {
    return this.taskJobReturnsStore.taskJobReturnsHasData;
  }

  get taskJobReturnsContext(): TaskJobReturnsContext | null {
    return this.taskJobReturnsStore.taskJobReturnsContext;
  }

  get taskJobReturns(): JobReturnModel[] {
    return this.taskJobReturnsStore.taskJobReturns;
  }

  get taskJobReturnsLoading(): boolean {
    return this.taskJobReturnsStore.taskJobReturnsLoading;
  }

  get taskJobReturnsError(): TaskJobReturnsErrorKey {
    return this.taskJobReturnsStore.taskJobReturnsError;
  }

  get taskJobReturnsFetched(): boolean {
    return this.taskJobReturnsStore.taskJobReturnsFetched;
  }

  get taskJobReturnsDrawerMinion(): ExecutionMinionRow | null {
    return this.taskJobReturnsStore.drawerMinion;
  }

  @computed
  get failedMinionsCount() {
    return (
      this.minions?.filter((minion) => minion.status === ExecutionMinionStatus.Failed).length ?? 0
    );
  }

  @computed
  get isTaskLoading() {
    return (
      this.isRunTaskLoading ||
      this.isRestartFailedLoading ||
      this.isStopTaskLoading ||
      this.isResolveDependenciesLoading ||
      this.taskLoad.isLoading
    );
  }

  @computed
  get isPolicy(): boolean {
    return this.kind === ExecutionKind.Policy;
  }

  @observable private scope: "removed" | "unchanged" | "loading" | "unknown" = "unchanged";
  private scopeRequest = 0;

  private setExecution(next: ExecutionModel | null) {
    const previous = this.task?.status?.data;
    this.task = next;
    if (!this.isPolicy) return;
    const data = next?.status?.data;
    if (data?.reason !== "dependencies_resolved" || data.target_query_removed === true) {
      this.scopeRequest++;
      this.scope = data?.target_query_removed === true ? "removed" : "unchanged";
      return;
    }
    if (previous?.reason === "dependencies_resolved") return;
    const before = getPolicyMigration(previous);
    if (before) {
      this.scope = before.filterRemoved ? "removed" : "unchanged";
      return;
    }
    this.scope = "loading";
    this.restoreScope(++this.scopeRequest);
  }

  private async restoreScope(request: number) {
    let removed: boolean | undefined;
    try {
      const history = await apiCoreStore.policiesApi.policiesStatuses({
        pid: this.executionId,
        TaskStatusListBody: {
          query: { "data.reason": "incompatible_dependencies" },
          sort: { created: -1, _id: -1 },
          limit: 1,
        },
      });
      const conflict = getPolicyMigration(history.data[0]?.data);
      if (conflict?.blocked) removed = conflict.filterRemoved;
    } catch {}
    runInAction(() => {
      if (request === this.scopeRequest)
        this.scope = removed === undefined ? "unknown" : removed ? "removed" : "unchanged";
    });
  }

  @computed
  get scopeUnknown() {
    return this.scope === "unknown";
  }

  @computed
  get migration() {
    if (this.scope === "removed" && this.task?.status?.data?.reason === "dependencies_resolved")
      return getPolicyMigration({ target_query_removed: true });
    return this.isPolicy ? getPolicyMigration(this.task?.status?.data) : null;
  }

  @computed
  private get permissions() {
    const permissions = getTaskPermissions({
      taskStatus: this.task?.status?.type,
      failedCount: this.task?.minions_count?.failed,
    });
    return this.migration?.blocked || this.scope === "loading"
      ? { ...permissions, canRun: false, canRestartFailed: false }
      : permissions;
  }

  @computed
  get canRun() {
    return !this.isTaskLoading && this.permissions.canRun;
  }

  @computed
  get canStop() {
    return !this.isTaskLoading && this.permissions.canStop;
  }

  @computed
  get canRestartFailed() {
    return !this.isTaskLoading && this.permissions.canRestartFailed;
  }

  @computed
  get canResolveDependencies() {
    return !this.isTaskLoading && !!this.migration?.blocked && !isPolicyWriting(this.executionId);
  }

  @computed
  get migratedDependency() {
    const task = this.task;
    if (!isPolicyExecution(task) || !task.parent_id || !task.condition) return null;
    return { parentId: task.parent_id, condition: task.condition };
  }

  private async retrieveExecution(): Promise<ExecutionModel> {
    if (this.isPolicy) {
      const policy = await apiCoreStore.policiesApi?.policyRetrieve({ pid: this.executionId });
      if (!policy) {
        throw new Error("Policies API is not available");
      }
      return policy;
    }

    const task = await apiCoreStore.tasksApi?.taskRetrieve({ tid: this.executionId });
    if (!task) {
      throw new Error("Tasks API is not available");
    }
    return task;
  }

  private listExecutionMinions() {
    const body = {
      TaskMinionListBody: {
        limit: this.minionsPagination.pageSize,
        skip: this.minionsPagination.pageIndex * this.minionsPagination.pageSize,
        sort: toBackendSorting(this.minionsSorting),
        query:
          this.minionCategoryFilter != null ? { status: this.minionCategoryFilter } : undefined,
      },
    };

    if (this.isPolicy) {
      return apiCoreStore.policiesApi?.policiesMinions({
        pid: this.executionId,
        ...body,
      });
    }

    return apiCoreStore.tasksApi?.tasksMinions({
      tid: this.executionId,
      ...body,
    });
  }

  reload = () => {
    this.taskLoad.run().catch(() => undefined);
  };

  loadMinions = (reconcile = true) => {
    this.minionRefreshQueued = false;
    this.taskMinionsLoad
      .run(reconcile)
      .then(() => {
        if (this.minionRefreshQueued && this.taskMinionsLoad.status === "error") {
          this.loadMinions(false);
        }
      })
      .catch(() => undefined);
  };

  @action
  handleMinionsLazyLoad = (pagination: PaginationState, sorting: SortingState) => {
    this.minionsPagination.pageIndex = pagination.pageIndex;
    this.minionsPagination.pageSize = pagination.pageSize;
    this.minionsSorting = sorting;
    if (this.task?.id) {
      this.loadMinions();
    }
  };

  @action
  setMinionCategoryFilter = (status: ExecutionMinionStatus | null) => {
    this.minionCategoryFilter = status;
    this.minionsPagination.pageIndex = 0;
    if (this.task?.id) {
      this.loadMinions();
    }
  };

  @action
  private clearMissingExecution() {
    this.taskMinionsLoad.resetInitial();
    this.pendingExecution = null;
    this.minionRefreshQueued = false;
    this.setExecution(null);
    this.minions = [];
    this.totalMinions = 0;
    this.pendingMinions.clear();
    this.resetTaskJobReturns();
  }

  private async applyMutation(request: Promise<ExecutionModel> | undefined) {
    if (!request) throw new Error("Execution API is not available");
    try {
      this.updateTasks([await request]);
    } catch (error) {
      const status = error instanceof ResponseError ? error.response.status : undefined;
      if (status === 404) {
        this.executionLoad.resetInitial();
        this.clearMissingExecution();
      }
      if (status === undefined || status === 404 || status === 409 || status >= 500) {
        this.reload();
      }
      throw error;
    }
  }

  @action
  handleRunTask = async () => {
    if (!this.canRun) return;
    this.isRunTaskLoading = true;
    try {
      if ((this.scopeUnknown || this.migration?.filterRemoved) && !(await this.confirmScope()))
        return;
      if (!this.permissions.canRun) return;
      await this.applyMutation(
        this.isPolicy
          ? apiCoreStore.policiesApi?.policyRun({ pid: this.executionId })
          : apiCoreStore.tasksApi?.taskRun({ tid: this.executionId })
      );
    } finally {
      runInAction(() => {
        this.isRunTaskLoading = false;
      });
    }
  };

  @action
  handleStopTask = async () => {
    if (!this.canStop) return;
    this.isStopTaskLoading = true;
    try {
      await this.applyMutation(
        this.isPolicy
          ? apiCoreStore.policiesApi?.policyStop({ pid: this.executionId })
          : apiCoreStore.tasksApi?.taskStop({ tid: this.executionId })
      );
    } finally {
      runInAction(() => {
        this.isStopTaskLoading = false;
      });
    }
  };

  updateTaskTtl = async (ttlTask: number | null) => {
    if (!this.task) throw new Error("Task is not loaded");
    await this.applyMutation(
      this.isPolicy
        ? apiCoreStore.policiesApi?.policyUpdate({
            pid: this.executionId,
            PolicySafeUpdateSchema: { ttl_task: ttlTask },
          })
        : apiCoreStore.tasksApi?.taskUpdate({
            tid: this.executionId,
            TaskSafeUpdateSchema: { ttl_task: ttlTask },
          })
    );
  };

  handleRestartFailed = () => this.restartFailed({});

  handleRestartFailedMinion = async (minionInnerId: string) => {
    if (!minionInnerId?.trim()) throw new Error("Missing minion ID");
    await this.restartFailed({ minions_by_ids: [minionInnerId] });
  };

  @action
  private restartFailed = async (body: { minions_by_ids?: string[] }) => {
    if (!this.canRestartFailed) return;
    this.isRestartFailedLoading = true;
    try {
      if ((this.scopeUnknown || this.migration?.filterRemoved) && !(await this.confirmScope()))
        return;
      if (!this.permissions.canRestartFailed) return;
      await this.applyMutation(
        this.isPolicy
          ? apiCoreStore.policiesApi?.policyRestartFailed({
              pid: this.executionId,
              RestartFailedBody: body,
            })
          : apiCoreStore.tasksApi?.restartFailed({ tid: this.executionId, RestartFailedBody: body })
      );
      this.loadMinions();
    } finally {
      runInAction(() => {
        this.isRestartFailedLoading = false;
      });
    }
  };

  @action
  resolveDependencies = async (keepParent: boolean) => {
    if (!this.canResolveDependencies) return;
    const dependency = this.migratedDependency;
    if (keepParent && !dependency) throw new Error("Missing migrated dependency");
    // Сервер снимает блокировку только при явной паре, даже если она совпадает с перенесённой.
    const body =
      keepParent && dependency
        ? { parent_id: dependency.parentId, condition: dependency.condition }
        : { parent_id: null, condition: null };
    const release = reservePolicyWrite(this.executionId);
    if (!release) return;
    this.isResolveDependenciesLoading = true;
    try {
      await this.applyMutation(
        apiCoreStore.policiesApi?.policyUpdate({
          pid: this.executionId,
          PolicySafeUpdateSchema: body,
        })
      );
    } catch (error) {
      // Родитель мог исчезнуть или попасть в потомки, пока карточка была открыта.
      if (error instanceof ResponseError && error.response.status === 422) this.reload();
      throw error;
    } finally {
      runInAction(() => {
        release();
        this.isResolveDependenciesLoading = false;
      });
    }
  };

  createTask = (form: TaskCreateRequestSchema): Promise<TaskModel> => {
    const request = apiCoreStore.tasksApi?.taskCreate({
      TaskCreateRequestSchema: form,
    });

    return request ?? Promise.reject(new Error("Tasks API is not available"));
  };

  @action
  updateTasks = (tasks: ExecutionModel[]) => {
    if (this.taskLoad.error?.status === 404) return;
    for (const task of tasks) {
      if (task.id !== this.executionId) continue;
      if (this.taskLoad.isLoading) {
        this.pendingExecution = this.pendingExecution
          ? latestExecution(this.pendingExecution, task)
          : task;
        if (!this.task) continue;
      }
      this.setExecution(this.task ? latestExecution(this.task, task) : task);
    }
  };

  @action
  updateMinions = (minions: ExecutionMinionRow[]) => {
    if (!minions.length || this.taskLoad.error?.status === 404) return;
    const rows = new Map(this.minions.map((row) => [row.id, row]));
    let refresh = false;
    let rowsChanged = false;
    for (const minion of minions) {
      const visible = rows.get(minion.id);
      const pending = this.pendingMinions.get(minion.id);
      const current = visible ?? pending;
      const latest = current ? latestExecution(current, minion) : minion;
      if (latest === current) continue;
      this.taskJobReturnsStore.syncDrawerMinionFromTaskMinion(latest);
      if (!visible) {
        this.pendingMinions.set(minion.id, latest);
        refresh = true;
        continue;
      }
      const excluded = this.minionCategoryFilter && latest.status !== this.minionCategoryFilter;
      if (excluded || this.taskMinionsLoad.isLoading) {
        // Сохраняем только поля событий, чтобы не перекрыть свежие данные списка старой строкой.
        this.pendingMinions.set(minion.id, pending ? latestExecution(pending, minion) : minion);
      }
      if (visible.modified === latest.modified && comparer.shallow(visible, latest)) continue;
      rowsChanged = true;
      if (excluded) {
        rows.delete(latest.id);
        this.totalMinions = Math.max(0, this.totalMinions - 1);
        refresh = true;
      } else {
        rows.set(latest.id, latest);
      }
    }
    if (rowsChanged) this.minions = Array.from(rows.values());
    if (!refresh || !this.task || this.taskLoad.isLoading) return;
    if (this.taskMinionsLoad.isLoading) this.minionRefreshQueued = true;
    else this.loadMinions();
  };

  resetTaskJobReturns = () => this.taskJobReturnsStore.reset();

  setTaskJobReturnsContext = (minion: ExecutionMinionRow | null) =>
    this.taskJobReturnsStore.setContext(minion);

  setTaskJobReturnsLoadError = (key: TaskJobReturnsErrorKey) =>
    this.taskJobReturnsStore.setLoadError(key);

  applyTaskJobReturnsDrawerMinionFromTableRow = (
    row: ExecutionMinionRow | null,
    openedMongoId: string | null | undefined
  ) => {
    this.taskJobReturnsStore.applyDrawerMinionFromTableRow(row, openedMongoId);
  };

  loadTaskJobReturns = async (taskMinionMongoId: string) => {
    const minion = this.taskJobReturnsDrawerMinion;
    if (!minion?.id || minion.id !== taskMinionMongoId) {
      this.setTaskJobReturnsLoadError("missing-context");
      return;
    }
    return await this.taskJobReturnsStore.load(this.executionId, taskMinionMongoId, minion);
  };

  mergeTaskJobReturnsFromSocket = (jobReturns: JobReturnModel[]) => {
    this.taskJobReturnsStore.mergeManyFromSocket(jobReturns);
  };
}
