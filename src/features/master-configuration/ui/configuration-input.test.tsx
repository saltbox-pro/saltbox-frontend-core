import type { ConfigurationParameter } from "@saltbox/saltbox-core-api-client";
import { act, useState } from "react";
import { createRoot } from "react-dom/client";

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
};

function IntervalEditor() {
  const [value, setValue] = useState<Value>(75);
  return <ConfigurationInput row={interval} value={value} onChange={setValue} />;
}

it("invalidates the previous draft when a smaller out-of-range value is entered", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  try {
    await act(async () => root.render(<IntervalEditor />));
    const input = container.querySelector("input");
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    if (!input || !setter) throw new Error("Missing interval input");
    const enter = (value: string) =>
      act(async () => {
        setter.call(input, value);
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });

    await enter("120");
    expect(container.querySelector('[role="alert"]')).toBeNull();
    for (const value of [
      "125x",
      "",
      "1e",
      "1.00000000000000001",
      "0.5",
      "0",
      "2.5",
      "2147483648",
    ]) {
      await enter(value);
      expect(container.querySelector('[role="alert"]')?.textContent).toBe("invalidInterval");
    }
    await enter("2147483647");
    expect(container.querySelector('[role="alert"]')).toBeNull();
    await enter("1");
    expect(container.querySelector('[role="alert"]')).toBeNull();
  } finally {
    await act(async () => root.unmount());
    container.remove();
  }
});

it("keeps an empty Redis field editable until unset is explicitly checked", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const container = document.createElement("div");
  const root = createRoot(container);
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
  try {
    await act(async () => root.render(<Editor />));
    const input = container.querySelector<HTMLInputElement>('[aria-label="bridge.expire"]');
    const checkbox = container.querySelector<HTMLInputElement>("input[type=checkbox]");
    if (!input || !checkbox) throw new Error("Missing expiry controls");
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, "");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(input.disabled).toBe(false);
    expect(checkbox.checked).toBe(false);
    expect(input.getAttribute("aria-invalid")).toBe("true");
    await act(async () => checkbox.click());
    expect(input.disabled).toBe(true);
    expect(checkbox.checked).toBe(true);
  } finally {
    await act(async () => root.unmount());
  }
});
