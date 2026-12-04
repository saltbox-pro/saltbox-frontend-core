import type { TaskMinionsCountView } from "saltbox-core/shared/components/minion-task-status";

import { REFRESH_INVENTORY_TASK_CREATE_FAILED, REFRESH_INVENTORY_TASK_FAILED } from "../constants";

export type RefreshInventoryCollectionScope = "selection" | "filter" | "collection";

export type RefreshInventoryNoticeStatus = "started" | "success" | "error" | "partial";

type RefreshInventoryErrorCode =
  | typeof REFRESH_INVENTORY_TASK_CREATE_FAILED
  | typeof REFRESH_INVENTORY_TASK_FAILED;

export type RefreshInventoryNotice = {
  key: string;
  status: RefreshInventoryNoticeStatus;
  seq: number;
  collectionSlug: string;
  collectionScope: RefreshInventoryCollectionScope;
  taskCounts: TaskMinionsCountView;
  errorCode?: RefreshInventoryErrorCode;
  collectionTitle?: string;
  taskId?: string;
  reopen?: boolean;
};
