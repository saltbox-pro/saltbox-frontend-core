import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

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
  jest.useFakeTimers();
  try {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const { unmount } = render(<MastersPage />);
    expect(mastersStore.loadMasters).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(29_999);
    expect(mastersStore.loadMasters).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(1);
    expect(mastersStore.loadMasters).toHaveBeenCalledTimes(2);
    expect(mastersStore.pingMasters).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: /masters.check-availability/ }));
    expect(mastersStore.pingMasters).toHaveBeenCalledTimes(1);
    unmount();
    jest.advanceTimersByTime(60_000);
    expect(mastersStore.loadMasters).toHaveBeenCalledTimes(2);
    expect(mastersStore.reset).toHaveBeenCalledTimes(1);
  } finally {
    jest.useRealTimers();
  }
});
