import { createLoader } from "@saltbox/saltbox-frontend-common";
import { makeAutoObservable, observable } from "mobx";

import { fetchCollectionHistory } from "../api/collection-history";

import {
  getHistoryQueryError,
  resolveHistoryQuery,
  type CollectionHistoryQuery,
  type CollectionHistoryResponse,
  type CollectionHistorySettings,
  type HistorySettingsError,
} from "./collection-history";

export class CollectionHistoryStore {
  private request: {
    slug: string | undefined;
    settings: CollectionHistorySettings;
    query: CollectionHistoryQuery;
    error: HistorySettingsError | null;
  } | null = null;
  response: CollectionHistoryResponse | null = null;

  getRequest(slug: string | undefined, settings: CollectionHistorySettings, timezone: string) {
    const request = this.request;
    return request &&
      request.slug === slug &&
      request.settings === settings &&
      request.query.timezone === timezone
      ? request
      : null;
  }

  private prepareRequest(
    slug: string | undefined,
    settings: CollectionHistorySettings,
    timezone: string
  ) {
    const now = Date.now();
    const query = resolveHistoryQuery(settings, timezone, now);
    const error = getHistoryQueryError(query, now);
    this.request = { slug, settings, query, error };
    this.response = null;
    return this.request;
  }

  readonly historyLoad = createLoader({
    run: (
      slug: string | undefined,
      settings: CollectionHistorySettings,
      timezone: string,
      signal: AbortSignal
    ) => {
      const { query, error } = this.prepareRequest(slug, settings, timezone);
      return slug && !error ? fetchCollectionHistory(slug, query, signal) : undefined;
    },
    onSuccess: (response) => {
      this.response = response;
    },
  });

  constructor() {
    makeAutoObservable<this, "request">(this, {
      historyLoad: false,
      request: observable.ref,
      response: observable.ref,
    });
  }
}
