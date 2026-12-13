import { act } from "react";
import { createRoot } from "react-dom/client";

import { useDashboardRefresh } from "./use-dashboard-refresh";

it("refreshes the visible dashboard without overlapping requests or polling other tabs", () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  jest.useFakeTimers();
  const refresh = jest.fn();
  const root = createRoot(document.createElement("div"));
  const hidden = jest.spyOn(document, "hidden", "get").mockReturnValue(false);
  function Dashboard({ active, busy = false }: { active: boolean; busy?: boolean }) {
    useDashboardRefresh("machine", active, busy, refresh);
    return null;
  }

  try {
    act(() => root.render(<Dashboard active />));
    expect(refresh).not.toHaveBeenCalled();
    act(() => jest.advanceTimersByTime(60_000));
    expect(refresh).toHaveBeenCalledTimes(1);

    act(() => root.render(<Dashboard active busy />));
    act(() => jest.advanceTimersByTime(60_000));
    act(() => root.render(<Dashboard active={false} />));
    act(() => jest.advanceTimersByTime(60_000));
    expect(refresh).toHaveBeenCalledTimes(1);

    act(() => root.render(<Dashboard active />));
    expect(refresh).toHaveBeenCalledTimes(2);
    hidden.mockReturnValue(true);
    act(() => jest.advanceTimersByTime(60_000));
    expect(refresh).toHaveBeenCalledTimes(2);
    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(refresh).toHaveBeenCalledTimes(3);
  } finally {
    act(() => root.unmount());
    hidden.mockRestore();
    jest.useRealTimers();
  }
  document.dispatchEvent(new Event("visibilitychange"));
  expect(refresh).toHaveBeenCalledTimes(3);
});
