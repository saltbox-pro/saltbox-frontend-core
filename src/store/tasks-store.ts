import {
  createLoader,
  isMongoQueryEmpty,
  parseApiDatetime,
  toBackendSorting,
} from "@saltbox/saltbox-frontend-common";
import type { PaginationState, SortingState } from "@tanstack/react-table";
import orderBy from "lodash-es/orderBy";
import { action, comparer, makeObservable, observable } from "mobx";

import {
  ExecutionKind,
  type ExecutionListItem,
  latestExecution,
} from "saltbox-core/shared/execution";
import { apiCoreStore } from "saltbox-core/store";

type ExecutionUpdate = Pick<ExecutionListItem, "id" | "modified"> & Partial<ExecutionListItem>;

function getCreatedTime({ created }: ExecutionUpdate) {
  return created ? parseApiDatetime(created).valueOf() : NaN;
}

export class TasksStore {
  @observable.ref tasks: ExecutionListItem[] = [];
  @observable mongoDBQuery: object | undefined;
  @observable total = 0;
  @observable pagination: PaginationState = { pageIndex: 0, pageSize: 50 };
  @observable sorting: SortingState = [{ id: "created", desc: true }];
  private readonly pendingUpdates = new Map<string, ExecutionUpdate>();

  readonly tasksLoad = createLoader<[], { total?: number; data?: ExecutionListItem[] }>({
    run: () => {
      const previous = this.tasks;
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

      const request =
        this.executionKind === ExecutionKind.Policy
          ? apiCoreStore.policiesApi?.policiesList({ TaskListBody: body })
          : apiCoreStore.tasksApi?.tasksList({ TaskListBody: body });
      return request?.then(({ total, data }) => {
        // Видимая строка уже могла получить часть полей по WebSocket за время запроса.
        const before = new Map(previous.map((row) => [row.id, row]));
        return {
          total,
          data: data?.map((row) => {
            const current = before.get(row.id);
            return current ? latestExecution(current, row) : row;
          }),
        };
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

  // При следующем входе FastTable покажет ошибку первой загрузки только в пустой таблице.
  @action resetList = () => {
    this.tasksLoad.resetInitial();
    this.pendingUpdates.clear();
    this.tasks = [];
    this.total = 0;
  };

  @action handleLazyLoad = (pagination: PaginationState, sorting: SortingState) => {
    this.pagination = pagination;
    this.sorting = sorting;
    this.loadTasks();
  };

  @action applyQuery = (query: object | undefined, { keepPage = false } = {}) => {
    this.mongoDBQuery = query;
    if (!keepPage) this.pagination.pageIndex = 0;
    this.loadTasks();
  };

  @action updateTasks = <T extends ExecutionUpdate>(updates: T[]) => {
    // Событие без slug можно применить по известному ID, но нельзя вставить как новую строку.
    const matching = this.collectionSlug
      ? updates.filter(
          ({ target_collection }) =>
            !target_collection?.slug || target_collection.slug === this.collectionSlug
        )
      : updates;
    for (const task of matching) {
      const current = this.pendingUpdates.get(task.id);
      this.pendingUpdates.set(task.id, current ? latestExecution(current, task) : task);
    }
    if (matching.length) this.applyUpdates();
    return matching;
  };

  private applyUpdates() {
    const remaining = this.pendingUpdates;
    if (!remaining.size) return;
    const loading = this.tasksLoad.isLoading;
    let rows = this.tasks;
    this.tasks.forEach((task, index) => {
      const updated = remaining.get(task.id);
      if (!updated) return;
      // Обновляем видимую строку сразу, а до прихода HTTP-ответа сохраняем событие и для него.
      if (!loading) remaining.delete(task.id);
      const next = latestExecution(task, updated);
      if (next === task || (next.modified === task.modified && comparer.structural(task, next)))
        return;
      if (rows === this.tasks) rows = this.tasks.slice();
      rows[index] = next;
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
      const lastCreated = last && this.total > rows.length ? getCreatedTime(last) : 0;
      const added = Array.from(remaining.values()).filter(
        (task): task is ExecutionListItem =>
          !!task.target_collection?.slug &&
          (!this.collectionSlug || task.target_collection.slug === this.collectionSlug) &&
          getCreatedTime(task) > lastCreated
      );
      if (added.length) {
        this.total += added.length;
        const sorted = orderBy<ExecutionListItem>(
          added.reverse().concat(rows),
          getCreatedTime,
          "desc"
        );
        rows = sorted.slice(0, this.pagination.pageSize);
      }
    }
    if (!loading) remaining.clear();
    if (rows !== this.tasks) this.tasks = rows;
  }
}
