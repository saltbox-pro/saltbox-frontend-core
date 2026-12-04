import { publish, UiEvent } from "@saltbox/saltbox-frontend-common";
import { makeAutoObservable, observable, runInAction } from "mobx";

import type { RefreshInventoryNotice } from "../types/notice";

class RefreshInventoryNoticesStore {
  readonly notices = observable.map<string, RefreshInventoryNotice>();
  revision = 0;
  private seq = 0;
  private readonly openNoticeKeys = observable.set<string>();

  constructor() {
    makeAutoObservable(this, {
      publish: false,
      republish: false,
      markClosed: false,
      clearAll: false,
    });
  }

  isOpen = (noticeKey: string): boolean => this.openNoticeKeys.has(noticeKey);

  markClosed = (noticeKey: string): void => {
    const wasOpen = this.openNoticeKeys.has(noticeKey);
    const notice = this.notices.get(noticeKey);
    if (!wasOpen && notice == null) {
      return;
    }
    runInAction(() => {
      this.openNoticeKeys.delete(noticeKey);
      if (notice?.status !== "started") {
        this.notices.delete(noticeKey);
      }
      this.revision += 1;
    });
    if (wasOpen) {
      this.notifyActionsChanged();
    }
  };

  republish = (key: string): void => {
    const current = this.notices.get(key);
    if (!current) {
      return;
    }

    const wasOpen = this.openNoticeKeys.has(key);
    runInAction(() => {
      this.seq += 1;
      this.notices.set(key, { ...current, seq: this.seq, reopen: true });
      this.openNoticeKeys.add(key);
      this.revision += 1;
    });
    if (!wasOpen) {
      this.notifyActionsChanged();
    }
  };

  publish = (notice: Omit<RefreshInventoryNotice, "seq">): void => {
    const forceOpen = Boolean(notice.reopen) || notice.status !== "started";
    const wasOpen = this.openNoticeKeys.has(notice.key);
    const isFirst = !this.notices.has(notice.key);
    const shouldOpen = forceOpen || wasOpen || isFirst;
    runInAction(() => {
      this.seq += 1;
      this.notices.set(notice.key, {
        ...notice,
        seq: this.seq,
        reopen: shouldOpen && (forceOpen || isFirst),
      });
      if (shouldOpen) {
        this.openNoticeKeys.add(notice.key);
      }
      this.revision += 1;
    });
    if (shouldOpen && !wasOpen) {
      this.notifyActionsChanged();
    }
  };

  clearAll = (): void => {
    const hadOpen = this.openNoticeKeys.size > 0;
    runInAction(() => {
      this.notices.clear();
      this.openNoticeKeys.clear();
      this.revision += 1;
    });
    if (hadOpen) {
      this.notifyActionsChanged();
    }
  };

  private notifyActionsChanged() {
    publish(UiEvent.MinionsActionsChanged, undefined);
  }
}

export const refreshInventoryNotices = new RefreshInventoryNoticesStore();
