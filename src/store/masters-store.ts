import { MasterViewSchema } from "@saltbox/saltbox-core-api-client";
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
  @observable.ref private pendingPing: Promise<unknown> | undefined = undefined;
  readonly changingMasterIds = observable.set<string>();
  private readonly manualPingTimeouts = observable.map<string, string | null>();

  readonly mastersLoad = createLoader({
    run: () =>
      apiCoreStore.mastersApi?.mastersList({
        MasterListBody: {
          sort: { created: -1 },
        },
      }),
    onSuccess: (response) => {
      this.masters = response.data;
      if (this.manualPingTimeouts.size) {
        this.manualPingTimeouts.replace(
          this.masters
            .filter(
              (master) =>
                master.status === "accepted" &&
                this.manualPingTimeouts.get(master.master_id) ===
                  (master.availability_checked_at ?? null)
            )
            .map((master) => [master.master_id, master.availability_checked_at ?? null])
        );
      }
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

  @computed
  get isPinging(): boolean {
    return this.pendingPing !== undefined;
  }

  isMasterChanging = (id: string): boolean => this.changingMasterIds.has(id);

  hasManualPingTimeout = (masterId: string): boolean => this.manualPingTimeouts.has(masterId);

  @action
  reset = (): void => {
    this.mastersLoad.resetInitial();
    this.masters = [];
    this.masterAcceptedCheckers.clear();
    this.changingMasterIds.clear();
    this.manualPingTimeouts.clear();
    this.pendingPing = undefined;
  };

  @action
  pingMasters = async (): Promise<void> => {
    if (this.isPinging) return;
    const systemApi = apiCoreStore.systemApi;
    if (!systemApi) throw new Error("System API is not available");

    const pendingPing = systemApi.pingMasterSystemPingMastersPost();
    this.pendingPing = pendingPing;
    try {
      const results = await pendingPing;
      if (this.pendingPing !== pendingPing) return;

      await this.mastersLoad.run();
      if (this.pendingPing !== pendingPing) return;

      runInAction(() => {
        for (const master of this.masters) {
          const result = results[master.master_id];
          if (master.status === "accepted" && result === "timeout") {
            this.manualPingTimeouts.set(master.master_id, master.availability_checked_at ?? null);
          } else if (result !== "pending") {
            this.manualPingTimeouts.delete(master.master_id);
          }
        }
      });
    } catch (error) {
      if (this.pendingPing === pendingPing) throw error;
    } finally {
      runInAction(() => {
        if (this.pendingPing === pendingPing) this.pendingPing = undefined;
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
        this.manualPingTimeouts.delete(master.master_id);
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
    if (this.mastersLoad.isLoading) this.loadMasters();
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
