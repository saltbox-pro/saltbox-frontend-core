import { MasterViewSchema } from "@saltbox/saltbox-core-api-client";
import {
  createLoader,
  createMastersStore,
  createHasAcceptedMastersChecker,
  publishAcceptedMastersChanged,
  subscribeAcceptedMastersChanged,
  toBackendSorting,
} from "@saltbox/saltbox-frontend-common";
import type { SortingState } from "@tanstack/react-table";
import { action, computed, makeObservable, observable, runInAction } from "mobx";

import {
  mapMasterPingResults,
  type MasterAvailabilityById,
} from "saltbox-core/features/masters/helpers/map-master-ping-result";

import { apiCoreStore } from "./api-core-store";

const DEFAULT_SORTING: SortingState = [{ id: "created", desc: true }];

type PingMastersParams = {
  manual?: boolean;
};

export class MastersStore {
  @observable sorting: SortingState;
  @observable masters: Array<MasterViewSchema>;
  @observable availabilityByMasterId: MasterAvailabilityById;
  @observable isPinging: boolean;
  @observable isManualPinging: boolean;
  readonly changingMasterIds = observable.set<string>();

  readonly mastersLoad = createLoader({
    run: () =>
      apiCoreStore.mastersApi?.mastersList({
        MasterListBody: {
          sort: toBackendSorting(this.sorting),
        },
      }),
    onSuccess: (response) => {
      this.masters = response.data;
    },
  });

  private readonly mastersCommonStore = createMastersStore({
    loadAcceptedMastersCount: async () => {
      const result = await apiCoreStore.mastersApi?.mastersList({
        MasterListBody: {
          query: { status: "accepted" },
          limit: 1,
        },
      });
      return result?.data?.length ?? 0;
    },
  });
  private readonly masterAcceptedCheckers = new Map<
    string,
    ReturnType<typeof createHasAcceptedMastersChecker>
  >();

  constructor() {
    this.masters = [];
    this.availabilityByMasterId = {};
    this.isPinging = false;
    this.isManualPinging = false;
    this.sorting = [...DEFAULT_SORTING];
    subscribeAcceptedMastersChanged(() => {
      for (const checker of this.masterAcceptedCheckers.values()) {
        checker.invalidate();
      }
    });
    makeObservable(this);
  }

  private getMasterAcceptedChecker(masterId: string) {
    let checker = this.masterAcceptedCheckers.get(masterId);
    if (!checker) {
      checker = createHasAcceptedMastersChecker({
        loadAcceptedMastersCount: async () => {
          const result = await apiCoreStore.mastersApi?.mastersList({
            MasterListBody: {
              query: { master_id: masterId, status: "accepted" },
              limit: 1,
            },
          });
          return result?.data?.length ?? 0;
        },
      });
      this.masterAcceptedCheckers.set(masterId, checker);
    }
    return checker;
  }

  @computed
  get isLoading(): boolean {
    return this.mastersLoad.isLoading;
  }

  isMasterChanging = (id: string): boolean => this.changingMasterIds.has(id);

  @action
  reset = (): void => {
    this.mastersLoad.resetInitial();
    this.masters = [];
    this.availabilityByMasterId = {};
    this.masterAcceptedCheckers.clear();
    this.changingMasterIds.clear();
    this.isPinging = false;
    this.isManualPinging = false;
    this.sorting = [...DEFAULT_SORTING];
  };

  @action
  clearMasterAvailability = (masterId: string): void => {
    const { [masterId]: _removedAvailability, ...nextAvailability } = this.availabilityByMasterId;
    this.availabilityByMasterId = nextAvailability;
    this.masterAcceptedCheckers.delete(masterId);
  };

  @action
  pingMasters = async (params?: PingMastersParams): Promise<void> => {
    if (this.isPinging) {
      return;
    }

    const manual = params?.manual ?? false;

    this.isPinging = true;
    this.isManualPinging = manual;

    const request = apiCoreStore.systemApi?.pingMasterSystemPingMastersPost();
    if (!request) {
      runInAction(() => {
        this.isPinging = false;
        this.isManualPinging = false;
      });
      return Promise.reject(new Error("System API is not available"));
    }

    try {
      const response = await request;
      runInAction(() => {
        this.availabilityByMasterId = mapMasterPingResults(response);
      });
    } finally {
      runInAction(() => {
        this.isPinging = false;
        this.isManualPinging = false;
      });
    }
  };

  private changeMasterStatus = async (
    id: string,
    request: Promise<MasterViewSchema> | undefined
  ): Promise<MasterViewSchema> => {
    if (!request) {
      return Promise.reject(new Error("Masters API is not available"));
    }

    runInAction(() => {
      this.changingMasterIds.add(id);
    });

    try {
      const master = await request;
      runInAction(() => {
        this.clearMasterAvailability(master.master_id);
      });
      publishAcceptedMastersChanged();
      this.updateMaster(master);
      return master;
    } finally {
      runInAction(() => {
        this.changingMasterIds.delete(id);
      });
    }
  };

  rejectMaster = (id: string): Promise<MasterViewSchema> =>
    this.changeMasterStatus(id, apiCoreStore.mastersApi?.taskReject({ mid: id }));

  acceptMaster = (id: string): Promise<MasterViewSchema> =>
    this.changeMasterStatus(id, apiCoreStore.mastersApi?.taskAccept({ mid: id }));

  loadMasters = () => {
    this.mastersLoad.run().catch(() => undefined);
  };

  @action
  updateMaster = (master: MasterViewSchema) => {
    this.masters = this.masters.map((item) => (item.id === master.id ? master : item));
  };

  @action
  setSorting = (sorting: SortingState) => {
    this.sorting = sorting;
    this.loadMasters();
  };

  hasAcceptedMasters = async (params?: {
    force?: boolean;
    maxAgeMs?: number;
  }): Promise<boolean> => {
    const force = params?.force ?? false;
    return this.mastersCommonStore.hasAcceptedMasters({ force });
  };

  isMasterAccepted = async (
    masterId: string,
    params?: {
      force?: boolean;
    }
  ): Promise<boolean> => {
    if (!masterId) {
      return false;
    }

    const force = params?.force ?? false;
    return this.getMasterAcceptedChecker(masterId).check({ force });
  };
}

export const mastersStore = new MastersStore();
