import {
  Configuration,
  ExtraDataApi,
  FiltersApi,
  JobsApi,
  MastersApi,
  MinionCollectionsApi,
  PillarsApi,
  SaltKeysApi,
  TaskTemplatesFilesApi,
  TaskTemplatesSourcesApi,
  TaskTemplatesTemplatesApi,
  SystemApi,
  TasksApi,
  UtilsApi,
} from "@saltbox/saltbox-core-api-client";
import * as ResourceApi from "@saltbox/saltbox-core-api-client-next";
import { computed, makeObservable, observable } from "mobx";

import { appStore, envStore } from "saltbox-core/store";

class ApiCoreStore {
  @observable public serviceName: string;

  private get connectionOptions() {
    if (!this.env || !appStore.authStore?.user?.access_token) {
      return undefined;
    }
    return {
      basePath: this.env?.api_base_path,
      headers: {
        Authorization: `Bearer ${appStore.authStore.user.access_token}`,
      },
    };
  }

  private get apiConfig() {
    const options = this.connectionOptions;
    return options && new Configuration(options);
  }

  constructor(serviceName: string) {
    makeObservable(this);

    this.serviceName = serviceName;
  }

  @computed get env() {
    return envStore?.services?.get(this.serviceName);
  }

  @computed get extraDataApi() {
    return this.apiConfig && new ExtraDataApi(this.apiConfig);
  }

  @computed get filtersApi() {
    return this.apiConfig && new FiltersApi(this.apiConfig);
  }

  @computed get jobsApi() {
    return this.apiConfig && new JobsApi(this.apiConfig);
  }

  @computed get minionCollectionsApi() {
    return this.apiConfig && new MinionCollectionsApi(this.apiConfig);
  }

  @computed get minionsApi() {
    const options = this.connectionOptions;
    return options && new ResourceApi.MinionsApi(new ResourceApi.Configuration(options));
  }

  @computed get policiesApi() {
    const options = this.connectionOptions;
    return options && new ResourceApi.PoliciesApi(new ResourceApi.Configuration(options));
  }

  @computed get tasksApi() {
    return this.apiConfig && new TasksApi(this.apiConfig);
  }

  @computed get taskTemplateSourcesApi() {
    return this.apiConfig && new TaskTemplatesSourcesApi(this.apiConfig);
  }

  @computed get taskTemplateFilesApi() {
    return this.apiConfig && new TaskTemplatesFilesApi(this.apiConfig);
  }

  @computed get taskTemplatesApi() {
    return this.apiConfig && new TaskTemplatesTemplatesApi(this.apiConfig);
  }

  @computed get mastersApi() {
    return this.apiConfig && new MastersApi(this.apiConfig);
  }

  @computed get pillarsApi() {
    return this.apiConfig && new PillarsApi(this.apiConfig);
  }

  @computed get saltKeysApi() {
    return this.apiConfig && new SaltKeysApi(this.apiConfig);
  }

  @computed get utilsApi() {
    return this.apiConfig && new UtilsApi(this.apiConfig);
  }

  @computed get systemApi() {
    return this.apiConfig && new SystemApi(this.apiConfig);
  }
}

export const apiCoreStore = new ApiCoreStore("core");
