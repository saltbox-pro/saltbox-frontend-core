import type { MinionShortSchema, TaskTargetMinion } from "@saltbox/saltbox-core-api-client";
import { usePageSelection } from "@saltbox/saltbox-frontend-common";
import { useMemo } from "react";

export type SelectedMinion = TaskTargetMinion & { mid: string };

const getMinionId = (minion: SelectedMinion) => minion.mid;

export function useMinionSelection(page: MinionShortSchema[]) {
  const targets = useMemo(
    () => page.map(({ id, master, minion_id }) => ({ mid: id, salt_master: master, minion_id })),
    [page]
  );
  return usePageSelection(targets, getMinionId);
}
