import dayjs from "dayjs";
import { act, ComponentProps } from "react";
import { createRoot, Root } from "react-dom/client";

import type { DashboardHistoryCardConfig } from "../../model/dashboard-model";

import { MinionsDashboardAddBlockModal } from "./minions-dashboard-add-block-modal";

jest.mock("@saltbox/saltbox-frontend-common", () => ({
  createFilterLabelComparator: () => (left: string, right: string) => left.localeCompare(right),
  getLocalizedText: jest.fn(),
}));

jest.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: { count?: number }) =>
      options?.count === undefined ? key : `${key}-${options.count}`,
    i18n: { language: "en" },
  }),
}));

beforeAll(() => {
  const getComputedStyle = window.getComputedStyle.bind(window);
  jest.spyOn(window, "getComputedStyle").mockImplementation((element) => getComputedStyle(element));
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: jest.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: jest.fn(),
      removeListener: jest.fn(),
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      dispatchEvent: jest.fn(),
    })),
  });
});

afterAll(() => jest.restoreAllMocks());

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

const renderModal = async (
  props: Partial<ComponentProps<typeof MinionsDashboardAddBlockModal>>
) => {
  await act(async () => {
    root.render(
      <MinionsDashboardAddBlockModal
        open
        fieldOptions={[]}
        onClose={jest.fn()}
        onSubmit={jest.fn()}
        {...props}
      />
    );
  });
};

const clickButton = async (name: string) => {
  const button = Array.from(document.querySelectorAll("button")).find(
    (item) => item.textContent === name
  );
  expect(button).toBeTruthy();
  await act(async () => button.click());
};

const card = {
  id: "history",
  kind: "collection-history",
  preset: "collection-history",
  settings: { from: "2026-01-01T00:00:00Z", to: "2026-01-15T00:00:00Z", interval: "week" },
} satisfies DashboardHistoryCardConfig;

it("creates a history card without selecting a client field", async () => {
  const onSubmit = jest.fn();
  await renderModal({ onSubmit });
  const option = Array.from(document.querySelectorAll("label")).find(
    (item) => item.textContent === "dashboard.history-title"
  );
  expect(option).toBeTruthy();
  await act(async () => option.click());
  expect(document.getElementById("collection-history-period")).toBeTruthy();
  expect(document.getElementById("collection-history-interval")).toBeTruthy();
  await clickButton("dashboard.create-block");
  expect(onSubmit).toHaveBeenCalledWith({
    kind: "collection-history",
    settings: { recentDays: 30, interval: "day" },
  });
});

it("restores and saves an existing history period and interval", async () => {
  const onSubmit = jest.fn();
  await renderModal({ initialCard: card, onSubmit });
  await clickButton("dashboard.save-block");
  expect(onSubmit).toHaveBeenCalledWith({ kind: "collection-history", settings: card.settings });
});

it("selects the start and end in two clicks, then allows editing the time", async () => {
  const onSubmit = jest.fn();
  const from = dayjs("2026-01-05T10:00");
  const to = dayjs("2026-01-23T11:00");
  await renderModal({
    initialCard: {
      ...card,
      settings: { ...card.settings, from: from.toISOString(), to: to.toISOString() },
    },
    onSubmit,
  });

  const start = document.getElementById("collection-history-period");
  const end = document.getElementById("collection-history-period-end");
  const click = (element: HTMLElement, focus = false) => {
    element.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    if (focus) {
      element.focus();
    }
    element.click();
  };
  const dateCell = (date: string) =>
    document.querySelector<HTMLTableCellElement>(`.ant-picker-cell-in-view[title="${date}"]`);

  await act(async () => click(start, true));
  expect(document.querySelector(".ant-picker-ok button")).toBeNull();
  await act(async () => click(dateCell("2026-01-07")));
  expect(document.activeElement).toBe(end);
  await act(async () => click(dateCell("2026-01-21")));
  expect(
    document.querySelector(".ant-picker-dropdown:not(.ant-picker-dropdown-hidden)")
  ).toBeNull();
  expect(start).toHaveProperty("value", "07.01.2026");
  expect(end).toHaveProperty("value", "21.01.2026");

  const endTime = document.getElementById("collection-history-end-time");
  expect(endTime).toHaveProperty("value", "11:00");
  await act(async () => click(endTime, true));
  await act(async () => click(document.querySelector('[data-type="minute"] [data-value="30"]')));
  await act(async () => click(document.querySelector(".ant-picker-ok button")));

  const saveButton = Array.from(document.querySelectorAll("button")).find(
    (item) => item.textContent === "dashboard.save-block"
  );
  await act(async () => click(saveButton, true));
  expect(onSubmit).toHaveBeenCalledTimes(1);
  expect(onSubmit).toHaveBeenCalledWith({
    kind: "collection-history",
    settings: {
      ...card.settings,
      from: from.date(7).toISOString(),
      to: to.date(21).minute(30).toISOString(),
    },
  });
});

it("saves a recent period as a duration when the dates already match", async () => {
  jest.useFakeTimers();
  try {
    jest.setSystemTime(new Date(2026, 10, 30, 10, 15));
    const onSubmit = jest.fn();
    const to = dayjs();
    const from = to.subtract(7, "day");
    await renderModal({
      initialCard: {
        ...card,
        settings: {
          ...card.settings,
          from: from.hour(8).toISOString(),
          to: to.hour(20).toISOString(),
        },
      },
      onSubmit,
    });

    await clickButton("dashboard.history-recent-7");
    expect(
      document.querySelector(".ant-picker-dropdown:not(.ant-picker-dropdown-hidden)")
    ).toBeNull();
    expect(document.getElementById("collection-history-start-time")).toHaveProperty(
      "value",
      "10:15"
    );
    expect(document.getElementById("collection-history-end-time")).toHaveProperty("value", "10:15");
    await clickButton("dashboard.save-block");
    expect(onSubmit).toHaveBeenCalledWith({
      kind: "collection-history",
      settings: { recentDays: 7, interval: "week" },
    });
  } finally {
    jest.useRealTimers();
  }
});

it("clears only the end of a fixed period and saves an open period", async () => {
  const onSubmit = jest.fn();
  await renderModal({ initialCard: card, onSubmit });
  const clearEnd = document.querySelector<HTMLButtonElement>(
    'button[aria-label="dashboard.history-clear-end"]'
  );
  expect(clearEnd.disabled).toBe(false);
  await act(async () => clearEnd.click());
  expect(clearEnd.disabled).toBe(true);
  expect(document.getElementById("collection-history-period-end")).toMatchObject({
    value: "",
    placeholder: "dashboard.history-until-now",
  });
  expect(document.getElementById("collection-history-end-time")).toHaveProperty("disabled", true);
  await clickButton("dashboard.save-block");
  expect(onSubmit).toHaveBeenCalledWith({
    kind: "collection-history",
    settings: { from: new Date(card.settings.from).toISOString(), interval: "week" },
  });
});

it("disables future hours and minutes today and blocks saving an existing future period", async () => {
  jest.useFakeTimers();
  try {
    jest.setSystemTime(new Date(2026, 10, 30, 10, 15));
    const onSubmit = jest.fn();
    await renderModal({
      initialCard: {
        ...card,
        settings: {
          ...card.settings,
          from: dayjs().subtract(7, "day").toISOString(),
          to: dayjs().minute(30).toISOString(),
        },
      },
      onSubmit,
    });

    expect(document.querySelector('[role="alert"]')?.textContent).toBe(
      "dashboard.history-future-range"
    );
    await clickButton("dashboard.save-block");
    expect(onSubmit).not.toHaveBeenCalled();

    const end = document.getElementById("collection-history-end-time");
    await act(async () => {
      end.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
      end.focus();
      end.click();
    });
    const cell = (unit: string, value: number) =>
      document.querySelector(`[data-type="${unit}"] [data-value="${value}"]`);
    expect(cell("hour", 11).classList.contains("ant-picker-time-panel-cell-disabled")).toBe(true);
    expect(cell("minute", 16).classList.contains("ant-picker-time-panel-cell-disabled")).toBe(true);
    expect(cell("minute", 15).classList.contains("ant-picker-time-panel-cell-disabled")).toBe(
      false
    );
  } finally {
    jest.useRealTimers();
  }
});

it("prevents submitting a history query exceeding the point limit", async () => {
  const onSubmit = jest.fn();
  await renderModal({
    initialCard: {
      ...card,
      settings: { ...card.settings, to: "2026-03-01T00:00:00Z", interval: "hour" },
    },
    onSubmit,
  });
  expect(document.querySelector('[role="alert"]')?.textContent).toBe(
    "dashboard.history-too-many-points"
  );
  const saveButton = Array.from(document.querySelectorAll("button")).find(
    (item) => item.textContent === "dashboard.save-block"
  );
  expect(saveButton.disabled).toBe(true);
  expect(onSubmit).not.toHaveBeenCalled();
});
