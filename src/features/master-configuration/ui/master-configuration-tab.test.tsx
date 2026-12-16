import { MastersApi, type ConfigurationParameter } from "@saltbox/saltbox-core-api-client";
import { act, type ReactElement } from "react";
import { createRoot } from "react-dom/client";

import { draftRows } from "../helpers/editor";
import { initial, savedConfiguration } from "../test/configuration-fixtures";

import { ConfigurationValues } from "./configuration-values";
import { MasterConfigurationTab } from "./master-configuration-tab";

const mockApi = new MastersApi();
jest.mock("saltbox-core/store", () => ({
  apiCoreStore: {
    get mastersApi() {
      return mockApi;
    },
  },
  appStore: {},
}));
jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock("./parameter-group", () => ({
  ParameterGroup: ({
    entries,
    change,
    draft,
  }: {
    entries: ConfigurationParameter[];
    change: (key: string, value: number) => void;
    draft?: Record<string, number>;
  }) =>
    entries.map(({ name }) => (
      <button key={name} onClick={() => change("salt." + name, (draft?.["salt." + name] ?? 0) + 1)}>
        {name}={draft?.["salt." + name]}
      </button>
    )),
}));

const snapshot = {
  ...initial,
  confirmed_at: new Date().toISOString(),
  parameters: [
    {
      section: "salt",
      name: "loop_interval",
      kind: "integer",
      options: [],
      values: { saved: 60, running: 60 },
      nullable: false,
      pending: false,
      minimum: 1,
      maximum: null,
    } satisfies ConfigurationParameter,
  ],
};

function action(container: HTMLElement, name: string) {
  const button = Array.from(container.querySelectorAll("button")).find(
    (item) => item.textContent === "actions." + name
  );
  if (!button) throw new Error("Missing " + name + " button");
  return button;
}

async function render(element: ReactElement, check: (container: HTMLElement) => Promise<void>) {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  try {
    await act(async () => root.render(element));
    await check(container);
  } finally {
    act(() => root.unmount());
    container.remove();
    jest.restoreAllMocks();
  }
}

function renderTab(
  check: (container: HTMLElement) => Promise<void>,
  result: typeof initial = snapshot
) {
  jest.spyOn(mockApi, "masterConfigurationGet").mockResolvedValue(result);
  return render(<MasterConfigurationTab masterId="lab" active />, check);
}

function edit(check: (container: HTMLElement) => Promise<void>) {
  return renderTab(async (container) => {
    await act(async () => action(container, "edit").click());
    await check(container);
  });
}

async function search(container: HTMLElement, value: string) {
  const input = container.querySelector<HTMLInputElement>('input[placeholder="search"]');
  if (!input) throw new Error("Missing search");
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

it("offers only parameters and history in controller settings", () =>
  renderTab(async (container) => {
    const modes = Array.from(container.querySelectorAll(".ant-segmented-item-label"));
    expect(modes.map((mode) => mode.textContent)).toEqual(["parameters", "history"]);
  }));

it("keeps the edited row when searching by the saved value or a previous draft", () =>
  edit(async (container) => {
    await search(container, "60");
    await act(async () => container.querySelector<HTMLButtonElement>(".scroll button")?.click());
    expect(container.textContent).toContain("loop_interval=1");
    await search(container, "1");
    await act(async () => container.querySelector<HTMLButtonElement>(".scroll button")?.click());
    expect(container.textContent).toContain("loop_interval=2");
    await act(async () => action(container, "cancel").click());
    await act(async () => action(container, "edit").click());
    expect(container.textContent).not.toContain("loop_interval");
    await search(container, "999");
    expect(container.textContent).not.toContain("loop_interval");
  }));

it("refreshes a stale snapshot without losing the draft", () =>
  edit(async (container) => {
    await act(async () => container.querySelector<HTMLButtonElement>(".scroll button")?.click());
    jest
      .spyOn(mockApi, "masterConfigurationRefresh")
      .mockResolvedValueOnce({ ...snapshot, stale: true })
      .mockResolvedValue(snapshot);
    const refresh = container.querySelector<HTMLButtonElement>('[aria-label="actions.refresh"]');
    if (!refresh) throw new Error("Missing refresh button");
    await act(async () => refresh.click());
    expect(container.textContent).toContain("stale");
    await act(async () => refresh.click());
    expect(container.textContent).not.toContain("stale");
    expect(container.textContent).toContain("loop_interval=1");
  }));

it.each(["saved", "applied", "unconfirmed"])(
  "expires only success messages without another request (%s)",
  async (result) => {
    jest.useFakeTimers();
    try {
      await renderTab(
        async (container) => {
          expect(container.textContent).toContain("status." + result);
          await act(async () => jest.advanceTimersByTimeAsync(30000));
          expect(container.textContent.includes("status." + result)).toBe(result === "unconfirmed");
          expect(mockApi.masterConfigurationGet).toHaveBeenCalledTimes(1);
        },
        {
          ...snapshot,
          operation: {
            ...savedConfiguration.operation,
            result,
            requested_at: new Date(Date.now() - 30000).toISOString(),
          },
        }
      );
    } finally {
      jest.useRealTimers();
    }
  }
);

it("finds removed overrides without matching newly added options", async () => {
  const draft = { "salt.existing_option": null, "salt.new_option": '"example"' };
  const existing: ConfigurationParameter = {
    ...snapshot.parameters[0],
    name: "existing_option",
    kind: "custom",
    values: { saved: "true" },
  };
  const data = { ...snapshot, parameters: [existing] };
  await render(
    <ConfigurationValues
      data={data}
      rows={draftRows(data.parameters, draft)}
      draft={draft}
      change={jest.fn()}
    />,
    async (container) => {
      expect(container.textContent).toContain("new_option");
      await search(container, "removed");
      expect(container.textContent).toContain("existing_option");
      expect(container.textContent).not.toContain("new_option");
      await search(container, "example");
      expect(container.textContent).toContain("new_option");
    }
  );
});

it("explains why confirmation is disabled when the snapshot expires in the open dialog", async () => {
  jest.useFakeTimers();
  const getComputedStyle = window.getComputedStyle.bind(window);
  jest.spyOn(window, "getComputedStyle").mockImplementation((element) => getComputedStyle(element));
  try {
    await edit(async (container) => {
      await act(async () => container.querySelector<HTMLButtonElement>(".scroll button")?.click());
      await act(async () => action(container, "save").click());
      const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
      if (!dialog) throw new Error("Missing confirmation dialog");
      expect(action(dialog, "confirm").disabled).toBe(false);
      await act(async () => jest.advanceTimersByTimeAsync(600000));
      expect(action(dialog, "confirm").disabled).toBe(true);
      expect(dialog.textContent).toContain("stale");
      expect(dialog.textContent).not.toContain("conflict");
    });
  } finally {
    jest.useRealTimers();
  }
});
