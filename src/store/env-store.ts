import type { HostServiceEnv } from "@saltbox/saltbox-frontend-common";
import { makeObservable, observable, ObservableMap } from "mobx";

export type EnvInterface = HostServiceEnv;

export class EnvStore {
  @observable isLoading: boolean;
  @observable services: ObservableMap<string, EnvInterface>;
  @observable error: Error | undefined;

  constructor() {
    makeObservable(this);
    this.isLoading = false;
    this.services = observable.map();
  }
}

export const envStore = new EnvStore();
