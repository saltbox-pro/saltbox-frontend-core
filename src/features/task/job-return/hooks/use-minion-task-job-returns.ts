import { useEffect } from "react";

import type { ExecutionMinionRow } from "saltbox-core/shared/execution";
import type { TaskStore } from "saltbox-core/store";

export type UseMinionTaskJobReturnsArgs = {
  taskStore: TaskStore;
  isOpened: boolean;
  taskId: string | null | undefined;
  taskMinionMongoId: string | null | undefined;
  selectedMinion: ExecutionMinionRow | null;
};

export type UseMinionTaskJobReturnsResult = {
  isLoading: boolean;
  hasData: boolean;
  displayMinion: ExecutionMinionRow | null;
};

export function useMinionTaskJobReturns({
  taskStore,
  isOpened,
  taskId,
  taskMinionMongoId,
  selectedMinion,
}: UseMinionTaskJobReturnsArgs): UseMinionTaskJobReturnsResult {
  const {
    resetTaskJobReturns,
    setTaskJobReturnsLoadError,
    applyTaskJobReturnsDrawerMinionFromTableRow,
    loadTaskJobReturns,
  } = taskStore;

  const drawerKey = isOpened && taskId ? taskMinionMongoId : null;

  useEffect(() => {
    if (drawerKey) return resetTaskJobReturns;
  }, [drawerKey, resetTaskJobReturns]);

  useEffect(() => {
    if (!drawerKey) return;

    if (selectedMinion?.id === drawerKey) {
      applyTaskJobReturnsDrawerMinionFromTableRow(selectedMinion, drawerKey);
    }

    const currentDrawerMinion = taskStore.taskJobReturnsDrawerMinion;
    if (!currentDrawerMinion?.id) {
      setTaskJobReturnsLoadError("missing-context");
      return;
    }

    loadTaskJobReturns(drawerKey);
  }, [
    applyTaskJobReturnsDrawerMinionFromTableRow,
    drawerKey,
    loadTaskJobReturns,
    selectedMinion,
    setTaskJobReturnsLoadError,
    taskStore.taskJobReturnsDrawerMinion,
    taskStore.taskJobReturnsDrawerMinion?.id,
  ]);

  return {
    isLoading: taskStore.taskJobReturnsLoading,
    hasData: taskStore.taskJobReturnsHasData,
    displayMinion: taskStore.taskJobReturnsDrawerMinion,
  };
}
