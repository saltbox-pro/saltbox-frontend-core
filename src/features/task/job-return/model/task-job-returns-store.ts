import type { JobReturnModel } from "@saltbox/saltbox-core-api-client";
import { createLoader } from "@saltbox/saltbox-frontend-common";
import { action, computed, makeObservable, observable } from "mobx";

import { ExecutionKind, type ExecutionMinionRow } from "saltbox-core/shared/execution";
import { apiCoreStore } from "saltbox-core/store";

import { sortJobReturnsChronologically } from "../utils/chronological-job-return-sort";
import { mergeJobReturn, reconcileJobReturns } from "../utils/merge-job-returns";

export type TaskJobReturnsContext = {
  taskMinionMongoId: string;
  minion_id: string;
  master: string;
};

export type TaskJobReturnsErrorKey = null | "missing-context";

export class TaskJobReturnsStore {
  @observable taskJobReturnsContext: TaskJobReturnsContext | null = null;
  @observable drawerMinion: ExecutionMinionRow | null = null;
  @observable taskJobReturns: JobReturnModel[] = [];
  @observable taskJobReturnsError: TaskJobReturnsErrorKey = null;
  @observable taskJobReturnsFetched: boolean = false;

  readonly taskJobReturnsLoad = createLoader({
    run: (taskId: string, taskMinionMongoId: string, signal: AbortSignal) =>
      this.loadJobReturns(taskId, taskMinionMongoId, signal),
    onSuccess: ({ list, previous }) => {
      this.replace(list, previous);
      if (this.queuedReturnsReload) {
        this.queuedReturnsReload = false;
        this.reloadTaskJobReturns();
      }
    },
  });

  private abortController: AbortController | null = null;
  private readonly pendingReturns = new Map<string, JobReturnModel>();
  private inFlightReturnsReload: Promise<void> | null = null;
  private queuedReturnsReload: boolean = false;

  constructor(
    private readonly getTaskId: () => string | null,
    private readonly getKind: () => ExecutionKind
  ) {
    makeObservable(this);
  }

  @computed
  get taskJobReturnsLoading(): boolean {
    return this.taskJobReturnsLoad.isLoading;
  }

  @computed
  get taskJobReturnsHasData(): boolean {
    return this.taskJobReturnsFetched && this.taskJobReturnsError == null;
  }

  @action
  reset = () => {
    this.abortController?.abort();
    this.abortController = null;
    this.taskJobReturnsLoad.resetInitial();
    this.inFlightReturnsReload = null;
    this.pendingReturns.clear();
    this.queuedReturnsReload = false;
    this.taskJobReturnsContext = null;
    this.drawerMinion = null;
    this.taskJobReturns = [];
    this.taskJobReturnsError = null;
    this.taskJobReturnsFetched = false;
  };

  @action
  setContext = (minion: ExecutionMinionRow | null) => {
    this.reset();
    if (!minion?.id) return;

    this.abortController = new AbortController();
    this.taskJobReturnsContext = {
      taskMinionMongoId: minion.id,
      minion_id: minion.minion_id,
      master: minion.master,
    };
    this.drawerMinion = minion;
  };

  @action
  setLoadError = (key: TaskJobReturnsErrorKey) => {
    this.reset();
    this.taskJobReturnsError = key;
  };

  @action
  private replace = (list: JobReturnModel[], previous: JobReturnModel[]) => {
    this.taskJobReturns = reconcileJobReturns(list, previous, this.pendingReturns);
    this.pendingReturns.clear();
    this.taskJobReturnsFetched = true;
    this.taskJobReturnsError = null;
  };

  reloadTaskJobReturns = async (): Promise<void> => {
    const taskId = this.getTaskId();
    const ctx = this.taskJobReturnsContext;
    const signal = this.abortController?.signal;
    if (!taskId || !ctx || !signal) return;

    if (this.taskJobReturnsLoading) {
      this.queuedReturnsReload = true;
      return;
    }

    if (this.inFlightReturnsReload) {
      this.queuedReturnsReload = true;
      await this.inFlightReturnsReload;
      if (!signal.aborted && this.queuedReturnsReload) {
        this.queuedReturnsReload = false;
        return await this.reloadTaskJobReturns();
      }
      return;
    }

    // Тихая догрузка по сокету: ошибку показывать нечем, данные на экране остаются прежними.
    const promise = (async () => {
      try {
        const result = await this.loadJobReturns(taskId, ctx.taskMinionMongoId, signal);
        if (!result || signal.aborted || this.getTaskId() !== taskId) return;

        this.replace(result.list, result.previous);
      } catch (err) {
        if (!signal.aborted) console.error("reloadTaskJobReturns:", err);
      } finally {
        if (!signal.aborted) this.inFlightReturnsReload = null;
      }
    })();

    this.inFlightReturnsReload = promise;
    return await promise;
  };

  load = async (taskId: string, taskMinionMongoId: string, minion: ExecutionMinionRow) => {
    if (
      this.taskJobReturnsContext?.taskMinionMongoId === taskMinionMongoId &&
      (this.taskJobReturnsLoading || this.taskJobReturnsFetched)
    ) {
      return;
    }

    this.setContext(minion);
    if (!this.abortController) return;
    await this.taskJobReturnsLoad.run(taskId, taskMinionMongoId, this.abortController.signal);
  };

  @action
  mergeManyFromSocket = (incoming: JobReturnModel[]) => {
    const ctx = this.taskJobReturnsContext;
    const currentTaskId = this.getTaskId();
    if (!ctx || !currentTaskId || incoming.length === 0) return;

    const allowedTypes =
      this.getKind() === ExecutionKind.Policy
        ? ["policy", "policy_system"]
        : ["task", "task_system"];
    const byId = new Map(this.taskJobReturns.map((item) => [item.id, item]));
    let changed = false;
    let needsData = false;

    for (const jobReturn of incoming) {
      const src = jobReturn.source;
      if (!src?.type || !allowedTypes.includes(src.type) || src.id !== currentTaskId) continue;
      if (jobReturn.minion_id !== ctx.minion_id || jobReturn.salt_master !== ctx.master) continue;

      const prev = byId.get(jobReturn.id);
      const next = mergeJobReturn(prev, jobReturn);
      if (next === prev) continue;

      byId.set(next.id, next);
      if (this.taskJobReturnsLoading || this.inFlightReturnsReload) {
        const pending = this.pendingReturns.get(next.id);
        this.pendingReturns.set(next.id, mergeJobReturn(pending, jobReturn));
      }
      if (prev && prev.status !== next.status && jobReturn.data == null) needsData = true;
      changed = true;
    }

    if (!changed) return;
    this.taskJobReturns = sortJobReturnsChronologically([...byId.values()]);
    if (needsData) this.reloadTaskJobReturns();
  };

  @action
  private loadJobReturns = (taskId: string, minionMongoId: string, signal: AbortSignal) => {
    const previous = this.taskJobReturns;
    this.pendingReturns.clear();
    const request =
      this.getKind() === ExecutionKind.Policy
        ? apiCoreStore.policiesApi?.policyJobsReturns(
            { pid: taskId, policy_minion_mongo_id: minionMongoId },
            { signal }
          )
        : apiCoreStore.tasksApi?.taskJobsReturns(
            { tid: taskId, task_minion_mongo_id: minionMongoId },
            { signal }
          );
    return request?.then((list) => ({ list, previous }));
  };

  @action
  applyJobReturnTtl = (jobReturnId: string, ttl: number | null) => {
    this.taskJobReturns = this.taskJobReturns.map((jobReturn) =>
      jobReturn.id === jobReturnId ? { ...jobReturn, ttl } : jobReturn
    );
  };

  @action
  applyDrawerMinionFromTableRow = (
    row: ExecutionMinionRow | null,
    openedMongoId: string | null | undefined
  ) => {
    const id = openedMongoId?.trim();
    if (!id || !row?.id || row.id !== id) return;
    const ctx = this.taskJobReturnsContext;
    if (ctx && ctx.taskMinionMongoId !== row.id) return;
    this.drawerMinion = row;
  };

  @action
  syncDrawerMinionFromTaskMinion = (minion: ExecutionMinionRow) => {
    const ctx = this.taskJobReturnsContext;
    if (!ctx?.taskMinionMongoId || !minion?.id) return;
    if (minion.id !== ctx.taskMinionMongoId) return;
    this.drawerMinion = minion;
  };
}
