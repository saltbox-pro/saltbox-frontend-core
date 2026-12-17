import { useEffect, useRef } from "react";

export function useDashboardRefresh(active: boolean, refreshing: boolean, refresh: () => void) {
  const wasActive = useRef(active);
  useEffect(() => {
    if (active && !wasActive.current && !refreshing) refresh();
    wasActive.current = active;
  }, [active, refreshing, refresh]);
}
