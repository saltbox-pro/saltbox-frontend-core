import type { MasterViewSchema } from "@saltbox/saltbox-core-api-client";
import { createLoader, subscribeAcceptedMastersChanged } from "@saltbox/saltbox-frontend-common";
import { makeAutoObservable } from "mobx";

import { apiCoreStore } from "saltbox-core/store";

export class MastersFilterListStore {
  items: MasterViewSchema[] = [];

  readonly itemsLoad = createLoader({
    run: () =>
      apiCoreStore.mastersApi?.mastersList({
        MasterListBody: {
          query: { status: "accepted" },
        },
      }),
    onSuccess: (response) => {
      this.items = response?.data ?? [];
    },
  });

  constructor() {
    makeAutoObservable(this, { itemsLoad: false });
    subscribeAcceptedMastersChanged(() => {
      this.reload();
    });
  }

  get isLoaded(): boolean {
    return this.itemsLoad.status === "success";
  }

  load = () => {
    if (this.isLoaded || this.itemsLoad.isLoading) {
      return;
    }

    this.itemsLoad.run().catch(() => undefined);
  };

  reload = () => {
    this.itemsLoad.run().catch(() => undefined);
  };
}

export const mastersFilterListStore = new MastersFilterListStore();
