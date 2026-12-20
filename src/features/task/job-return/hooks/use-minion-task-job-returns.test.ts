import {
  TaskMinionListResponseFromJSON,
  TaskModelFromJSON,
} from "@saltbox/saltbox-core-api-client";
import { renderHook, waitFor } from "@testing-library/react";

import { ExecutionKind } from "saltbox-core/shared/execution";
import { apiCoreStore } from "saltbox-core/store";
import { TaskStore } from "saltbox-core/store/task-store";

import { useMinionTaskJobReturns } from "./use-minion-task-job-returns";

jest.mock("saltbox-core/shared/components/minion-base-drawer", () => ({}));
jest.mock("saltbox-core/store", () => ({
  apiCoreStore: { tasksApi: { taskJobsReturns: jest.fn().mockResolvedValue([]) } },
}));

it("keeps the active row on rerender and cancels reads on switch, close and unmount", async () => {
  const taskStore = new TaskStore(ExecutionKind.Task, "T", jest.fn());
  taskStore.updateTasks([TaskModelFromJSON({ id: "T" })]);
  const read = jest.mocked(apiCoreStore.tasksApi.taskJobsReturns);
  const { rerender, unmount } = renderHook(
    (id) =>
      useMinionTaskJobReturns({
        taskStore,
        taskId: "T",
        isOpened: !!id,
        taskMinionMongoId: id,
        selectedMinion: id ? TaskMinionListResponseFromJSON({ id, minion_id: id }) : null,
      }),
    { initialProps: "A" }
  );
  await waitFor(() => expect(taskStore.taskJobReturnsHasData).toBe(true));
  rerender("A");
  expect(read).toHaveBeenCalledTimes(1);
  rerender("B");
  expect(read.mock.calls[0][1]).toMatchObject({ signal: { aborted: true } });
  rerender("");
  expect(read.mock.calls[1][1]).toMatchObject({ signal: { aborted: true } });
  expect(taskStore.taskJobReturnsContext).toBeNull();
  rerender("B");
  unmount();
  expect(taskStore.taskJobReturnsContext).toBeNull();
  expect(read.mock.calls[2][1]).toMatchObject({ signal: { aborted: true } });
});
