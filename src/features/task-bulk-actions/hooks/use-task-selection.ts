import type { OnChangeFn, RowSelectionState } from "@tanstack/react-table";
import { useCallback, useMemo, useState } from "react";

import type { ExecutionListItem } from "saltbox-core/shared/execution";

type TasksById = Record<string, ExecutionListItem>;

export const useTaskSelection = (pageTasks: ExecutionListItem[]) => {
  const [selectedTasksById, setSelectedTasksById] = useState<TasksById>({});

  const rowSelection = useMemo<RowSelectionState>(
    () => Object.fromEntries(Object.keys(selectedTasksById).map((taskId) => [taskId, true])),
    [selectedTasksById]
  );

  const selectedTasks = useMemo(() => {
    const pageById = new Map(pageTasks.map((task) => [task.id, task]));
    return Object.values(selectedTasksById).map((task) => pageById.get(task.id) ?? task);
  }, [pageTasks, selectedTasksById]);

  const handleRowSelectionChange: OnChangeFn<RowSelectionState> = (updater) => {
    const nextSelection = typeof updater === "function" ? updater(rowSelection) : updater;

    setSelectedTasksById((previousTasksById) => {
      const nextTasksById: TasksById = {};
      Object.keys(nextSelection).forEach((taskId) => {
        const task =
          pageTasks.find((pageTask) => pageTask.id === taskId) ?? previousTasksById[taskId];
        if (task) {
          nextTasksById[taskId] = task;
        }
      });
      return nextTasksById;
    });
  };

  const syncSelectedTasks = useCallback((tasks: ExecutionListItem[]) => {
    setSelectedTasksById((previousTasksById) => {
      const updatedTasks = tasks.filter((task) => previousTasksById[task.id]);
      if (updatedTasks.length === 0) {
        return previousTasksById;
      }
      return {
        ...previousTasksById,
        ...Object.fromEntries(updatedTasks.map((task) => [task.id, task])),
      };
    });
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedTasksById({});
  }, []);

  return {
    rowSelection,
    selectedTasks,
    handleRowSelectionChange,
    syncSelectedTasks,
    clearSelection,
  };
};
