import { type TaskModel } from "@saltbox/saltbox-core-api-client";
import { type WebSocketMessage } from "@saltbox/saltbox-frontend-common";

import { isRefreshInventoryTaskTerminalStatus } from "../helpers/resolve-refresh-inventory-task-outcome";

import { ReconnectingSocketController } from "./reconnecting-socket-controller";
import {
  connectRefreshInventoryTaskSocket,
  retrieveRefreshInventoryTask,
  type RefreshInventoryTaskSocketPayload,
} from "./refresh-inventory-tasks-service";

export function watchRefreshInventoryTask(params: {
  taskId: string;
  onProgress: (task: TaskModel) => void;
  signal?: AbortSignal;
}): Promise<TaskModel> {
  const { taskId, onProgress, signal } = params;

  return new Promise((resolve, reject) => {
    let settled = false;
    let lastModifiedMs = Number.NaN;

    const socket = new ReconnectingSocketController({
      shouldWatch: () => !settled,
      onReconnectError: (error) => {
        fail(error);
      },
    });

    const cleanup = () => {
      signal?.removeEventListener("abort", handleAbort);
      socket.close();
    };

    const finish = (task: TaskModel) => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      resolve(task);
    };

    const fail = (error: unknown) => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      reject(error);
    };

    const handleAbort = () => {
      fail(signal?.reason ?? new DOMException("Aborted", "AbortError"));
    };

    const applyTask = (task: TaskModel) => {
      if (settled || task.id !== taskId) {
        return;
      }

      const nextModifiedMs = new Date(task.modified).getTime();
      if (
        !Number.isNaN(lastModifiedMs) &&
        !Number.isNaN(nextModifiedMs) &&
        nextModifiedMs < lastModifiedMs
      ) {
        return;
      }
      if (!Number.isNaN(nextModifiedMs)) {
        lastModifiedMs = nextModifiedMs;
      }

      onProgress(task);
      if (isRefreshInventoryTaskTerminalStatus(task.status?.type)) {
        finish(task);
      }
    };

    const loadCurrent = () => {
      retrieveRefreshInventoryTask(taskId)
        .then((task) => {
          if (settled) {
            return;
          }
          socket.markHealthy();
          applyTask(task);
        })
        .catch((error) => {
          console.error("Error reconciling refresh inventory task:", error);
        });
    };

    const connectSocket = () => {
      socket.connect(({ onClose }) =>
        connectRefreshInventoryTaskSocket(taskId, {
          onOpen: loadCurrent,
          onMessage: (messages: Array<WebSocketMessage<RefreshInventoryTaskSocketPayload>>) => {
            for (const message of messages) {
              if (!message?.payload) {
                continue;
              }
              if (message.message_tag === "task") {
                applyTask(message.payload as TaskModel);
              }
            }
          },
          onClose,
        })
      );
    };

    if (signal?.aborted) {
      handleAbort();
      return;
    }
    signal?.addEventListener("abort", handleAbort, { once: true });

    try {
      connectSocket();
    } catch (error) {
      fail(error);
    }
  });
}
