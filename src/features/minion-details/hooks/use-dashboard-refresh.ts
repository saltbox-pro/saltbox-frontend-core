import { useEffect, useRef } from "react";

export function useDashboardRefresh(
  id: string | undefined,
  active: boolean,
  refreshing: boolean,
  refresh: () => void
) {
  const awayFrom = useRef<string | undefined>(undefined);
  const busy = useRef(refreshing);
  busy.current = refreshing;

  useEffect(() => {
    if (!active || !id) {
      awayFrom.current = id;
      return;
    }
    const update = () => {
      if (!document.hidden && !busy.current) refresh();
    };
    if (awayFrom.current === id) update();
    awayFrom.current = undefined;
    const timer = window.setInterval(update, 60_000);
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [active, id, refresh]);
}
