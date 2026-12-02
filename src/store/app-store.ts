import type { AuthStoreWithAccessToken, PluginsStoreApi } from "@saltbox/saltbox-frontend-common";

type PluginsStoreInitInput = {
  plugins: Record<string, unknown[]>;
  addPlugins: (manifest: Record<string, unknown[]>) => void;
};

class AppStore {
  authStore: AuthStoreWithAccessToken | null;
  pluginsStore: PluginsStoreApi | null;

  constructor() {
    this.authStore = null;
    this.pluginsStore = null;
  }

  init(authStore: AuthStoreWithAccessToken, pluginsStore: PluginsStoreInitInput) {
    this.authStore = authStore;
    this.pluginsStore = pluginsStore as PluginsStoreApi;
  }
}

export const appStore = new AppStore();
