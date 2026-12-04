import {
  type TaskMinionListResponse,
  type TaskModel,
  type TaskTargetMinion,
  TaskType,
} from "@saltbox/saltbox-core-api-client";
import { type WebSocketMessage, WebSocketService } from "@saltbox/saltbox-frontend-common";

import { apiCoreStore, appStore } from "saltbox-core/store";

import {
  REFRESH_INVENTORY_FUN,
  REFRESH_INVENTORY_JOB_TTL_SECONDS,
  REFRESH_INVENTORY_MODS,
} from "../constants";

export type RefreshInventoryTaskSocketPayload = TaskModel | TaskMinionListResponse;

export async function createRefreshInventoryTask(params: {
  collectionSlug: string;
  description: string;
  minions: TaskTargetMinion[];
  query: Record<string, unknown>;
}): Promise<TaskModel> {
  const tasksApi = apiCoreStore.tasksApi;
  if (!tasksApi) {
    throw new Error("tasksApi is unavailable");
  }

  return tasksApi.taskCreate({
    TaskCreateRequestSchema: {
      task_type: TaskType.Classic,
      collection_slug: params.collectionSlug,
      fun: REFRESH_INVENTORY_FUN,
      description: params.description,
      data: {
        kwargs: {
          mods: REFRESH_INVENTORY_MODS,
        },
      },
      minions: params.minions,
      query: params.query,
      ttl_jobs: REFRESH_INVENTORY_JOB_TTL_SECONDS,
    },
  });
}

export async function runRefreshInventoryTask(taskId: string): Promise<TaskModel> {
  const tasksApi = apiCoreStore.tasksApi;
  if (!tasksApi) {
    throw new Error("tasksApi is unavailable");
  }

  return tasksApi.taskRun({ tid: taskId });
}

export async function retrieveRefreshInventoryTask(taskId: string): Promise<TaskModel> {
  const tasksApi = apiCoreStore.tasksApi;
  if (!tasksApi) {
    throw new Error("tasksApi is unavailable");
  }

  return tasksApi.taskRetrieve({ tid: taskId });
}

export function connectRefreshInventoryTaskSocket(
  taskId: string,
  handlers: {
    onMessage: (messages: Array<WebSocketMessage<RefreshInventoryTaskSocketPayload>>) => void;
    onOpen?: () => void;
    onClose?: () => void;
  }
): () => void {
  const wsServerUrl = apiCoreStore.env?.ws_server_url;
  const accessToken = appStore.authStore?.user?.access_token;
  if (!wsServerUrl || typeof accessToken !== "string" || !accessToken) {
    throw new Error("WebSocket configuration is unavailable");
  }

  const webSocketService = new WebSocketService<RefreshInventoryTaskSocketPayload>({
    bufferFlushIntervalMs: 0,
  });
  webSocketService.connect(`${wsServerUrl}/tasks/${taskId}`, accessToken, {
    onMessage: handlers.onMessage,
    onOpen: handlers.onOpen,
    onClose: handlers.onClose,
  });

  return () => {
    webSocketService.disconnect({ notify: false });
  };
}
