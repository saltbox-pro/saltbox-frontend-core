import type { MinionShortSchema, TaskTargetMinion } from "@saltbox/saltbox-core-api-client";
import type { OnChangeFn, RowSelectionState } from "@tanstack/react-table";
import { useCallback, useLayoutEffect, useMemo, useState } from "react";

export type SelectedMinion = TaskTargetMinion & { mid: string };

type SelectedById = Record<string, SelectedMinion>;

const toRowSelection = (selected: SelectedById): RowSelectionState =>
  Object.fromEntries(Object.keys(selected).map((id) => [id, true]));

export function useMinionSelection(page: MinionShortSchema[]) {
  const [selected, setSelected] = useState<SelectedById>({});
  const pageById = useMemo(() => {
    const rows = new Map<string, SelectedMinion>();
    for (const { id, master, minion_id } of page) {
      rows.set(id, { mid: id, salt_master: master, minion_id });
    }
    return rows;
  }, [page]);

  useLayoutEffect(() => {
    setSelected((previous) => {
      let next = previous;
      for (const [id, row] of pageById) {
        const saved = previous[id];
        if (saved && (saved.minion_id !== row.minion_id || saved.salt_master !== row.salt_master)) {
          if (next === previous) next = { ...previous };
          next[id] = row;
        }
      }
      return next;
    });
  }, [pageById]);

  const rowSelection = useMemo(() => toRowSelection(selected), [selected]);
  const selectedMinions = useMemo(() => Object.values(selected), [selected]);
  const pageCount = useMemo(
    () => page.filter(({ id }) => rowSelection[id]).length,
    [page, rowSelection]
  );

  const handleRowSelectionChange: OnChangeFn<RowSelectionState> = (updater) => {
    setSelected((previous) => {
      const next = typeof updater === "function" ? updater(toRowSelection(previous)) : updater;
      const result: SelectedById = {};
      for (const id of Object.keys(next)) {
        const item = pageById.get(id) ?? previous[id];
        if (next[id] && item) result[id] = item;
      }
      return result;
    });
  };

  const clearSelection = useCallback(() => setSelected({}), []);

  return { rowSelection, selectedMinions, pageCount, handleRowSelectionChange, clearSelection };
}
