import { act } from "react";
import { createRoot } from "react-dom/client";

import { mastersStore } from "saltbox-core/store";

import MastersPage from "../index";

jest.mock("saltbox-core/store", () => ({
  mastersStore: {
    masters: [],
    mastersLoad: { isInitialLoad: false },
    changingMasterIds: new Set(),
    loadMasters: jest.fn(),
    pingMasters: jest.fn(),
    reset: jest.fn(),
  },
}));
jest.mock("@saltbox/saltbox-frontend-common", () => ({
  PageHeader: () => null,
  RefreshButton: () => null,
  ErrorZone: () => null,
  runMutation: ({ run }: { run: () => void }) => run(),
}));
jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock("./master-card", () => ({}));
jest.mock("./rename-master-modal", () => ({}));

it("polls the list until unmount and only pings on request", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  jest.useFakeTimers();
  const container = document.createElement("div");
  const root = createRoot(container);
  try {
    await act(async () => root.render(<MastersPage />));
    expect(mastersStore.loadMasters).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(29_999);
    expect(mastersStore.loadMasters).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(1);
    expect(mastersStore.loadMasters).toHaveBeenCalledTimes(2);
    expect(mastersStore.pingMasters).not.toHaveBeenCalled();
    await act(async () => container.querySelector("button")?.click());
    expect(mastersStore.pingMasters).toHaveBeenCalledTimes(1);
    await act(async () => root.unmount());
    jest.advanceTimersByTime(60_000);
    expect(mastersStore.loadMasters).toHaveBeenCalledTimes(2);
    expect(mastersStore.reset).toHaveBeenCalledTimes(1);
  } finally {
    jest.useRealTimers();
  }
});
