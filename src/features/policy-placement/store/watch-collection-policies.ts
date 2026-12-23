import { when } from "mobx";

import {
  connectExecutionSocket,
  ExecutionKind,
  type ExecutionListItem,
} from "saltbox-core/shared/execution";
import { apiCoreStore, appStore } from "saltbox-core/store";

import type { PolicyPlacementStore } from "./policy-placement-store";

export function watchCollectionPolicies(store: PolicyPlacementStore) {
  const { loader, slug } = store;
  let cancelPending: (() => void) | undefined;

  // Сообщения во время GET, включая ручное обновление, требуют одного повторного чтения.
  const refresh = () => {
    if (cancelPending) return;
    if (!loader.isLoading) {
      loader.run();
      return;
    }
    cancelPending = when(
      () => !loader.isLoading,
      () => {
        cancelPending = undefined;
        loader.run();
      }
    );
  };

  refresh();
  const disconnect = connectExecutionSocket<Partial<ExecutionListItem>>(
    `${apiCoreStore.env?.ws_server_url}/policies`,
    () => appStore.authStore?.user?.access_token ?? null,
    (messages) => {
      const relevant = messages.some(({ message_tag, payload }) => {
        if (message_tag !== ExecutionKind.Policy) return false;
        const target = payload.target_collection?.slug;
        return target ? target === slug : !!payload.id && store.tree?.byId.has(payload.id);
      });
      if (relevant) refresh();
    },
    refresh
  );
  return () => {
    disconnect();
    cancelPending?.();
    loader.resetInitial();
  };
}
