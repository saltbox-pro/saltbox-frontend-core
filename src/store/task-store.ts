import {
  JobReturnModel,
  TaskCreateRequestSchema,
  TaskModel,
} from "@saltbox/saltbox-core-api-client";
import { createLoader, toBackendSorting } from "@saltbox/saltbox-frontend-common";
import { PaginationState, SortingState } from "@tanstack/react-table";
import { action, computed, makeObservable, observable, runInAction } from "mobx";

import {
  TaskJobReturnsStore,
  type TaskJobReturnsContext,
  type TaskJobReturnsErrorKey,
} from "saltbox-core/features/task/job-return";
import {
  ExecutionKind,
  ExecutionMinionStatus,
  type ExecutionMinionRow,
  type ExecutionModel,
} from "saltbox-core/shared/execution";
import { apiCoreStore } from "saltbox-core/store";

const PAGE_SIZE = 50;
const DEFAULT_SORTING: SortingState = [{ id: "start_last_dt", desc: true }];

export class TaskStore {
  @observable task: ExecutionModel | null;
  @observable kind: ExecutionKind;
  @observable minions: Array<ExecutionMinionRow>;
  @observable totalMinions: number;
  @observable isRunTaskLoading: boolean;
  @observable isStopTaskLoading: boolean;
  @observable isRestartFailedLoading: boolean;
  @observable minionsPagination: PaginationState;
  @observable minionsSorting: SortingState;
  @observable minionCategoryFilter: ExecutionMinionStatus | null;
  @observable loadingCounter: number;
  taskJobReturnsStore: TaskJobReturnsStore;

  readonly taskLoad = createLoader({
    run: (taskId: string) => this.retrieveExecution(taskId),
    onSuccess: (task, taskId) => {
      this.task = task;
      this.minionCategoryFilter = null;
      this.minionsPagination.pageIndex = 0;
      this.loadMinions(taskId);
    },
  });

  readonly taskMinionsLoad = createLoader({
    run: (taskId: string) => this.listExecutionMinions(taskId),
    onSuccess: (response) => {
      this.minions = response.data;
      this.totalMinions = response.total;
    },
  });

  constructor(kind: ExecutionKind) {
    this.task = null;
    this.kind = kind;
    this.minions = [];
    this.totalMinions = 0;
    this.isRunTaskLoading = false;
    this.isStopTaskLoading = false;
    this.isRestartFailedLoading = false;

    this.minionsPagination = { pageIndex: 0, pageSize: PAGE_SIZE };
    this.minionsSorting = [...DEFAULT_SORTING];
    this.minionCategoryFilter = null;
    this.loadingCounter = 0;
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
    return this.loadingCounter > 0 || this.taskLoad.isLoading;
  }

  @computed
  get isPolicy(): boolean {
    return this.kind === ExecutionKind.Policy;
  }

  @action
  private startLoading = () => {
    this.loadingCounter += 1;
  };

  @action
  private finishLoading = () => {
    this.loadingCounter = Math.max(0, this.loadingCounter - 1);
  };

  private async retrieveExecution(taskId: string): Promise<ExecutionModel> {
    if (this.kind === ExecutionKind.Policy) {
      const policy = await apiCoreStore.policiesApi?.policyRetrieve({ pid: taskId });
      if (!policy) {
        throw new Error("Policies API is not available");
      }
      return policy;
    }

    const task = await apiCoreStore.tasksApi?.taskRetrieve({ tid: taskId });
    if (!task) {
      throw new Error("Tasks API is not available");
    }
    return task;
  }

  private listExecutionMinions(taskId: string) {
    const body = {
      TaskMinionListBody: {
        limit: this.minionsPagination.pageSize,
        skip: this.minionsPagination.pageIndex * this.minionsPagination.pageSize,
        sort: toBackendSorting(this.minionsSorting),
        query:
          this.minionCategoryFilter != null ? { status: this.minionCategoryFilter } : undefined,
      },
    };

    if (this.kind === ExecutionKind.Policy) {
      return apiCoreStore.policiesApi?.policiesMinions({
        pid: taskId,
        ...body,
      });
    }

    return apiCoreStore.tasksApi?.tasksMinions({
      tid: taskId,
      ...body,
    });
  }

  @action
  reload = (taskId: string) => {
    this.loadTask(taskId);
  };

  loadTask = (taskId: string) => {
    this.taskLoad.run(taskId).catch(() => undefined);
  };

  loadMinions = (taskId: string) => {
    this.taskMinionsLoad.run(taskId).catch(() => undefined);
  };

  @action
  handleMinionsLazyLoad = (pagination: PaginationState, sorting: SortingState) => {
    this.minionsPagination.pageIndex = pagination.pageIndex;
    this.minionsPagination.pageSize = pagination.pageSize;
    this.minionsSorting = sorting;
    if (this.task?.id) {
      this.loadMinions(this.task.id);
    }
  };

  @action
  setMinionCategoryFilter = (status: ExecutionMinionStatus | null) => {
    this.minionCategoryFilter = status;
    this.minionsPagination.pageIndex = 0;
    if (this.task?.id) {
      this.loadMinions(this.task.id);
    }
  };

  @action
  handleRunTask = async () => {
    if (!this.task) {
      return Promise.reject(new Error("Task is not loaded"));
    }
    this.isRunTaskLoading = true;
    this.startLoading();

    const promise =
      this.kind === ExecutionKind.Policy
        ? apiCoreStore.policiesApi?.policyRun({ pid: this.task.id })
        : apiCoreStore.tasksApi?.taskRun({ tid: this.task.id });

    if (!promise) {
      this.finishLoading();
      this.isRunTaskLoading = false;
      return Promise.reject(new Error("Execution API is not available"));
    }

    try {
      const task = await promise;
      runInAction(() => {
        this.task = task;
      });
    } finally {
      runInAction(() => {
        this.finishLoading();
        this.isRunTaskLoading = false;
      });
    }
  };

  @action
  handleStopTask = async () => {
    if (!this.task) {
      return Promise.reject(new Error("Task is not loaded"));
    }
    this.isStopTaskLoading = true;
    this.startLoading();

    const promise =
      this.kind === ExecutionKind.Policy
        ? apiCoreStore.policiesApi?.policyStop({ pid: this.task.id })
        : apiCoreStore.tasksApi?.taskStop({ tid: this.task.id });

    if (!promise) {
      this.finishLoading();
      this.isStopTaskLoading = false;
      return Promise.reject(new Error("Execution API is not available"));
    }

    try {
      const task = await promise;
      runInAction(() => {
        this.task = task;
      });
    } finally {
      runInAction(() => {
        this.finishLoading();
        this.isStopTaskLoading = false;
      });
    }
  };

  updateTaskTtl = async (ttlTask: number | null) => {
    if (!this.task) {
      return Promise.reject(new Error("Task is not loaded"));
    }

    const promise =
      this.kind === ExecutionKind.Policy
        ? apiCoreStore.policiesApi?.policyUpdate({
            pid: this.task.id,
            PolicySafeUpdateSchema: { ttl_task: ttlTask },
          })
        : apiCoreStore.tasksApi?.taskUpdate({
            tid: this.task.id,
            TaskSafeUpdateSchema: { ttl_task: ttlTask },
          });

    if (!promise) {
      return Promise.reject(new Error("Execution API is not available"));
    }

    const task = await promise;
    runInAction(() => {
      this.task = task;
    });
  };

  @action
  handleRestartFailed = async () => {
    if (!this.task) {
      return Promise.reject(new Error("Task is not loaded"));
    }
    this.isRestartFailedLoading = true;
    this.startLoading();

    const promise =
      this.kind === ExecutionKind.Policy
        ? apiCoreStore.policiesApi?.policyRestartFailed({
            pid: this.task.id,
            RestartFailedBody: {},
          })
        : apiCoreStore.tasksApi?.restartFailed({
            tid: this.task.id,
            RestartFailedBody: {},
          });

    if (!promise) {
      this.finishLoading();
      this.isRestartFailedLoading = false;
      return Promise.reject(new Error("Execution API is not available"));
    }

    try {
      const task = await promise;
      runInAction(() => {
        this.task = task;
      });
    } finally {
      runInAction(() => {
        this.isRestartFailedLoading = false;
        this.finishLoading();
      });
    }
  };

  @action
  handleRestartFailedMinion = async (minionInnerId: string) => {
    if (!this.task) {
      return Promise.reject(new Error("Task is not loaded"));
    }
    this.isRestartFailedLoading = true;
    this.startLoading();

    const promise =
      this.kind === ExecutionKind.Policy
        ? apiCoreStore.policiesApi?.policyRestartFailed({
            pid: this.task.id,
            RestartFailedBody: { minions_by_ids: [minionInnerId] },
          })
        : apiCoreStore.tasksApi?.restartFailed({
            tid: this.task.id,
            RestartFailedBody: { minions_by_ids: [minionInnerId] },
          });

    if (!promise) {
      this.finishLoading();
      this.isRestartFailedLoading = false;
      return Promise.reject(new Error("Execution API is not available"));
    }

    try {
      const task = await promise;
      runInAction(() => {
        this.task = task;
        this.minions = this.minions.map((item) =>
          item.minion_inner_id === minionInnerId
            ? {
                ...item,
                status: ExecutionMinionStatus.Pending,
              }
            : item
        );
      });
    } finally {
      runInAction(() => {
        this.isRestartFailedLoading = false;
        this.finishLoading();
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
    if (!tasks?.length) {
      return;
    }

    const taskId = this.task?.id;
    const relevant = taskId ? tasks.filter((task) => task.id === taskId) : tasks;
    if (!relevant.length) {
      return;
    }

    let bestIndex = 0;
    for (let index = 1; index < relevant.length; index++) {
      const bestModified = new Date(relevant[bestIndex].modified).getTime();
      const taskModified = new Date(relevant[index].modified).getTime();
      if (taskModified >= bestModified) {
        bestIndex = index;
      }
    }
    const nextTask = relevant[bestIndex];

    const currentModified = this.task ? new Date(this.task.modified).getTime() : Number.NaN;
    const nextModified = new Date(nextTask.modified).getTime();

    if (this.task && !Number.isNaN(currentModified) && nextModified < currentModified) {
      return;
    }

    this.task = nextTask;
  };

  @action
  updateMinions = (minions: ExecutionMinionRow[]) => {
    const sortedMinions = minions.sort(
      (a, b) => new Date(a.modified).getTime() - new Date(b.modified).getTime()
    );
    const hasNewMinion = sortedMinions.some((minion) => {
      const minionIdentity = minion.minion_inner_id ?? minion.id ?? minion.minion_id;
      if (!minionIdentity) {
        return false;
      }
      return !this.minions.some((item) => {
        const itemIdentity = item.minion_inner_id ?? item.id ?? item.minion_id;
        return itemIdentity === minionIdentity;
      });
    });
    sortedMinions.map((minion) => this.updateMinion(minion));
    if (hasNewMinion && this.task?.id) {
      this.loadMinions(this.task.id);
    }
  };

  @action
  updateMinion = (minion: ExecutionMinionRow) => {
    this.minions = this.minions.map((item) =>
      item.minion_inner_id === minion.minion_inner_id ? minion : item
    );
    this.taskJobReturnsStore.syncDrawerMinionFromTaskMinion(minion);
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

  loadTaskJobReturns = async (taskId: string, taskMinionMongoId: string) => {
    const minion = this.taskJobReturnsDrawerMinion;
    if (!minion?.id || minion.id !== taskMinionMongoId) {
      this.setTaskJobReturnsLoadError("missing-context");
      return;
    }
    return await this.taskJobReturnsStore.load(taskId, taskMinionMongoId, minion);
  };

  mergeTaskJobReturnsFromSocket = (jobReturns: JobReturnModel[]) => {
    this.taskJobReturnsStore.mergeManyFromSocket(jobReturns);
  };
}
