import { act, renderHook } from "@testing-library/react";

import { useDashboardRefresh } from "./use-dashboard-refresh";

it("refreshes on dashboard return but not on a timer or document visibility changes", () => {
  jest.useFakeTimers();
  const refresh = jest.fn();
  try {
    const { rerender } = renderHook(
      ({ active, busy }) => useDashboardRefresh(active, busy, refresh),
      { initialProps: { active: true, busy: false } }
    );
    act(() => jest.advanceTimersByTime(120_000));
    document.dispatchEvent(new Event("visibilitychange"));
    expect(refresh).not.toHaveBeenCalled();

    rerender({ active: false, busy: false });
    rerender({ active: true, busy: false });
    expect(refresh).toHaveBeenCalledTimes(1);

    rerender({ active: false, busy: false });
    rerender({ active: true, busy: true });
    rerender({ active: true, busy: false });
    expect(refresh).toHaveBeenCalledTimes(1);
  } finally {
    jest.useRealTimers();
  }
});
