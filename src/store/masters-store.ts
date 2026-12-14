import { MasterViewSchema } from "@saltbox/saltbox-core-api-client-next";
import {
  createLoader,
  createMastersStore,
  createHasAcceptedMastersChecker,
  publishAcceptedMastersChanged,
  subscribeAcceptedMastersChanged,
} from "@saltbox/saltbox-frontend-common";
import { action, computed, makeObservable, observable, runInAction } from "mobx";

import { apiCoreStore } from "./api-core-store";

export class MastersStore {
  @observable masters: Array<MasterViewSchema>;
  @observable isPinging: boolean;
  readonly changingMasterIds = observable.set<string>();

  readonly mastersLoad = createLoader({
    run: () =>
      apiCoreStore.mastersApi?.mastersList({
        MasterListBody: {
          sort: { created: -1 },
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
    this.isPinging = false;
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
    this.masterAcceptedCheckers.clear();
    this.changingMasterIds.clear();
    this.isPinging = false;
  };

  @action
  pingMasters = async (): Promise<void> => {
    if (this.isPinging) return;
    if (!apiCoreStore.systemApi) throw new Error("System API is not available");

    this.isPinging = true;
    try {
      await apiCoreStore.systemApi.pingMasterSystemPingMastersPost();
      await this.mastersLoad.run();
    } finally {
      runInAction(() => {
        this.isPinging = false;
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
        this.masterAcceptedCheckers.delete(master.master_id);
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
