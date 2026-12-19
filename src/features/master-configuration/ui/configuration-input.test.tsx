import type { ConfigurationParameter } from "@saltbox/saltbox-core-api-client";
import { fireEvent, render, screen } from "@testing-library/react";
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

it("invalidates the previous draft when a smaller out-of-range value is entered", () => {
  render(<IntervalEditor />);
  const input = screen.getByLabelText("salt.loop_interval");
  const enter = (value: string) => fireEvent.input(input, { target: { value } });

  enter("120");
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  for (const value of ["125x", "", "1e", "1.00000000000000001", "0.5", "0", "2.5", "2147483648"]) {
    enter(value);
    expect(screen.getByRole("alert")).toHaveTextContent("invalidInterval");
  }
  enter("2147483647");
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  enter("1");
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

it("keeps an empty Redis field editable until unset is explicitly checked", () => {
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
  render(<Editor />);
  const input = screen.getByLabelText("bridge.expire");
  const checkbox = screen.getByRole("checkbox");
  fireEvent.input(input, { target: { value: "" } });
  expect(input).toBeEnabled();
  expect(checkbox).not.toBeChecked();
  expect(input).toHaveAttribute("aria-invalid", "true");
  fireEvent.click(checkbox);
  expect(input).toBeDisabled();
  expect(checkbox).toBeChecked();
});
