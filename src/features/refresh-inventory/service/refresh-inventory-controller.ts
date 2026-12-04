import type { TaskTargetMinion } from "@saltbox/saltbox-core-api-client";
import { processNotice, publish, UiEvent } from "@saltbox/saltbox-frontend-common";
import { makeAutoObservable, observable, runInAction } from "mobx";

import {
  readTaskMinionsCount,
  type TaskMinionsCountView,
} from "saltbox-core/shared/components/minion-task-status";

import { REFRESH_INVENTORY_TASK_CREATE_FAILED, REFRESH_INVENTORY_TASK_FAILED } from "../constants";
import { getRefreshInventoryTaskTarget } from "../helpers/get-refresh-inventory-task-target";
import { resolveRefreshInventoryNoticeStatusFromTask } from "../helpers/resolve-refresh-inventory-task-outcome";
import type { RefreshInventoryNotice, RefreshInventoryNoticeStatus } from "../types/notice";

import { toRefreshInventoryProcessNoticeKey } from "./publish-refresh-inventory-notice";
import { refreshInventoryNotices } from "./refresh-inventory-notices";
import {
  createRefreshInventoryTask,
  runRefreshInventoryTask,
} from "./refresh-inventory-tasks-service";
import { watchRefreshInventoryTask } from "./watch-refresh-inventory-task";

interface RefreshInventoryCollectionRunContext {
  collectionSlug: string;
  collectionTitle?: string;
  query: Record<string, unknown>;
  selectedMinions: TaskTargetMinion[];
  description: string;
}

class RefreshInventoryController {
  private readonly runningCollectionSlugs = observable.set<string>();
  private readonly abortByCollectionSlug = new Map<string, AbortController>();

  constructor() {
    makeAutoObservable(this, {
      runForCollection: false,
      dispose: false,
    });
  }

  isCollectionRunning = (collectionSlug: string): boolean =>
    this.runningCollectionSlugs.has(collectionSlug);

  isCollectionNoticeOpen = (collectionSlug: string): boolean =>
    refreshInventoryNotices.isOpen(collectionSlug);

  dispose = (): void => {
    for (const abort of this.abortByCollectionSlug.values()) {
      abort.abort();
    }
    this.abortByCollectionSlug.clear();

    const noticeKeys = Array.from(refreshInventoryNotices.notices.keys());
    for (const noticeKey of noticeKeys) {
      processNotice.remove(toRefreshInventoryProcessNoticeKey(noticeKey));
    }
    refreshInventoryNotices.clearAll();

    runInAction(() => {
      this.runningCollectionSlugs.clear();
    });
    this.notifyCollectionActionsChanged();
  };

  runForCollection = async (ctx: RefreshInventoryCollectionRunContext): Promise<void> => {
    const noticeKey = ctx.collectionSlug;

    if (this.runningCollectionSlugs.has(ctx.collectionSlug)) {
      refreshInventoryNotices.republish(noticeKey);
      return;
    }

    const target = getRefreshInventoryTaskTarget({
      selectedMinions: ctx.selectedMinions,
      query: ctx.query,
    });

    const abort = new AbortController();
    this.abortByCollectionSlug.set(ctx.collectionSlug, abort);
    this.setCollectionRunning(ctx.collectionSlug, true);

    let taskCounts: TaskMinionsCountView = readTaskMinionsCount(undefined);
    let taskId: string | undefined;

    const emit = (
      status: RefreshInventoryNoticeStatus,
      patch?: Partial<Omit<RefreshInventoryNotice, "seq" | "key" | "status">>
    ) => {
      refreshInventoryNotices.publish({
        key: noticeKey,
        collectionSlug: ctx.collectionSlug,
        collectionTitle: ctx.collectionTitle,
        collectionScope: target.scope,
        taskId,
        status,
        taskCounts: { ...taskCounts },
        ...patch,
      });
    };

    emit("started", { reopen: true });

    try {
      const createdTask = await createRefreshInventoryTask({
        collectionSlug: ctx.collectionSlug,
        description: ctx.description,
        minions: target.minions,
        query: target.query,
      });

      if (abort.signal.aborted) {
        return;
      }

      taskId = createdTask.id;
      taskCounts = readTaskMinionsCount(createdTask.minions_count);
      emit("started", { reopen: true, taskId });

      const task = await runRefreshInventoryTask(createdTask.id);
      if (abort.signal.aborted) {
        return;
      }

      taskCounts = readTaskMinionsCount(task.minions_count);
      emit("started", { taskId: task.id });

      const finalTask = await watchRefreshInventoryTask({
        taskId: task.id,
        signal: abort.signal,
        onProgress: (progressTask) => {
          taskCounts = readTaskMinionsCount(progressTask.minions_count);
          emit("started", { taskId: progressTask.id });
        },
      });

      taskCounts = readTaskMinionsCount(finalTask.minions_count);
      emit(
        resolveRefreshInventoryNoticeStatusFromTask({
          status: finalTask.status?.type,
          minionsCount: finalTask.minions_count,
        }),
        { reopen: true, taskId: finalTask.id }
      );
    } catch (error) {
      if (abort.signal.aborted) {
        return;
      }
      console.error("Refresh inventory collection run failed:", error);
      emit(taskCounts.success > 0 ? "partial" : "error", {
        reopen: true,
        taskId,
        errorCode: taskId ? REFRESH_INVENTORY_TASK_FAILED : REFRESH_INVENTORY_TASK_CREATE_FAILED,
      });
    } finally {
      this.abortByCollectionSlug.delete(ctx.collectionSlug);
      this.setCollectionRunning(ctx.collectionSlug, false);
    }
  };

  private setCollectionRunning(collectionSlug: string, running: boolean): void {
    runInAction(() => {
      if (running) {
        this.runningCollectionSlugs.add(collectionSlug);
      } else {
        this.runningCollectionSlugs.delete(collectionSlug);
      }
    });
    this.notifyCollectionActionsChanged();
  }

  private notifyCollectionActionsChanged() {
    publish(UiEvent.MinionsActionsChanged, undefined);
  }
}

export const refreshInventoryController = new RefreshInventoryController();
