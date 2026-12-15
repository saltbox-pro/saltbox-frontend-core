import { useEffect, useState } from "react";

export function useExpired(deadline: number | undefined, active: boolean) {
  const [elapsedDeadline, setElapsedDeadline] = useState<number>();
  const expired =
    deadline !== undefined && (deadline === elapsedDeadline || Date.now() >= deadline);

  useEffect(() => {
    if (!active || deadline === undefined || expired) return;
    const timer = window.setTimeout(() => setElapsedDeadline(deadline), deadline - Date.now());
    return () => window.clearTimeout(timer);
  }, [active, deadline, expired]);

  return expired;
}
