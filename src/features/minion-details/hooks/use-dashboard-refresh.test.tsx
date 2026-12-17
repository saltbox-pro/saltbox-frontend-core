import { act } from "react";
import { createRoot } from "react-dom/client";

import { useDashboardRefresh } from "./use-dashboard-refresh";

it("refreshes on dashboard return but not on a timer or document visibility changes", () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  jest.useFakeTimers();
  const refresh = jest.fn();
  const root = createRoot(document.createElement("div"));
  function Dashboard({ active, busy = false }: { active: boolean; busy?: boolean }) {
    useDashboardRefresh(active, busy, refresh);
    return null;
  }

  try {
    act(() => root.render(<Dashboard active />));
    act(() => jest.advanceTimersByTime(120_000));
    document.dispatchEvent(new Event("visibilitychange"));
    expect(refresh).not.toHaveBeenCalled();

    act(() => root.render(<Dashboard active={false} />));
    act(() => root.render(<Dashboard active />));
    expect(refresh).toHaveBeenCalledTimes(1);

    act(() => root.render(<Dashboard active={false} />));
    act(() => root.render(<Dashboard active busy />));
    act(() => root.render(<Dashboard active />));
    expect(refresh).toHaveBeenCalledTimes(1);
  } finally {
    act(() => root.unmount());
    jest.useRealTimers();
  }
});
