import {
  SaltKeyMinion,
  SaltKeyMinionWithStatus,
  SaltKeyStatusType,
} from "@saltbox/saltbox-core-api-client";
import { createLoader } from "@saltbox/saltbox-frontend-common";
import {
  functionalUpdate,
  type PaginationState,
  type RowSelectionState,
  type SortingState,
  type Updater,
} from "@tanstack/react-table";
import { action, computed, makeObservable, observable } from "mobx";

import { apiCoreStore } from "saltbox-core/store";

export const DUPLICATES_FILTER = "duplicates" as const;
export const ALL_FILTER = "all" as const;
export type SaltKeyFilterType = SaltKeyStatusType | typeof DUPLICATES_FILTER | typeof ALL_FILTER;
export type SaltKeyWithId = SaltKeyMinionWithStatus & { _index: string };

const minionKey = (key: SaltKeyMinion) => `${key.minion_id}::${key.salt_master}`;

const DEFAULT_PAGINATION: PaginationState = {
  pageIndex: 0,
  pageSize: 50,
};

export class SaltKeysStore {
  @observable allSaltKeys: Array<SaltKeyWithId>;
  @observable.ref selection: RowSelectionState = {};
  @observable statusFilter: SaltKeyFilterType;
  @observable sorting: SortingState;
  @observable pagination: PaginationState;
  @observable masterId: string | null;

  private initialFilterApplied = false;

  readonly saltKeysLoad = createLoader({
    run: (masterId: string) =>
      apiCoreStore.saltKeysApi?.saltKeysList({
        SaltKeyListRequestBody: {
          masters: [masterId],
        },
      }),
    onSuccess: (response) => {
      this.allSaltKeys = (response?.data ?? []).map((item) => ({
        ...item,
        _index: `${item.salt_master}::${item.minion_id}::${item.status}`,
      }));

      if (!this.initialFilterApplied) {
        const hasUnaccepted = this.allSaltKeys.some(
          (key) => key.status === SaltKeyStatusType.Unaccepted
        );
        this.statusFilter = hasUnaccepted ? SaltKeyStatusType.Unaccepted : ALL_FILTER;
        this.initialFilterApplied = true;
      }

      if (this.hasSelection) {
        this.selection = Object.fromEntries(this.selectedKeys.map((key) => [key._index, true]));
      }

      const { pageIndex, pageSize } = this.pagination;
      if (pageIndex > 0) {
        const lastPageIndex = Math.max(0, Math.ceil(this.filteredCount / pageSize) - 1);
        this.pagination.pageIndex = Math.min(pageIndex, lastPageIndex);
      }
    },
  });

  constructor() {
    this.allSaltKeys = [];
    this.statusFilter = SaltKeyStatusType.Unaccepted;
    this.sorting = [];
    this.pagination = { ...DEFAULT_PAGINATION };
    this.masterId = null;
    makeObservable(this);
  }

  @computed get isLoading(): boolean {
    return this.saltKeysLoad.isLoading;
  }

  @computed get hasSelection(): boolean {
    return Object.values(this.selection).some(Boolean);
  }

  @computed get selectedKeys(): SaltKeyWithId[] {
    return this.filteredKeys.filter((key) => this.selection[key._index]);
  }

  @computed get filteredKeys(): Array<SaltKeyWithId> {
    if (this.statusFilter === ALL_FILTER) {
      return this.allSaltKeys;
    }
    if (this.statusFilter === DUPLICATES_FILTER) {
      const countByKey = new Map<string, number>();
      for (const key of this.allSaltKeys) {
        const id = minionKey(key);
        countByKey.set(id, (countByKey.get(id) ?? 0) + 1);
      }
      return this.allSaltKeys
        .filter((key) => countByKey.get(minionKey(key)) > 1)
        .sort((a, b) => minionKey(a).localeCompare(minionKey(b)));
    }
    return this.allSaltKeys.filter((saltKey) => saltKey.status === this.statusFilter);
  }

  @computed get sortedKeys(): Array<SaltKeyWithId> {
    if (!this.sorting.length) {
      return this.filteredKeys;
    }

    const [{ id, desc }] = this.sorting;
    const direction = desc ? -1 : 1;

    return [...this.filteredKeys].sort((a, b) => {
      const left = this.getSortableValue(a, id);
      const right = this.getSortableValue(b, id);
      return left.localeCompare(right) * direction;
    });
  }

  @computed get pagedKeys(): Array<SaltKeyWithId> {
    const start = this.pagination.pageIndex * this.pagination.pageSize;
    const end = start + this.pagination.pageSize;
    return this.sortedKeys.slice(start, end);
  }

  @computed get filteredCount(): number {
    return this.filteredKeys.length;
  }

  @computed get total(): number {
    return this.allSaltKeys.length;
  }

  @computed get unacceptedCount(): number {
    return this.allSaltKeys.filter((k) => k.status === SaltKeyStatusType.Unaccepted).length;
  }

  @action setSelection = (updater: Updater<RowSelectionState>) => {
    this.selection = functionalUpdate(updater, this.selection);
  };

  @action setStatusFilter = (status: SaltKeyFilterType) => {
    this.selection = {};
    this.statusFilter = status;
    this.pagination.pageIndex = 0;
  };

  @action loadSaltKeys = (masterId: string) => {
    if (this.masterId !== masterId) {
      this.selection = {};
      this.saltKeysLoad.resetInitial();
      this.allSaltKeys = [];
      this.pagination.pageIndex = 0;
      this.initialFilterApplied = false;
    }
    this.masterId = masterId;
    return this.saltKeysLoad.run(masterId).catch(() => undefined);
  };

  @action refresh = () => {
    if (this.masterId) {
      return this.loadSaltKeys(this.masterId);
    }
  };

  @action refreshAfterAction = (succeeded: boolean) => {
    if (succeeded) {
      this.selection = {};
      this.pagination.pageIndex = 0;
    }
    return this.refresh();
  };

  @action handleLazyLoad = (pagination: PaginationState, sorting: SortingState) => {
    this.pagination.pageIndex = pagination.pageIndex;
    this.pagination.pageSize = pagination.pageSize;
    this.sorting = sorting;
  };

  getActionTargets(selectedKeys: SaltKeyWithId[]) {
    const acceptedSet = new Set(
      this.allSaltKeys.filter((key) => key.status === SaltKeyStatusType.Accepted).map(minionKey)
    );

    const targets = new Map<string, SaltKeyMinion>();
    const conflicts = new Set<string>();
    for (const key of selectedKeys) {
      const id = minionKey(key);
      targets.set(id, { minion_id: key.minion_id, salt_master: key.salt_master });
      if (key.status !== SaltKeyStatusType.Accepted && acceptedSet.has(id)) conflicts.add(id);
    }

    const conflictMinions: SaltKeyMinion[] = [];
    const nonConflictMinions: SaltKeyMinion[] = [];
    for (const [id, minion] of targets) {
      (conflicts.has(id) ? conflictMinions : nonConflictMinions).push(minion);
    }

    return { minions: Array.from(targets.values()), conflictMinions, nonConflictMinions };
  }

  findSaltKey = (id: string | null, masterId: string, minionId: string): SaltKeyWithId | null =>
    this.allSaltKeys.find((key) => key._index === id) ??
    this.allSaltKeys.find((key) => key.salt_master === masterId && key.minion_id === minionId) ??
    null;

  private getSortableValue = (saltKey: SaltKeyWithId, id: string): string => {
    if (id === "status") {
      return saltKey.status ?? "";
    }

    if (id === "minion_id") {
      return saltKey.minion_id ?? "";
    }

    return "";
  };
}
