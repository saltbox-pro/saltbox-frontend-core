import {
  type MinionDataRefreshedEventDetail,
  type MinionsActionContext,
  subscribe,
  UiEvent,
  unsubscribe,
} from "@saltbox/saltbox-frontend-common";
import { useEffect, useRef } from "react";

type MinionIdentity = {
  saltMaster?: string;
  minionInnerId?: string;
};

type RefreshedMinion = MinionDataRefreshedEventDetail & MinionIdentity & { taskId?: string };
type GrainsTaskFinished = Pick<MinionsActionContext, "collectionSlug" | "selectedMinions"> & {
  taskId: string;
  notifiedByMaster: ReadonlyMap<string, ReadonlySet<string>>;
};

type UseOnMinionDataRefreshedOptions = MinionIdentity & {
  queueWhenUnset?: boolean;
  queueKey?: object | string;
  loadingMinionId?: string;
  watchGrainsTasks?: boolean;
  collectionSlug?: string;
};

export function useOnMinionDataRefreshed(
  currentMinionId: string | null | undefined,
  onRefreshed: () => void,
  options?: UseOnMinionDataRefreshedOptions
): void {
  const onRefreshedRef = useRef(onRefreshed);
  onRefreshedRef.current = onRefreshed;
  const pendingRef = useRef(new Map<string, RefreshedMinion>());
  const notifiedRef = useRef<GrainsTaskFinished["notifiedByMaster"] | null>(null);
  const {
    queueWhenUnset = false,
    watchGrainsTasks = false,
    collectionSlug,
    saltMaster,
    minionInnerId,
    loadingMinionId,
    queueKey = minionInnerId,
  } = options ?? {};
  const minionId = currentMinionId ?? loadingMinionId;

  useEffect(() => {
    pendingRef.current.clear();
    notifiedRef.current = null;
  }, [queueKey, collectionSlug]);

  useEffect(() => {
    const matches = (target: RefreshedMinion) =>
      !!target.minionId &&
      (!minionId || target.minionId === minionId) &&
      (!minionInnerId || !target.minionInnerId || target.minionInnerId === minionInnerId) &&
      (!saltMaster || !target.saltMaster || target.saltMaster === saltMaster);

    const queueTarget = (target: RefreshedMinion) => {
      const { minionId, saltMaster, minionInnerId } = target;
      const key = JSON.stringify([saltMaster, minionId, minionInnerId]);
      pendingRef.current.set(key, { minionId, saltMaster, minionInnerId });
    };

    const onMinionDataRefreshed = ({ detail }: CustomEvent<RefreshedMinion>) => {
      if (!detail || (detail.taskId && !watchGrainsTasks) || !matches(detail)) return;
      if (currentMinionId) onRefreshedRef.current();
      else if (queueWhenUnset) queueTarget(detail);
    };

    const onGrainsFinished = ({ detail }: CustomEvent<GrainsTaskFinished>) => {
      if (!detail || (!currentMinionId && !queueWhenUnset)) return;
      const { selectedMinions, notifiedByMaster } = detail;
      if (minionId && saltMaster && notifiedByMaster.get(saltMaster)?.has(minionId)) return;
      if (selectedMinions.length) {
        for (const { minion_id, salt_master } of selectedMinions) {
          const target = { minionId: minion_id, saltMaster: salt_master };
          if (!matches(target) || notifiedByMaster.get(salt_master)?.has(minion_id)) continue;
          if (currentMinionId) return onRefreshedRef.current();
          queueTarget(target);
        }
        return;
      }

      if (collectionSlug && detail.collectionSlug !== collectionSlug) return;
      if (currentMinionId) return onRefreshedRef.current();

      // Пока карточка загружается, пропускаем только клиентов, получивших успех во всех задачах.
      const notified = new Map<string, Set<string>>();
      for (const [master, ids] of notifiedByMaster) {
        if (saltMaster && master !== saltMaster) continue;
        const previous = notifiedRef.current?.get(master);
        if (notifiedRef.current && !previous) continue;
        const common = new Set<string>();
        for (const id of minionId ? [minionId] : (previous ?? ids)) {
          if (ids.has(id) && (!previous || previous.has(id))) common.add(id);
        }
        if (common.size) notified.set(master, common);
      }
      notifiedRef.current = notified;
    };

    if (currentMinionId != null || !queueWhenUnset) {
      const missed = notifiedRef.current && !notifiedRef.current.get(saltMaster)?.has(minionId);
      const shouldRefresh =
        queueWhenUnset && (missed || [...pendingRef.current.values()].some(matches));
      pendingRef.current.clear();
      notifiedRef.current = null;
      if (shouldRefresh) onRefreshedRef.current();
    }

    subscribe(UiEvent.MinionDataRefreshed, onMinionDataRefreshed);
    if (watchGrainsTasks) {
      subscribe("minions.grains.finished", onGrainsFinished);
    }
    return () => {
      unsubscribe(UiEvent.MinionDataRefreshed, onMinionDataRefreshed);
      if (watchGrainsTasks) {
        unsubscribe("minions.grains.finished", onGrainsFinished);
      }
    };
  }, [
    currentMinionId,
    minionId,
    minionInnerId,
    saltMaster,
    queueWhenUnset,
    watchGrainsTasks,
    collectionSlug,
  ]);
}
