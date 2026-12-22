import type { ConfigurationParameter } from "@saltbox/saltbox-core-api-client";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";

import { initial, savedConfiguration } from "../test/configuration-fixtures";

import { ConfigurationActions, type ActionDialog } from "./configuration-actions";

jest.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, values?: { masterId: string }) =>
      values?.masterId ? key + " " + values.masterId : key,
  }),
}));

beforeEach(() => {
  const getStyle = window.getComputedStyle.bind(window);
  jest.spyOn(window, "getComputedStyle").mockImplementation((element) => getStyle(element));
});

afterEach(() => {
  jest.restoreAllMocks();
});

const row: ConfigurationParameter = {
  section: "salt",
  name: "loop_interval",
  kind: "integer",
  values: { saved: 60, running: 60 },
  nullable: false,
  minimum: 1,
  maximum: 2147483647,
  options: [],
  pending: false,
  editable: true,
  managed: true,
};

function setup(editing = true) {
  const user = userEvent.setup();
  const submit = jest.fn().mockResolvedValue(savedConfiguration);
  const data = { ...initial, can_rollback: true, parameters: [row] };
  function Editor({ busy = false, lost = false }: { busy?: boolean; lost?: boolean }) {
    const [dialog, setDialog] = useState<ActionDialog>();
    return (
      <ConfigurationActions
        data={data}
        rows={data.parameters}
        masterId="lab"
        busy={busy}
        begin={jest.fn()}
        cancel={jest.fn()}
        lost={lost}
        draft={editing ? { values: { "salt.loop_interval": 75 } } : undefined}
        dialog={dialog}
        setDialog={setDialog}
        setDraft={jest.fn()}
        submit={submit}
      />
    );
  }
  const { rerender } = render(<Editor />);
  return {
    user,
    submit,
    setBusy: () => rerender(<Editor busy />),
    loseLock: () => rerender(<Editor lost />),
  };
}

it("provides edit without rollback even for a response from the previous server", () => {
  setup(false);
  expect(screen.getByRole("button", { name: /actions\.edit/ })).toBeEnabled();
  expect(screen.queryByRole("button", { name: /rollback/i })).not.toBeInTheDocument();
});

it.each([
  ["save", "save"],
  ["apply", "save_apply"],
])("confirms %s with the matching restart warning", async (button, action) => {
  const { user, submit } = setup();
  await user.click(screen.getByRole("button", { name: "actions." + button }));
  const dialog = within(await screen.findByRole("dialog"));
  await waitFor(() => expect(dialog.getByText("explain." + action)).toBeVisible());
  expect(dialog.getByText("salt.loop_interval")).toBeVisible();
  expect(submit).not.toHaveBeenCalled();
  if (action === "save_apply") {
    expect(dialog.getByText("applyQuestion lab")).toBeVisible();
    expect(dialog.getByText("restartWarning")).toBeVisible();
  } else {
    expect(dialog.queryByText("applyQuestion lab")).not.toBeInTheDocument();
    expect(dialog.queryByText("restartWarning")).not.toBeInTheDocument();
  }
  await user.click(dialog.getByRole("button", { name: /actions\.confirm/ }));
  expect(submit).toHaveBeenCalledTimes(1);
  expect(submit).toHaveBeenCalledWith(
    expect.objectContaining({
      action,
      changes: [{ section: "salt", name: "loop_interval", value: 75 }],
    })
  );
});

it.each(["actions.cancel", "Close"])(
  "dismisses the dialog via %s without writing",
  async (name) => {
    const { user, submit } = setup();
    await user.click(screen.getByRole("button", { name: "actions.apply" }));
    const dialog = within(await screen.findByRole("dialog"));
    await user.click(dialog.getByRole("button", { name }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(submit).not.toHaveBeenCalled();
  }
);

it("prevents confirmation while busy or after losing the lock", async () => {
  const { user, submit, setBusy, loseLock } = setup();
  await user.click(screen.getByRole("button", { name: "actions.apply" }));
  const dialog = within(await screen.findByRole("dialog"));
  setBusy();
  expect(dialog.getByRole("button", { name: /actions\.confirm/ })).toBeDisabled();
  loseLock();
  await waitFor(() => expect(dialog.getByText("lockLost")).toBeVisible());
  expect(dialog.getByRole("button", { name: /actions\.confirm/ })).toBeDisabled();
  expect(submit).not.toHaveBeenCalled();
});
