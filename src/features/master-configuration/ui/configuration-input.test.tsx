import type { ConfigurationParameter } from "@saltbox/saltbox-core-api-client";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";

import type { Value } from "../helpers/editor";

import { ConfigurationInput } from "./configuration-input";

jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const interval: ConfigurationParameter = {
  section: "salt",
  name: "loop_interval",
  kind: "integer",
  values: { saved: 75, running: 75 },
  nullable: false,
  minimum: 1,
  maximum: 2147483647,
  options: [],
  pending: false,
  editable: true,
  managed: true,
};

function IntervalEditor() {
  const [value, setValue] = useState<Value>(75);
  return <ConfigurationInput row={interval} value={value} onChange={setValue} />;
}

it("invalidates the previous draft when a smaller out-of-range value is entered", async () => {
  const user = userEvent.setup();
  render(<IntervalEditor />);
  const input = screen.getByLabelText("salt.loop_interval");
  const enter = async (value: string) => {
    await user.clear(input);
    if (value) await user.type(input, value);
    expect(input).toHaveValue(value);
  };

  await enter("120");
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  for (const value of ["125x", "", "1e", "1.00000000000000001", "0.5", "0", "2.5", "2147483648"]) {
    await enter(value);
    expect(screen.getByRole("alert")).toHaveTextContent("invalidInterval");
  }
  await enter("2147483647");
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  await enter("1");
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

it("keeps an empty Redis field editable until unset is explicitly checked", async () => {
  const expiry: ConfigurationParameter = {
    ...interval,
    section: "bridge",
    name: "expire",
    nullable: true,
    minimum: 0,
  };
  function Editor() {
    const [value, setValue] = useState<Value>(75);
    return <ConfigurationInput row={expiry} value={value} onChange={setValue} />;
  }
  const user = userEvent.setup();
  render(<Editor />);
  const input = screen.getByLabelText("bridge.expire");
  const checkbox = screen.getByRole("checkbox");
  await user.clear(input);
  expect(input).toBeEnabled();
  expect(checkbox).not.toBeChecked();
  expect(input).toHaveAttribute("aria-invalid", "true");
  await user.click(checkbox);
  expect(input).toBeDisabled();
  expect(checkbox).toBeChecked();
});
