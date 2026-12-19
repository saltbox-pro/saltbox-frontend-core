import { MastersApi, type ConfigurationParameter } from "@saltbox/saltbox-core-api-client";
import { observable, runInAction } from "mobx";
import { act, type ReactElement } from "react";
import { createRoot } from "react-dom/client";

import { draftRows } from "../helpers/editor";
import { initial } from "../test/configuration-fixtures";

import { ConfigurationValues } from "./configuration-values";
import { MasterConfigurationTab } from "./master-configuration-tab";

const mockApi = new MastersApi();
const mockProfile = observable({ sub: "first" });
jest.mock("saltbox-core/store", () => ({
  apiCoreStore: {
    get mastersApi() {
      return mockApi;
    },
  },
  appStore: {
    get authStore() {
      return { user: { profile: mockProfile } };
    },
  },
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
      editable: true,
      managed: true,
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
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  try {
    // eslint-disable-next-line testing-library/no-unnecessary-act -- root.render is react-dom, not Testing Library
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
  jest
    .spyOn(mockApi, "masterConfigurationEdit")
    .mockResolvedValue({ session_id: "id", _configuration: snapshot });
  jest.spyOn(mockApi, "masterConfigurationRelease").mockResolvedValue(undefined);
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

it("offers only parameters in controller settings", () =>
  renderTab(async (container) => {
    const modes = Array.from(container.querySelectorAll(".ant-segmented-item-label"));
    expect(modes.map((mode) => mode.textContent)).toEqual([]);
  }));

it("closes the previous user's editor and discards the draft on account change", () =>
  edit(async (container) => {
    await act(async () => container.querySelector<HTMLButtonElement>(".scroll button")?.click());
    expect(container).toHaveTextContent("loop_interval=1");
    await act(async () => {
      runInAction(() => {
        mockProfile.sub = "second";
      });
    });
    expect(mockApi.masterConfigurationRelease).toHaveBeenCalledTimes(1);
    expect(container).not.toHaveTextContent("loop_interval=1");
    expect(action(container, "edit")).toBeEnabled();
  }));

it("keeps the edited row when searching by the saved value or a previous draft", () =>
  edit(async (container) => {
    await search(container, "60");
    await act(async () => container.querySelector<HTMLButtonElement>(".scroll button")?.click());
    expect(container).toHaveTextContent("loop_interval=1");
    await search(container, "1");
    await act(async () => container.querySelector<HTMLButtonElement>(".scroll button")?.click());
    expect(container).toHaveTextContent("loop_interval=2");
    await act(async () => action(container, "cancel").click());
    await act(async () => action(container, "edit").click());
    expect(container).not.toHaveTextContent("loop_interval");
    await search(container, "999");
    expect(container).not.toHaveTextContent("loop_interval");
  }));

it("refreshes after a read failure without losing the draft", () =>
  edit(async (container) => {
    await act(async () => container.querySelector<HTMLButtonElement>(".scroll button")?.click());
    jest
      .spyOn(mockApi, "masterConfigurationRefresh")
      .mockResolvedValueOnce({ ...snapshot, error: "unavailable" })
      .mockResolvedValue(snapshot);
    const refresh = container.querySelector<HTMLButtonElement>('[aria-label="actions.refresh"]');
    if (!refresh) throw new Error("Missing refresh button");
    await act(async () => refresh.click());
    expect(container).toHaveTextContent("unavailable");
    await act(async () => refresh.click());
    expect(container).not.toHaveTextContent("unavailable");
    expect(container).toHaveTextContent("loop_interval=1");
  }));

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
      expect(container).toHaveTextContent("new_option");
      await search(container, "removed");
      expect(container).toHaveTextContent("existing_option");
      expect(container).not.toHaveTextContent("new_option");
      await search(container, "example");
      expect(container).toHaveTextContent("new_option");
    }
  );
});
