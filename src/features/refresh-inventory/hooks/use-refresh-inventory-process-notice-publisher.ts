import type { TFunction } from "i18next";
import { useEffect, useRef } from "react";

import { publishRefreshInventoryNotice } from "../service/publish-refresh-inventory-notice";
import { refreshInventoryNotices } from "../service/refresh-inventory-notices";

export function useRefreshInventoryProcessNoticePublisher(t: TFunction, language: string): void {
  const publishedSeqByKeyRef = useRef(new Map<string, number>());
  const publishedLanguageRef = useRef(language);
  const { revision } = refreshInventoryNotices;

  useEffect(() => {
    const languageChanged = publishedLanguageRef.current !== language;
    if (languageChanged) {
      publishedSeqByKeyRef.current.clear();
      publishedLanguageRef.current = language;
    }

    const notices = Array.from(refreshInventoryNotices.notices.values());
    const activeKeys = new Set(notices.map((notice) => notice.key));
    for (const key of publishedSeqByKeyRef.current.keys()) {
      if (!activeKeys.has(key)) {
        publishedSeqByKeyRef.current.delete(key);
      }
    }

    for (const notice of notices) {
      if (publishedSeqByKeyRef.current.get(notice.key) === notice.seq) {
        continue;
      }
      publishedSeqByKeyRef.current.set(notice.key, notice.seq);
      publishRefreshInventoryNotice(t, notice, { forceReopen: languageChanged });
    }
  }, [revision, t, language]);
}
