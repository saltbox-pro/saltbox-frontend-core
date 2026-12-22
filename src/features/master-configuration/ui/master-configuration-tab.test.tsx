import { MastersApi, type ConfigurationParameter } from "@saltbox/saltbox-core-api-client";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { observable, runInAction } from "mobx";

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

afterEach(() => {
  jest.restoreAllMocks();
});

function setupTab(result: typeof initial = snapshot) {
  const user = userEvent.setup();
  jest
    .spyOn(mockApi, "masterConfigurationEdit")
    .mockResolvedValue({ session_id: "id", _configuration: snapshot });
  jest.spyOn(mockApi, "masterConfigurationRelease").mockResolvedValue(undefined);
  jest.spyOn(mockApi, "masterConfigurationGet").mockResolvedValue(result);
  render(<MasterConfigurationTab masterId="lab" active />);
  return user;
}

async function edit() {
  const user = setupTab();
  await user.click(await screen.findByRole("button", { name: /actions\.edit/ }));
  return user;
}

async function enter(user: ReturnType<typeof userEvent.setup>, label: string, value: string) {
  const input = screen.getByRole(label === "search" ? "textbox" : "spinbutton", { name: label });
  await user.clear(input);
  await user.type(input, value);
}

const interval = "salt.loop_interval";

it("offers only parameters in controller settings", async () => {
  setupTab();
  expect(await screen.findByText("parameters")).toBeVisible();
  expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
});

it("closes the previous user's editor and discards the draft on account change", async () => {
  const user = await edit();
  await enter(user, interval, "1");
  expect(screen.getByLabelText(interval)).toHaveValue("1");
  act(() => {
    runInAction(() => {
      mockProfile.sub = "second";
    });
  });
  expect(await screen.findByRole("button", { name: /actions\.edit/ })).toBeEnabled();
  expect(mockApi.masterConfigurationRelease).toHaveBeenCalledTimes(1);
  expect(screen.queryByLabelText(interval)).not.toBeInTheDocument();
});

it("keeps the edited row when searching by the saved value or a previous draft", async () => {
  const user = await edit();
  await enter(user, "search", "60");
  await enter(user, interval, "1");
  expect(screen.getByLabelText(interval)).toHaveValue("1");
  await enter(user, "search", "1");
  await enter(user, interval, "2");
  expect(screen.getByLabelText(interval)).toHaveValue("2");
  await user.click(screen.getByRole("button", { name: "actions.cancel" }));
  await user.click(screen.getByRole("button", { name: /actions\.edit/ }));
  expect(screen.queryByLabelText(interval)).not.toBeInTheDocument();
  await enter(user, "search", "999");
  expect(screen.queryByLabelText(interval)).not.toBeInTheDocument();
});

it("refreshes after a read failure without losing the draft", async () => {
  const user = await edit();
  await enter(user, interval, "1");
  jest
    .spyOn(mockApi, "masterConfigurationRefresh")
    .mockResolvedValueOnce({ ...snapshot, error: "unavailable" })
    .mockResolvedValue(snapshot);
  const refresh = screen.getByRole("button", { name: "actions.refresh" });
  await user.click(refresh);
  expect(await screen.findByText("unavailable")).toBeVisible();
  await user.click(refresh);
  expect(screen.queryByText("unavailable")).not.toBeInTheDocument();
  expect(screen.getByLabelText(interval)).toHaveValue("1");
});

it("sends a single update on double confirmation of pending changes", async () => {
  const getStyle = window.getComputedStyle.bind(window);
  jest.spyOn(window, "getComputedStyle").mockImplementation((element) => getStyle(element));
  const update = jest.spyOn(mockApi, "masterConfigurationUpdate").mockResolvedValue(snapshot);
  const user = setupTab({
    ...snapshot,
    parameters: [{ ...snapshot.parameters[0], pending: true, values: { saved: 60, running: 30 } }],
  });
  await user.click(await screen.findByRole("button", { name: "actions.apply" }));
  const dialog = within(await screen.findByRole("dialog"));
  expect(update).not.toHaveBeenCalled();
  await user.dblClick(dialog.getByRole("button", { name: "actions.confirm" }));
  expect(update).toHaveBeenCalledTimes(1);
  expect(update).toHaveBeenCalledWith({
    master_id: "lab",
    ConfigurationUpdate: expect.objectContaining({ action: "apply", changes: [] }),
  });
});

it("finds removed overrides without matching newly added options", async () => {
  const draft = { "salt.existing_option": null, "salt.new_option": '"example"' };
  const existing: ConfigurationParameter = {
    ...snapshot.parameters[0],
    name: "existing_option",
    kind: "custom",
    values: { saved: "true" },
  };
  const data = { ...snapshot, parameters: [existing] };
  const user = userEvent.setup();
  render(
    <ConfigurationValues
      data={data}
      rows={draftRows(data.parameters, draft)}
      draft={draft}
      change={jest.fn()}
    />
  );
  expect(screen.getByText("new_option")).toBeVisible();
  await enter(user, "search", "removed");
  expect(screen.getByText("existing_option")).toBeVisible();
  expect(screen.queryByText("new_option")).not.toBeInTheDocument();
  await enter(user, "search", "example");
  expect(screen.getByText("new_option")).toBeVisible();
});
