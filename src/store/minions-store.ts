import { MinionShortSchema } from "@saltbox/saltbox-core-api-client";
import { createLoader, toBackendSorting } from "@saltbox/saltbox-frontend-common";
import { PaginationState, SortingState } from "@tanstack/react-table";
import { makeAutoObservable } from "mobx";

import { apiCoreStore } from "saltbox-core/store";

const DEFAULT_SORTING: SortingState = [{ id: "created", desc: true }];

export class MinionsStore {
  minions: Array<MinionShortSchema>;
  totalMinions: number;
  collectionSlug: string | undefined;
  mongoDBQuery: object | undefined;
  pagination: PaginationState;
  sorting: SortingState;
  private lastLoadedContextKey = "";

  readonly minionsLoad = createLoader({
    run: () =>
      apiCoreStore.minionsApi?.minionsList({
        MinionListBody: {
          collection_slug: this.collectionSlug,
          query: this.mongoDBQuery,
          limit: this.pagination.pageSize,
          skip: this.pagination.pageIndex * this.pagination.pageSize,
          sort: toBackendSorting(this.sorting),
        },
      }),
    onSuccess: (response) => {
      this.minions = response.data;
      this.totalMinions = response.total;
    },
  });

  constructor(mongoDBQueryInit: object | undefined, collectionSlug: string | undefined) {
    makeAutoObservable(this, { minionsLoad: false });
    this.minions = [];
    this.totalMinions = 0;
    this.pagination = {
      pageIndex: 0,
      pageSize: 50,
    };
    this.sorting = [...DEFAULT_SORTING];
    this.mongoDBQuery = mongoDBQueryInit;
    this.collectionSlug = collectionSlug;
  }

  get isLoading(): boolean {
    return this.minionsLoad.isLoading;
  }

  loadMinions = (collectionSlug: string) => {
    this.lastLoadedContextKey = this.getContextKey(collectionSlug, this.mongoDBQuery);
    this.collectionSlug = collectionSlug;
    this.minionsLoad.run().catch(() => undefined);
  };

  handleLazyLoad(pagination: PaginationState, sorting: SortingState) {
    this.pagination = pagination;
    this.sorting = sorting;
    if (this.collectionSlug) {
      this.loadMinions(this.collectionSlug);
    }
  }

  handleSearch = () => {
    this.pagination.pageIndex = 0;
    if (this.collectionSlug) {
      this.loadMinions(this.collectionSlug);
    }
  };

  setCollectionSlug = (slug: string | undefined) => {
    this.pagination.pageIndex = 0;
    this.sorting = [...DEFAULT_SORTING];
    this.collectionSlug = slug;
    if (this.collectionSlug) {
      this.loadMinions(this.collectionSlug);
    }
  };

  private normalizeQueryForKey(query: object | undefined): string {
    const serialized = JSON.stringify(query ?? {});
    if (serialized === "{}" || serialized === '{"$and":[{"$expr":true}]}') {
      return "{}";
    }
    return serialized;
  }

  private getContextKey(slug: string, query: object | undefined): string {
    return `${slug}:${this.normalizeQueryForKey(query)}`;
  }

  syncAndLoad = (slug: string, query: object | undefined) => {
    if (!slug) {
      return;
    }

    const contextKey = this.getContextKey(slug, query);
    if (this.lastLoadedContextKey === contextKey) {
      return;
    }

    this.lastLoadedContextKey = contextKey;
    this.minions = [];
    this.totalMinions = 0;
    this.pagination.pageIndex = 0;
    this.sorting = [...DEFAULT_SORTING];
    this.mongoDBQuery = query;
    this.collectionSlug = slug;
    this.loadMinions(slug);
  };
}
