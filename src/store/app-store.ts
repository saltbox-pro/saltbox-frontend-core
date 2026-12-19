import type { AuthStoreWithAccessToken, PluginsStoreApi } from "@saltbox/saltbox-frontend-common";

type PluginsStoreInitInput = {
  plugins: Record<string, unknown[]>;
  addPlugins: (manifest: Record<string, unknown[]>) => void;
};

type AuthStore = AuthStoreWithAccessToken & {
  user?: { profile?: { sub?: string; zoneinfo?: string } } | null;
};

class AppStore {
  authStore: AuthStore | null;
  pluginsStore: PluginsStoreApi | null;

  constructor() {
    this.authStore = null;
    this.pluginsStore = null;
  }

  init(authStore: AuthStore, pluginsStore: PluginsStoreInitInput) {
    this.authStore = authStore;
    this.pluginsStore = pluginsStore as PluginsStoreApi;
  }
}

export const appStore = new AppStore();
