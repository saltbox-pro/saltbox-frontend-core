import {
  createLoader,
  isMongoQueryEmpty,
  toBackendSorting,
} from "@saltbox/saltbox-frontend-common";
import type { PaginationState, SortingState } from "@tanstack/react-table";
import { action, makeObservable, observable } from "mobx";

import {
  ExecutionKind,
  type ExecutionListItem,
  latestExecution,
} from "saltbox-core/shared/execution";
import { apiCoreStore } from "saltbox-core/store";

export class TasksStore {
  @observable.ref tasks: ExecutionListItem[] = [];
  @observable mongoDBQuery: object | undefined;
  @observable total = 0;
  @observable pagination: PaginationState = { pageIndex: 0, pageSize: 50 };
  @observable sorting: SortingState = [{ id: "created", desc: true }];
  private readonly pendingUpdates = new Map<string, ExecutionListItem>();

  readonly tasksLoad = createLoader({
    run: () => {
      this.pendingUpdates.clear();
      const body = {
        query: {
          ...this.mongoDBQuery,
          ...(this.collectionSlug ? { "target_collection.slug": this.collectionSlug } : {}),
        },
        limit: this.pagination.pageSize,
        skip: this.pagination.pageIndex * this.pagination.pageSize,
        sort: toBackendSorting(this.sorting),
      };

      if (this.executionKind === ExecutionKind.Policy) {
        return apiCoreStore.policiesApi?.policiesList({
          TaskListBody: body,
        });
      }

      return apiCoreStore.tasksApi?.tasksList({
        TaskListBody: body,
      });
    },
    onSuccess: (tasks) => {
      this.total = tasks.total ?? 0;
      this.tasks = tasks.data ?? [];
      this.applyUpdates();
    },
  });

  constructor(
    private readonly executionKind: ExecutionKind,
    private readonly collectionSlug?: string
  ) {
    makeObservable(this);
  }

  loadTasks = () => {
    this.tasksLoad.run().catch(() => undefined);
  };

  @action handleLazyLoad = (pagination: PaginationState, sorting: SortingState) => {
    this.pagination = pagination;
    this.sorting = sorting;
    this.loadTasks();
  };

  @action applyQuery = (query: object | undefined) => {
    this.mongoDBQuery = query;
    this.pagination.pageIndex = 0;
    this.loadTasks();
  };

  @action updateTasks = (updates: ExecutionListItem[]) => {
    for (const task of updates) {
      const current = this.pendingUpdates.get(task.id);
      this.pendingUpdates.set(task.id, current ? latestExecution(current, task) : task);
    }
    this.applyUpdates();
  };

  private applyUpdates() {
    const remaining = this.pendingUpdates;
    if (!remaining.size) return;
    const loading = this.tasksLoad.isLoading;
    let changed = false;
    let rows = this.tasks.map((task) => {
      const updated = remaining.get(task.id);
      if (!updated) return task;
      // Обновляем видимую строку сразу, а до прихода HTTP-ответа сохраняем событие и для него.
      if (!loading) remaining.delete(task.id);
      const next = latestExecution(task, updated);
      if (next !== task) changed = true;
      return next;
    });

    // У создания и обновления один тег. Не переносим старые записи с других страниц.
    const [sort] = this.sorting;
    if (
      remaining.size &&
      this.tasksLoad.status === "success" &&
      this.pagination.pageIndex === 0 &&
      isMongoQueryEmpty(this.mongoDBQuery) &&
      sort?.id === "created" &&
      sort.desc
    ) {
      const last = rows.at(-1);
      const lastCreated = last && this.total > rows.length ? Date.parse(last.created) : 0;
      const added = Array.from(remaining.values()).filter(
        (task) => Date.parse(task.created) > lastCreated
      );
      if (added.length) {
        this.total += added.length;
        rows = added
          .reverse()
          .concat(rows)
          .sort((a, b) => Date.parse(b.created) - Date.parse(a.created))
          .slice(0, this.pagination.pageSize);
        changed = true;
      }
    }
    if (!loading) remaining.clear();
    if (changed) this.tasks = rows;
  }
}
