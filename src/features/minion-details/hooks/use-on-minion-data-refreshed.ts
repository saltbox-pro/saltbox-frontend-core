import {
  type MinionDataRefreshedEventDetail,
  subscribe,
  UiEvent,
  unsubscribe,
} from "@saltbox/saltbox-frontend-common";
import { useEffect, useRef } from "react";

type UseOnMinionDataRefreshedOptions = {
  queueKey?: object;
};

export function useOnMinionDataRefreshed(
  currentMinionId: string | null | undefined,
  onRefreshed: () => void,
  options?: UseOnMinionDataRefreshedOptions
): void {
  const onRefreshedRef = useRef(onRefreshed);
  onRefreshedRef.current = onRefreshed;
  const pendingIds = useRef(new Set<string>());
  const queueKey = options?.queueKey;

  useEffect(() => {
    pendingIds.current.clear();
  }, [queueKey]);

  useEffect(() => {
    if (currentMinionId != null) {
      const pending = pendingIds.current.has(currentMinionId);
      pendingIds.current.clear();
      if (pending) onRefreshedRef.current();
    } else if (!queueKey) {
      return;
    }

    const onMinionDataRefreshed = (event: CustomEvent<MinionDataRefreshedEventDetail>) => {
      const updatedMinionId = event.detail?.minionId;
      if (!updatedMinionId) {
        return;
      }

      if (currentMinionId == null) pendingIds.current.add(updatedMinionId);
      else if (updatedMinionId === currentMinionId) onRefreshedRef.current();
    };

    subscribe(UiEvent.MinionDataRefreshed, onMinionDataRefreshed);
    return () => {
      unsubscribe(UiEvent.MinionDataRefreshed, onMinionDataRefreshed);
    };
  }, [currentMinionId, queueKey]);
}
